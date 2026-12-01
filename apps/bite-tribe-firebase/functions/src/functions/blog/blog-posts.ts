import {
  FieldValue,
  Firestore,
  Transaction,
  getFirestore,
} from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { randomUUID } from 'node:crypto';
import { logger } from 'firebase-functions';
import { onDocumentDeleted } from 'firebase-functions/firestore';
import { CallableRequest, HttpsError } from 'firebase-functions/https';
import { onAppCheck } from '../shared/callable-options';
import { Bite } from '../shared/model/bite';
import {
  BLOG_POSTS_COLLECTION,
  BLOG_SLUG_PATTERN,
  BlogBlock,
  BlogPostInvalidError,
  PUBLISHED_BLOG_POSTS_COLLECTION,
  PublishedBlogBlock,
  PublishedBlogPost,
  numberedBlogSlug,
  parseBlogBlocks,
  parseBlogTitle,
  slugifyBlogTitle,
  BlogPublishRefusal,
  youTubeOEmbedUrl,
  youTubeThumbnailUrl,
} from '../shared/model/blog-post';
import { requireMember, requireRole } from '../shared/roles';
import { isListableBite } from '../shared/utils/bite-listability';
import { storageDownloadUrl } from '../shared/utils/storage-download-url';

/**
 * Publishing and unpublishing a creator's blog post (epic #2393, issue #2400).
 *
 * The draft at `/blogPosts/{postId}` is the creator's own and written by the
 * creator app through the rules. What the public sees is a copy at
 * `/publishedBlogPosts/{slug}` that only these functions write: the draft
 * names Bites and BiteTrails by id, and the copy carries their photo, name and
 * place as they were at publish, so the trip and the Bites behind it never
 * need a public rule.
 */

const BITES_COLLECTION = 'bites';
const BITE_TRAILS_COLLECTION = 'biteTrails';
const USERS_COLLECTION = 'users';

/** A refusal the creator can act on, with its reason for the app's message. */
const refused = (message: string, refusal: BlogPublishRefusal): HttpsError =>
  new HttpsError('failed-precondition', message, refusal);

/**
 * Asks YouTube whether a video may be embedded (oEmbed). A video whose owner
 * does not allow it would show readers only "Video unavailable", so it is
 * refused with its own message; so is one that does not exist or is private.
 * When YouTube cannot be asked - a timeout, a 5xx - publishing goes on: the
 * thumbnail fetch still has to succeed, and a hiccup at YouTube must not
 * block a post. Seen on the emulator with `dQw4w9WgXcQ` (1 December 2026).
 */
export const assertEmbeddable = async (videoId: string): Promise<void> => {
  let status: number | undefined;

  try {
    status = (
      await fetch(youTubeOEmbedUrl(videoId), {
        signal: AbortSignal.timeout(THUMBNAIL_FETCH_TIMEOUT_MS),
      })
    ).status;
  } catch (error) {
    logger.warn('YouTube oEmbed check failed', { videoId, error });
  }

  if (status === 401 || status === 403) {
    throw refused(
      `The video ${videoId} can't be shown on other sites: its owner doesn't allow embedding.`,
      { reason: 'video-not-embeddable', videoId },
    );
  }

  if (status === 400 || status === 404) {
    throw refused(
      `The video ${videoId} can't be found on YouTube, or is private.`,
      {
        reason: 'video-unavailable',
        videoId,
      },
    );
  }
};

/** Where a post's copied files live: outside `images/`, which the upload checks watch. */
export const blogPostStoragePrefix = (postId: string): string =>
  `blogPosts/${postId}/`;

const THUMBNAIL_FETCH_TIMEOUT_MS = 10_000;
const MAX_THUMBNAIL_BYTES = 2 * 1024 * 1024;

/**
 * Copies each video's thumbnail from YouTube into our own Storage (issue
 * #2395), so a reader's browser fetches nothing from YouTube until it asks
 * for the video (decided 1 December 2026). A thumbnail already copied for
 * this post is reused. One that cannot be fetched refuses the publish, naming
 * the video: a post must not go live with a broken player.
 */
