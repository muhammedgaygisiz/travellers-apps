import type { FakeFirestore } from '../../users/__specs__/fake-firestore';
import { createFakeFirestore } from '../../users/__specs__/fake-firestore';

let db: FakeFirestore;

jest.mock('firebase-admin/firestore', () => ({
  getFirestore: (): FakeFirestore => db,
  Timestamp: class Timestamp {},
}));

jest.mock('firebase-functions', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

jest.mock('firebase-functions/https', () => ({
  onRequest: jest.fn((handler: unknown) => handler),
}));

import { renderBlogPage } from '../render-blog-page';
import {
  MISSING_CACHE_CONTROL,
  PUBLISHED_CACHE_CONTROL,
  SITEMAP_CACHE_CONTROL,
} from '../render-city-page';

type Res = { status: jest.Mock; send: jest.Mock; set: jest.Mock };
type Handler = (req: { path: string }, res: Res) => Promise<void>;

const respond = async (
  path: string,
): Promise<{
  status: number;
  body: string;
  headers: Record<string, string>;
}> => {
  const res: Res = { status: jest.fn(), send: jest.fn(), set: jest.fn() };
  res.status.mockReturnValue(res);

  await (renderBlogPage as unknown as Handler)({ path }, res);

  return {
    status: res.status.mock.calls[0][0],
    body: res.send.mock.calls[0][0],
    headers: Object.fromEntries(res.set.mock.calls),
  };
};

const published = (
  slug: string,
  over: Record<string, unknown> = {},
): Record<string, unknown> => ({
  status: 'published',
  slug,
  postId: `post-${slug}`,
  ownerId: 'creator',
  title: `Post ${slug}`,
  authorName: 'Lena Travels',
  blocks: [
    {
      id: 'b',
      type: 'bite',
      biteId: 'bite-1',
      name: 'Bún chả',
      place: 'Hương Liên',
      imageUrl: `https://img.test/${slug}.jpg`,
    },
  ],
  biteCount: 1,
  firstPublishedAtTimestamp: Date.UTC(2026, 1, 12),
  publishedAtTimestamp: Date.UTC(2026, 1, 14),
  ...over,
});

describe('renderBlogPage', () => {
  beforeEach(() => {
    db = createFakeFirestore();
    db.seed('publishedBlogPosts/hanoi', published('hanoi'));
    db.seed(
      'publishedBlogPosts/bangkok',
      published('bangkok', { firstPublishedAtTimestamp: Date.UTC(2026, 2, 1) }),
    );
    db.seed('publishedBlogPosts/taken-down', {
      status: 'unpublished',
      slug: 'taken-down',
      postId: 'p',
      ownerId: 'creator',
      unpublishedAtTimestamp: 1,
    });
  });

  it('serves a published post, cached like a city page', async () => {
    const response = await respond('/blog/hanoi');

    expect(response.status).toBe(200);
    expect(response.headers['Cache-Control']).toBe(PUBLISHED_CACHE_CONTROL);
    expect(response.headers['Content-Type']).toContain('text/html');
    expect(response.body).toContain('<h1>Post hanoi</h1>');
  });

  it('answers 410 for an unpublished post and 404 for an unknown one', async () => {
    const gone = await respond('/blog/taken-down');
    expect(gone.status).toBe(410);
    expect(gone.headers['Cache-Control']).toBe(MISSING_CACHE_CONTROL);
    expect(gone.body).not.toContain('Post');

    expect((await respond('/blog/no-such-post')).status).toBe(404);
  });

  it.each([
    '/blog/Hanoi',
    '/blog/han..oi',
    '/blog/%2Fetc',
    '/blog/%E0%A4%A',
    '/blog/hanoi/extra',
    '/elsewhere/hanoi',
  ])('answers 404 for %s', async (path) => {
    expect((await respond(path)).status).toBe(404);
  });

  it('lists the published posts on /blog, newest first, without tombstones', async () => {
    const response = await respond('/blog');

    expect(response.status).toBe(200);
    expect(response.headers['Cache-Control']).toBe(SITEMAP_CACHE_CONTROL);
    expect(response.body.indexOf('Post bangkok')).toBeLessThan(
      response.body.indexOf('Post hanoi'),
    );
    expect(response.body).not.toContain('taken-down');
  });

  it('answers 404 on /blog while nothing is published', async () => {
    db = createFakeFirestore();

    expect((await respond('/blog')).status).toBe(404);
  });

  it('lists every published post and its photos in the sitemap', async () => {
    const response = await respond('/blog/sitemap.xml');

    expect(response.status).toBe(200);
    expect(response.headers['Content-Type']).toContain('application/xml');
    expect(response.body).toContain('<loc>https://bitetribe.app/blog</loc>');
    expect(response.body).toContain(
      '<loc>https://bitetribe.app/blog/hanoi</loc>',
    );
    expect(response.body).toContain('<lastmod>2026-02-14</lastmod>');
    expect(response.body).toContain('https://img.test/hanoi.jpg');
    expect(response.body).not.toContain('taken-down');
  });

  it('answers 500 when reading fails', async () => {
    db = {
      collection: () => {
        throw new Error('down');
      },
    } as never;

    expect((await respond('/blog/hanoi')).status).toBe(500);
  });
});
