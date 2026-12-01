import type { FakeFirestore } from '../../users/__specs__/fake-firestore';
import {
  DELETE_SENTINEL,
  createFakeFirestore,
} from '../../users/__specs__/fake-firestore';

let db: FakeFirestore;

jest.mock('firebase-admin/firestore', () => ({
  getFirestore: (): FakeFirestore => db,
  FieldValue: { delete: (): unknown => DELETE_SENTINEL },
}));

jest.mock('firebase-functions', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

jest.mock('firebase-functions/firestore', () => ({
  onDocumentDeleted: jest.fn((_path, handler) => handler),
}));

jest.mock('firebase-functions/https', () => ({
  HttpsError: class HttpsError extends Error {
    constructor(
      public code: string,
      message: string,
    ) {
      super(message);
    }
  },
}));

jest.mock('../../shared/callable-options', () => ({
  onAppCheck: jest.fn((handler) => handler),
}));

import {
  handleDeletePublishedBlogPost,
  publishBlogPostHandler,
  unpublishBlogPostHandler,
} from '../blog-posts';

const CREATOR = 'creator-uid';
const STRANGER = 'stranger-uid';

type Handler = (request: never) => Promise<unknown>;

const call = <H extends Handler>(
  handler: H,
  data: unknown,
  {
    uid = CREATOR,
    roles = ['creator'],
    provider = 'password',
    signedIn = true,
  }: {
    uid?: string;
    roles?: string[];
    provider?: string;
    signedIn?: boolean;
  } = {},
): ReturnType<H> =>
  handler(
    (signedIn
      ? {
          auth: {
            uid,
            token: { roles, firebase: { sign_in_provider: provider } },
          },
          data,
        }
      : { data }) as never,
  ) as ReturnType<H>;

const textDoc = (value: string): Record<string, unknown> => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: value }] }],
});

const draft = (
  over: Record<string, unknown> = {},
): Record<string, unknown> => ({
  ownerId: CREATOR,
  tripId: 'trip-1',
  title: 'Phở in Hà Nội',
  blocks: [
    { id: 'h1', type: 'heading', text: 'Day 1' },
    { id: 't1', type: 'text', doc: textDoc('Plastic stools.') },
    { id: 'b1', type: 'bite', biteId: 'bite-1' },
    { id: 'y1', type: 'youtube', videoId: 'dQw4w9WgXcQ' },
    { id: 'r1', type: 'biteTrail', biteTrailId: 'trail-1' },
  ],
  updatedAtTimestamp: 1000,
  ...over,
});

const bite = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  userId: CREATOR,
  name: 'Bún chả',
  place: 'Hương Liên',
  city: 'Hanoi',
  imagePath: 'https://example.test/bun-cha.jpg',
  imageStatus: 'uploaded',
  ...over,
});