export const copyYouTubeThumbnails = async (
  postId: string,
  videoIds: string[],
): Promise<Map<string, string>> => {
  const bucket = getStorage().bucket();
  const urls = new Map<string, string>();

  for (const videoId of new Set(videoIds)) {
    // Every publish asks again: an owner can turn embedding off later.
    await assertEmbeddable(videoId);

    const path = `${blogPostStoragePrefix(postId)}youtube-${videoId}.jpg`;
    const file = bucket.file(path);
    const [exists] = await file.exists();

    if (!exists) {
      let bytes: Buffer | undefined;

      try {
        const response = await fetch(youTubeThumbnailUrl(videoId), {
          signal: AbortSignal.timeout(THUMBNAIL_FETCH_TIMEOUT_MS),
        });

        if (response.ok) {
          bytes = Buffer.from(await response.arrayBuffer());
        }
      } catch (error) {
        logger.warn('YouTube thumbnail fetch failed', { videoId, error });
      }

      if (!bytes?.length || bytes.length > MAX_THUMBNAIL_BYTES) {
        throw refused(
          `The video ${videoId} could not be loaded from YouTube. Check the link, or remove the video.`,
          { reason: 'video-unavailable', videoId },
        );
      }

      await file.save(bytes, {
        contentType: 'image/jpeg',
        metadata: {
          cacheControl: 'public, max-age=31536000',
          metadata: { firebaseStorageDownloadTokens: randomUUID() },
        },
      });
    }

    urls.set(videoId, await storageDownloadUrl(bucket.name, path));
  }

  return urls;
};

/** Deletes every file copied for a post. */
export const deleteBlogPostFiles = async (postId: string): Promise<void> => {
  await getStorage()
    .bucket()
    .deleteFiles({ prefix: blogPostStoragePrefix(postId) });
};

/** How many numbered slugs to try before giving up on a title. */
const MAX_SLUG_ATTEMPTS = 50;

export interface PostRequest {
  postId?: unknown;
}

export const parsePostId = (value: unknown): string => {
  if (
    typeof value !== 'string' ||
    !value ||
    value.length > 128 ||
    value.includes('/')
  ) {
    throw new HttpsError('invalid-argument', 'postId must be a document id.');
  }

  return value;
};

/** The caller's own draft, or a refusal that does not say whose it is. */
const readOwnDraft = async (
  db: Firestore,
  postId: string,
  uid: string,
): Promise<Record<string, unknown>> => {
  const snap = await db.collection(BLOG_POSTS_COLLECTION).doc(postId).get();
  const draft = snap.exists ? snap.data() : undefined;

  if (!draft || draft['ownerId'] !== uid) {
    throw new HttpsError('not-found', 'No such blog post.');
  }

  return draft;
};

/** A stored draft that breaks the model is the creator's to fix. */
const checked = <T>(parse: () => T): T => {
  try {
    return parse();
  } catch (error) {
    if (error instanceof BlogPostInvalidError) {
      throw refused(error.message, { reason: 'invalid-post' });
    }

    throw error;
  }
};

/**
 * Copies the post's Bites and BiteTrails into the blocks the page renders.
 *
 * A Bite or BiteTrail of another account is refused: a post shows its
 * creator's own. One that is gone, or a Bite whose photo never arrived, is
 * left out rather than refused, so a post can still be republished after its
 * creator deleted a Bite.
 */
export const snapshotBlocks = async (
  db: Firestore,
  blocks: BlogBlock[],
  uid: string,
  postId: string,
): Promise<PublishedBlogBlock[]> => {
  const biteIds = blocks.flatMap((block) =>
    block.type === 'bite' ? [block.biteId] : [],
  );
  const trailIds = blocks.flatMap((block) =>
    block.type === 'biteTrail' ? [block.biteTrailId] : [],
  );

  const read = async (
    collection: string,
    ids: string[],
  ): Promise<Map<string, Record<string, unknown> | undefined>> => {
    if (ids.length === 0) {
      return new Map();
    }

    const snaps = await db.getAll(
      ...ids.map((id) => db.collection(collection).doc(id)),
    );

    return new Map(snaps.map((snap, i) => [ids[i], snap.data()]));
  };

  const [bites, trails] = await Promise.all([
    read(BITES_COLLECTION, biteIds),
    read(BITE_TRAILS_COLLECTION, [...new Set(trailIds)]),
  ]);

  const foreign = [
    ...[...bites].filter(([, bite]) => bite && bite['userId'] !== uid),
    ...[...trails].filter(([, trail]) => trail && trail['ownerId'] !== uid),
  ].map(([id]) => id);

  if (foreign.length) {
    throw new HttpsError(
      'permission-denied',
      `A post can show your own Bites and BiteTrails only: ${foreign.join(', ')}.`,
    );
  }

  const thumbnails = await copyYouTubeThumbnails(
    postId,
    blocks.flatMap((block) =>
      block.type === 'youtube' ? [block.videoId] : [],
    ),
  );

  return blocks.flatMap((block): PublishedBlogBlock[] => {
    switch (block.type) {
      case 'bite': {
        const bite = bites.get(block.biteId) as Bite | undefined;

        if (!bite || !isListableBite(bite) || !bite.imagePath) {
          return [];
        }

        const published: PublishedBlogBlock = {
          id: block.id,
          type: 'bite',
          biteId: block.biteId,
          name: bite.name ?? '',
          place: bite.place ?? '',
          imageUrl: bite.imagePath,
        };

        return [bite.city ? { ...published, locality: bite.city } : published];
      }
      case 'biteTrail': {
        const trail = trails.get(block.biteTrailId);

        if (!trail) {
          return [];
        }

        const published: PublishedBlogBlock = {
          id: block.id,
          type: 'biteTrail',
          biteTrailId: block.biteTrailId,
          name: typeof trail['name'] === 'string' ? trail['name'] : '',
          biteCount: Array.isArray(trail['biteIds'])
            ? trail['biteIds'].length
            : 0,
          price: typeof trail['price'] === 'number' ? trail['price'] : 0,
        };

        if (typeof trail['imagePath'] === 'string' && trail['imagePath']) {
          published.imageUrl = trail['imagePath'];
        }

        if (typeof trail['currency'] === 'string' && trail['currency']) {
          published.currency = trail['currency'];
        }

        return [published];
      }
      case 'youtube': {
        const thumbnailUrl = thumbnails.get(block.videoId);

        return [thumbnailUrl ? { ...block, thumbnailUrl } : block];
      }
      default:
        return [block];
    }
  });
};

