import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { onRequest } from 'firebase-functions/https';
import {
  BLOG_SLUG_PATTERN,
  PUBLISHED_BLOG_POSTS_COLLECTION,
  PublishedBlogPost,
} from '../shared/model/blog-post';
import {
  renderBlogIndex,
  renderBlogPost,
  renderBlogSitemap,
} from '../shared/utils/render-blog-post';
import {
  MISSING_CACHE_CONTROL,
  PUBLISHED_CACHE_CONTROL,
  SITEMAP_CACHE_CONTROL,
} from './render-city-page';

/**
 * Serves creators' blog posts (epic #2393, issue #2397):
 *
 * - `/blog/<slug>`: a published post. An unpublished one leaves a tombstone
 *   and answers 410, so a search engine drops it; an unknown slug answers 404.
 * - `/blog`: every published post, newest first.
 * - `/blog/sitemap.xml`: the published set, named in `robots.txt`.
 *
 * Rendered with the Admin SDK from the public copy `publishBlogPost` wrote,
 * the way `renderCityPage` serves `/eat`: the browser opens no Firestore
 * connection. Cached as the city pages are: an unpublish takes effect within
 * the CDN's hour at the most, and the index and sitemap within minutes.
 */

type Published = Extract<PublishedBlogPost, { status: 'published' }>;
type Response = Parameters<Parameters<typeof onRequest>[0]>[1];

export const SITEMAP_PATH = 'sitemap.xml';

const notFound = (res: Response): void => {
  res.set('Cache-Control', MISSING_CACHE_CONTROL);
  res.status(404).send('Not Found');
};

/** Every published post, newest publication first. Tombstones are skipped. */
export const publishedBlogPosts = async (): Promise<Published[]> => {
  const snap = await getFirestore()
    .collection(PUBLISHED_BLOG_POSTS_COLLECTION)
    .where('status', '==', 'published')
    .get();

  return snap.docs
    .map((doc) => doc.data() as Published)
    .sort((a, b) => b.firstPublishedAtTimestamp - a.firstPublishedAtTimestamp);
};

export const handleBlogRequest = async (
  path: string,
  res: Response,
): Promise<void> => {
  const parts = path.split('/').filter(Boolean);

  if (parts[0] !== 'blog' || parts.length > 2) {
    notFound(res);
    return;
  }

  if (parts.length === 1) {
    const posts = await publishedBlogPosts();

    if (!posts.length) {
      notFound(res);
      return;
    }

    res.set('Cache-Control', SITEMAP_CACHE_CONTROL);
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.status(200).send(renderBlogIndex(posts));
    return;
  }

  if (parts[1] === SITEMAP_PATH) {
    res.set('Cache-Control', SITEMAP_CACHE_CONTROL);
    res.set('Content-Type', 'application/xml; charset=utf-8');
    res.status(200).send(renderBlogSitemap(await publishedBlogPosts()));
    return;
  }

  let slug: string;

  try {
    slug = decodeURIComponent(parts[1]);
  } catch {
    notFound(res);
    return;
  }

  // Only the shape the publish callable writes. Anything else - a slash that
  // would address a subcollection, a dot, an upper-case letter - is no post.
  if (!BLOG_SLUG_PATTERN.test(slug)) {
    notFound(res);
    return;
  }

  const snap = await getFirestore()
    .collection(PUBLISHED_BLOG_POSTS_COLLECTION)
    .doc(slug)
    .get();
  const post = snap.exists ? (snap.data() as PublishedBlogPost) : undefined;

  if (!post) {
    notFound(res);
    return;
  }

  if (post.status === 'unpublished') {
    res.set('Cache-Control', MISSING_CACHE_CONTROL);
    res.status(410).send('Gone');
    return;
  }

  if (post.status !== 'published') {
    notFound(res);
    return;
  }

  res.set('Cache-Control', PUBLISHED_CACHE_CONTROL);
  res.set('Content-Type', 'text/html; charset=utf-8');
  res.status(200).send(renderBlogPost(post));
};

export const renderBlogPage = onRequest(async (req, res) => {
  try {
    await handleBlogRequest(req.path, res);
  } catch (error) {
    logger.error('renderBlogPage failed', error);
    res.status(500).send('Internal Server Error');
  }
});