describe('blog posts', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    db = createFakeFirestore();
    db.seed('blogPosts/post-1', draft());
    db.seed('bites/bite-1', bite());
    db.seed(
      'bites/bite-2',
      bite({ name: 'Phở', imagePath: 'https://x/p.jpg' }),
    );
    db.seed('biteTrails/trail-1', {
      ownerId: CREATOR,
      name: 'Hanoi in five bites',
      imagePath: 'https://example.test/trail.jpg',
      biteIds: ['bite-1', 'bite-2'],
      price: 0,
      currency: 'EUR',
    });
    db.seed(`users/${CREATOR}`, {
      displayName: 'Lena Travels',
      photoUrl: 'https://example.test/lena.jpg',
    });
  });

  describe('publishBlogPost', () => {
    it('refuses a caller without the creator role, or signed out', async () => {
      await expect(
        call(publishBlogPostHandler, { postId: 'post-1' }, { roles: [] }),
      ).rejects.toMatchObject({ code: 'permission-denied' });
      await expect(
        call(publishBlogPostHandler, { postId: 'post-1' }, { signedIn: false }),
      ).rejects.toMatchObject({ code: 'unauthenticated' });
      expect(db.exists('publishedBlogPosts/pho-in-ha-noi')).toBe(false);
    });

    it("refuses another account's draft without saying it exists", async () => {
      await expect(
        call(publishBlogPostHandler, { postId: 'post-1' }, { uid: STRANGER }),
      ).rejects.toMatchObject({ code: 'not-found' });
    });

    it('publishes a copy carrying what the page shows', async () => {
      const result = await call(publishBlogPostHandler, { postId: 'post-1' });

      expect(result).toEqual({ slug: 'pho-in-ha-noi' });
      const copy = db.read('publishedBlogPosts/pho-in-ha-noi');
      expect(copy).toMatchObject({
        status: 'published',
        slug: 'pho-in-ha-noi',
        postId: 'post-1',
        ownerId: CREATOR,
        title: 'Phở in Hà Nội',
        authorName: 'Lena Travels',
        authorPhotoUrl: 'https://example.test/lena.jpg',
        biteCount: 1,
      });
      expect(copy?.['blocks']).toEqual([
        { id: 'h1', type: 'heading', text: 'Day 1' },
        { id: 't1', type: 'text', doc: textDoc('Plastic stools.') },
        {
          id: 'b1',
          type: 'bite',
          biteId: 'bite-1',
          name: 'Bún chả',
          place: 'Hương Liên',
          imageUrl: 'https://example.test/bun-cha.jpg',
          locality: 'Hanoi',
        },
        { id: 'y1', type: 'youtube', videoId: 'dQw4w9WgXcQ' },
        {
          id: 'r1',
          type: 'biteTrail',
          biteTrailId: 'trail-1',
          name: 'Hanoi in five bites',
          imageUrl: 'https://example.test/trail.jpg',
          biteCount: 2,
          price: 0,
          currency: 'EUR',
        },
      ]);
      expect(db.read('blogPosts/post-1')).toMatchObject({
        slug: 'pho-in-ha-noi',
        publishedVersionTimestamp: 1000,
      });
    });

    it('keeps the slug and the first publish date when republished', async () => {
      await call(publishBlogPostHandler, { postId: 'post-1' });
      const first = db.read('blogPosts/post-1');
      db.seed('blogPosts/post-1', {
        ...first,
        title: 'A new title',
        updatedAtTimestamp: 2000,
      });

      const result = await call(publishBlogPostHandler, { postId: 'post-1' });

      expect(result).toEqual({ slug: 'pho-in-ha-noi' });
      expect(db.read('publishedBlogPosts/pho-in-ha-noi')).toMatchObject({
        title: 'A new title',
        firstPublishedAtTimestamp: first?.['firstPublishedAtTimestamp'],
      });
      expect(db.read('blogPosts/post-1')).toMatchObject({
        publishedVersionTimestamp: 2000,
        firstPublishedAtTimestamp: first?.['firstPublishedAtTimestamp'],
      });
      expect(db.exists('publishedBlogPosts/a-new-title')).toBe(false);
    });

    it("numbers the slug past another post's, live or unpublished", async () => {
      db.seed('publishedBlogPosts/pho-in-ha-noi', {
        status: 'published',
        postId: 'other-post',
      });
      db.seed('publishedBlogPosts/pho-in-ha-noi-2', {
        status: 'unpublished',
        postId: 'another-post',
      });

      const result = await call(publishBlogPostHandler, { postId: 'post-1' });

      expect(result).toEqual({ slug: 'pho-in-ha-noi-3' });
      expect(db.read('publishedBlogPosts/pho-in-ha-noi')).toMatchObject({
        postId: 'other-post',
      });
    });

    it("refuses a post showing another account's Bite or BiteTrail", async () => {
      db.seed('bites/bite-1', bite({ userId: STRANGER }));

      await expect(
        call(publishBlogPostHandler, { postId: 'post-1' }),
      ).rejects.toMatchObject({ code: 'permission-denied' });

      db.seed('bites/bite-1', bite());
      db.seed('biteTrails/trail-1', { ownerId: STRANGER, name: 'Theirs' });

      await expect(
        call(publishBlogPostHandler, { postId: 'post-1' }),
      ).rejects.toMatchObject({ code: 'permission-denied' });
      expect(db.exists('publishedBlogPosts/pho-in-ha-noi')).toBe(false);
    });

    it('leaves out a deleted Bite, a Bite without its photo and a deleted trail', async () => {
      db.seed(
        'blogPosts/post-1',
        draft({
          blocks: [
            { id: 'b1', type: 'bite', biteId: 'bite-1' },
            { id: 'b2', type: 'bite', biteId: 'gone' },
            { id: 'b3', type: 'bite', biteId: 'bite-2' },
            { id: 'r1', type: 'biteTrail', biteTrailId: 'gone-trail' },
          ],
        }),
      );
      db.seed('bites/bite-2', bite({ imageStatus: 'pending' }));

      await call(publishBlogPostHandler, { postId: 'post-1' });

      const copy = db.read('publishedBlogPosts/pho-in-ha-noi');
      expect(
        (copy?.['blocks'] as { id: string }[]).map((block) => block.id),
      ).toEqual(['b1']);
      expect(copy?.['biteCount']).toBe(1);
    });

    it('refuses a post with no Bite left to show', async () => {
      db.seed('bites/bite-1', bite({ imagePath: '' }));

      await expect(
        call(publishBlogPostHandler, { postId: 'post-1' }),
      ).rejects.toMatchObject({ code: 'failed-precondition' });
    });

    it.each([
      [
        'a javascript: link',
        {
          id: 't2',
          type: 'text',
          doc: {
            type: 'doc',
            content: [
              {
                type: 'paragraph',
                content: [
                  {
                    type: 'text',
                    text: 'x',
                    marks: [
                      { type: 'link', attrs: { href: 'javascript:alert(1)' } },
                    ],
                  },
                ],
              },
            ],
          },
        },
      ],
      [
        'an underline',
        {
          id: 't2',
          type: 'text',
          doc: {
            type: 'doc',
            content: [
              {
                type: 'paragraph',
                content: [
                  { type: 'text', text: 'x', marks: [{ type: 'underline' }] },
                ],
              },
            ],
          },
        },
      ],
      ['an HTML block', { id: 'x', type: 'html', html: '<script>' }],
    ])('refuses a stored draft holding %s', async (_, extra) => {
      db.seed(
        'blogPosts/post-1',
        draft({ blocks: [...(draft()['blocks'] as unknown[]), extra] }),
      );

      await expect(
        call(publishBlogPostHandler, { postId: 'post-1' }),
      ).rejects.toMatchObject({ code: 'failed-precondition' });
      expect(db.exists('publishedBlogPosts/pho-in-ha-noi')).toBe(false);
    });

    it('publishes from minimal data, with no optional field invented', async () => {
      db.seed('blogPosts/post-1', draft({ updatedAtTimestamp: undefined }));
      db.seed('bites/bite-1', bite({ city: undefined }));
      db.seed('biteTrails/trail-1', { ownerId: CREATOR });
      db.seed(`users/${CREATOR}`, {});

      await call(publishBlogPostHandler, { postId: 'post-1' });

      const copy = db.read('publishedBlogPosts/pho-in-ha-noi');
      expect(copy?.['authorName']).toBe('');
      expect(copy).not.toHaveProperty('authorPhotoUrl');
      const blocks = copy?.['blocks'] as Record<string, unknown>[];
      expect(
        blocks.find((block) => block['type'] === 'bite'),
      ).not.toHaveProperty('locality');
      expect(blocks.find((block) => block['type'] === 'biteTrail')).toEqual({
        id: 'r1',
        type: 'biteTrail',
        biteTrailId: 'trail-1',
        name: '',
        biteCount: 0,
        price: 0,
      });
      expect(db.read('blogPosts/post-1')).not.toHaveProperty(
        'publishedVersionTimestamp',
      );
    });

    it('refuses a malformed post id', async () => {
      await expect(
        call(publishBlogPostHandler, { postId: 'a/b' }),
      ).rejects.toMatchObject({ code: 'invalid-argument' });
    });
  });

  describe('unpublishBlogPost', () => {
    it('leaves a tombstone holding the slug, and keeps the draft', async () => {
      await call(publishBlogPostHandler, { postId: 'post-1' });

      const result = await call(
        unpublishBlogPostHandler,
        { postId: 'post-1' },
        { roles: [] },
      );

      expect(result).toEqual({ unpublished: true });
      const tombstone = db.read('publishedBlogPosts/pho-in-ha-noi');
      expect(tombstone).toMatchObject({
        status: 'unpublished',
        postId: 'post-1',
        ownerId: CREATOR,
      });
      expect(tombstone).not.toHaveProperty('blocks');
      expect(tombstone).not.toHaveProperty('title');
      const stored = db.read('blogPosts/post-1');
      expect(stored).toMatchObject({ slug: 'pho-in-ha-noi' });
      expect(stored).not.toHaveProperty('publishedAtTimestamp');
      expect(stored?.['unpublishedAtTimestamp']).toEqual(expect.any(Number));
    });

    it('gets the same address back when republished', async () => {
      await call(publishBlogPostHandler, { postId: 'post-1' });
      await call(unpublishBlogPostHandler, { postId: 'post-1' });

      const result = await call(publishBlogPostHandler, { postId: 'post-1' });

      expect(result).toEqual({ slug: 'pho-in-ha-noi' });
      expect(db.read('publishedBlogPosts/pho-in-ha-noi')).toMatchObject({
        status: 'published',
      });
      expect(db.read('blogPosts/post-1')).not.toHaveProperty(
        'unpublishedAtTimestamp',
      );
    });

    it('does nothing to a draft that is not live', async () => {
      await expect(
        call(unpublishBlogPostHandler, { postId: 'post-1' }),
      ).resolves.toEqual({ unpublished: false });
    });

    it("refuses another account's post and an anonymous session", async () => {
      await call(publishBlogPostHandler, { postId: 'post-1' });

      await expect(
        call(unpublishBlogPostHandler, { postId: 'post-1' }, { uid: STRANGER }),
      ).rejects.toMatchObject({ code: 'not-found' });
      await expect(
        call(
          unpublishBlogPostHandler,
          { postId: 'post-1' },
          { provider: 'anonymous' },
        ),
      ).rejects.toMatchObject({ code: 'permission-denied' });
      expect(db.read('publishedBlogPosts/pho-in-ha-noi')).toMatchObject({
        status: 'published',
      });
    });
  });

  describe('deleting a draft', () => {
    it('deletes its public copy', async () => {
      await call(publishBlogPostHandler, { postId: 'post-1' });

      await expect(
        handleDeletePublishedBlogPost('post-1', db.read('blogPosts/post-1')),
      ).resolves.toBe(true);
      expect(db.exists('publishedBlogPosts/pho-in-ha-noi')).toBe(false);
    });

    it("never deletes another post's copy under a stale slug", async () => {
      db.seed('publishedBlogPosts/taken', { postId: 'other-post' });

      await expect(
        handleDeletePublishedBlogPost('post-1', { slug: 'taken' }),
      ).resolves.toBe(false);
      expect(db.exists('publishedBlogPosts/taken')).toBe(true);
    });
  });
});