/**
 * The address a post goes live under: the one it already has, or a new one
 * made from its title and numbered past any taken by another post. Runs in
 * the publishing transaction, so two posts cannot claim one slug.
 */
const claimSlug = async (
  db: Firestore,
  transaction: Transaction,
  postId: string,
  stored: unknown,
  title: string,
): Promise<string> => {
  const isFreeFor = async (slug: string): Promise<boolean> => {
    const snap = await transaction.get(
      db.collection(PUBLISHED_BLOG_POSTS_COLLECTION).doc(slug),
    );

    return !snap.exists || snap.data()?.['postId'] === postId;
  };

  if (typeof stored === 'string' && BLOG_SLUG_PATTERN.test(stored)) {
    if (await isFreeFor(stored)) {
      return stored;
    }

    // Only a deleted and recreated draft could get here; never take another
    // post's page, make a new address instead.
    logger.warn('Blog post slug held by another post', { postId, stored });
  }

  const base = slugifyBlogTitle(title);

  for (let n = 1; n <= MAX_SLUG_ATTEMPTS; n++) {
    const slug = numberedBlogSlug(base, n);

    if (await isFreeFor(slug)) {
      return slug;
    }
  }

  throw new HttpsError(
    'resource-exhausted',
    'Every address for this title is taken. Change the title and try again.',
  );
};

/**
 * Publishes the caller's draft, or republishes it with its changes.
 *
 * Only a creator publishes (the role of issue #2328). The draft is validated
 * again here, because the rules can check its shape and not its content.
 */
export const publishBlogPostHandler = async (
  request: CallableRequest<PostRequest>,
): Promise<{ slug: string }> => {
  const uid = requireRole(request, 'creator');
  const postId = parsePostId(request.data?.postId);
  const db = getFirestore();
  const draft = await readOwnDraft(db, postId, uid);

  const title = checked(() => parseBlogTitle(draft['title']));
  const blocks = checked(() => parseBlogBlocks(draft['blocks']));
  const published = await snapshotBlocks(db, blocks, uid, postId);
  const biteCount = published.filter((block) => block.type === 'bite').length;

  if (biteCount === 0) {
    throw refused('A post needs at least one Bite with a photo.', {
      reason: 'no-bite',
    });
  }

  const user =
    (await db.collection(USERS_COLLECTION).doc(uid).get()).data() ?? {};
  const now = Date.now();
  const firstPublishedAtTimestamp =
    typeof draft['firstPublishedAtTimestamp'] === 'number'
      ? draft['firstPublishedAtTimestamp']
      : now;

  const slug = await db.runTransaction(async (transaction) => {
    const claimed = await claimSlug(
      db,
      transaction,
      postId,
      draft['slug'],
      title,
    );
    const copy: PublishedBlogPost = {
      status: 'published',
      slug: claimed,
      postId,
      ownerId: uid,
      title,
      authorName:
        typeof user['displayName'] === 'string' ? user['displayName'] : '',
      blocks: published,
      biteCount,
      firstPublishedAtTimestamp,
      publishedAtTimestamp: now,
    };

    if (typeof user['photoUrl'] === 'string' && user['photoUrl']) {
      copy.authorPhotoUrl = user['photoUrl'];
    }

    transaction.set(
      db.collection(PUBLISHED_BLOG_POSTS_COLLECTION).doc(claimed),
      copy,
    );

    transaction.update(db.collection(BLOG_POSTS_COLLECTION).doc(postId), {
      slug: claimed,
      publishedAtTimestamp: now,
      firstPublishedAtTimestamp,
      publishedVersionTimestamp:
        typeof draft['updatedAtTimestamp'] === 'number'
          ? draft['updatedAtTimestamp']
          : FieldValue.delete(),
      unpublishedAtTimestamp: FieldValue.delete(),
      unpublishedByOperatorAtTimestamp: FieldValue.delete(),
    });

    return claimed;
  });

  logger.info('Blog post published', { postId, slug, biteCount });

  return { slug };
};

/**
 * Turns a live post's public copy into a tombstone that keeps the slug the
 * post's own, and marks the draft offline. The draft itself is kept. Answers
 * false, and writes nothing, for a post that is not live.
 */
export const takeOffline = async (
  db: Firestore,
  postId: string,
  draft: Record<string, unknown>,
  draftFields: Record<string, unknown> = {},
): Promise<string | undefined> => {
  const slug = draft['slug'];

  if (
    typeof slug !== 'string' ||
    typeof draft['publishedAtTimestamp'] !== 'number'
  ) {
    return undefined;
  }

  const now = Date.now();
  const tombstone: PublishedBlogPost = {
    status: 'unpublished',
    slug,
    postId,
    ownerId: String(draft['ownerId']),
    unpublishedAtTimestamp: now,
  };
  const batch = db.batch();

  batch.set(
    db.collection(PUBLISHED_BLOG_POSTS_COLLECTION).doc(slug),
    tombstone,
  );
  batch.update(db.collection(BLOG_POSTS_COLLECTION).doc(postId), {
    publishedAtTimestamp: FieldValue.delete(),
    publishedVersionTimestamp: FieldValue.delete(),
    unpublishedAtTimestamp: now,
    ...draftFields,
  });
  await batch.commit();

  return slug;
};

/**
 * Takes the caller's post offline. The public copy becomes a tombstone that
 * keeps the slug the post's own, and the draft is kept.
 *
 * Any account may take its own post down: like a BiteTrail, the creator role
 * gates publishing, not what an owner may do with what it already published.
 */
export const unpublishBlogPostHandler = async (
  request: CallableRequest<PostRequest>,
): Promise<{ unpublished: boolean }> => {
  requireMember(request, 'You must be signed in to unpublish a blog post.');
  const uid = request.auth.uid;
  const postId = parsePostId(request.data?.postId);
  const db = getFirestore();
  const draft = await readOwnDraft(db, postId, uid);
  const slug = await takeOffline(db, postId, draft);

  if (!slug) {
    return { unpublished: false };
  }

  logger.info('Blog post unpublished', { postId, slug });

  return { unpublished: true };
};

/**
 * Deletes the public copy, or its tombstone, of a deleted draft, and the
 * files copied for it (the video thumbnails of issue #2395). Its slug is
 * free again afterwards. Checks the copy's `postId`, so a stale slug on a
 * draft can never take down another post.
 */
export const handleDeletePublishedBlogPost = async (
  postId: string,
  draft: Record<string, unknown> | undefined,
): Promise<boolean> => {
  await deleteBlogPostFiles(postId);
  const slug = draft?.['slug'];

  if (typeof slug !== 'string' || !slug) {
    return false;
  }

  const ref = getFirestore()
    .collection(PUBLISHED_BLOG_POSTS_COLLECTION)
    .doc(slug);
  const snap = await ref.get();

  if (!snap.exists || snap.data()?.['postId'] !== postId) {
    return false;
  }

  await ref.delete();

  return true;
};

export const publishBlogPost = onAppCheck<PostRequest>(publishBlogPostHandler);
export const unpublishBlogPost = onAppCheck<PostRequest>(
  unpublishBlogPostHandler,
);

export const deletePublishedBlogPostOnDraftDelete = onDocumentDeleted(
  `${BLOG_POSTS_COLLECTION}/{postId}`,
  async (event) => {
    await handleDeletePublishedBlogPost(
      event.params.postId,
      event.data?.data(),
    );
  },
);
