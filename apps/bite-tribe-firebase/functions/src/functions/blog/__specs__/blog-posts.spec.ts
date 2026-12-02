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

/** An in-memory bucket: what was saved, and what was deleted by prefix. */
const storedFiles = new Map<string, Buffer>();
const deletedPrefixes: string[] = [];

jest.mock('firebase-admin/storage', () => ({
  getStorage: (): unknown => ({
    bucket: (): unknown => ({
      name: 'test-bucket',
      file: (path: string): unknown => ({
        exists: async (): Promise<[boolean]> => [storedFiles.has(path)],
        save: async (bytes: Buffer): Promise<void> => {
          storedFiles.set(path, bytes);
        },
        getMetadata: async (): Promise<unknown[]> => [
          { metadata: { firebaseStorageDownloadTokens: 'token' } },
        ],
      }),
      deleteFiles: async ({ prefix }: { prefix: string }): Promise<void> => {
        deletedPrefixes.push(prefix);
      },
    }),
  }),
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
      public details?: unknown,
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
import { unpublishBlogPostAsOperatorHandler } from '../blog-posts-as-operator';

const CREATOR = 'creator-uid';
const STRANGER = 'stranger-uid';
const OPERATOR = 'operator-uid';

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
  const fetchMock = jest.fn();

  /** YouTube's answers: oEmbed's status, and the thumbnail's response. */
  const answer = ({
    oEmbed = 200,
    thumbnail = {
      ok: true,
      arrayBuffer: async (): Promise<ArrayBuffer> =>
        new Uint8Array([1, 2, 3]).buffer,
    },
  }: {
    oEmbed?: number | Error;
    thumbnail?: object | Error;
  }): void => {
    fetchMock.mockImplementation(async (url: string) => {
      const reply = url.includes('/oembed?') ? oEmbed : thumbnail;

      if (reply instanceof Error) {
        throw reply;
      }

      return typeof reply === 'number'
        ? { status: reply, ok: reply < 400 }
        : reply;
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    storedFiles.clear();
    deletedPrefixes.length = 0;
    answer({});
    global.fetch = fetchMock as never;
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
        {
          id: 'y1',
          type: 'youtube',
          videoId: 'dQw4w9WgXcQ',
          thumbnailUrl: expect.stringContaining(
            encodeURIComponent('blogPosts/post-1/youtube-dQw4w9WgXcQ.jpg'),
          ),
        },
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

    it("copies a video's thumbnail into our Storage once, and reuses it", async () => {
      await call(publishBlogPostHandler, { postId: 'post-1' });
      await call(publishBlogPostHandler, { postId: 'post-1' });

      const thumbnailFetches = fetchMock.mock.calls.filter(([url]) =>
        String(url).startsWith('https://i.ytimg.com/'),
      );
      expect(thumbnailFetches).toEqual([
        ['https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg', expect.anything()],
      ]);
      expect([...storedFiles.keys()]).toEqual([
        'blogPosts/post-1/youtube-dQw4w9WgXcQ.jpg',
      ]);
    });

    it.each([
      ['YouTube answers an error', { ok: false }],
      [
        'the thumbnail is empty',
        {
          ok: true,
          arrayBuffer: async (): Promise<ArrayBuffer> => new ArrayBuffer(0),
        },
      ],
    ])('refuses the publish when %s, naming the video', async (_, response) => {
      answer({ thumbnail: response });

      await expect(
        call(publishBlogPostHandler, { postId: 'post-1' }),
      ).rejects.toMatchObject({
        code: 'failed-precondition',
        message: expect.stringContaining('dQw4w9WgXcQ'),
        details: { reason: 'video-unavailable', videoId: 'dQw4w9WgXcQ' },
      });
      expect(db.exists('publishedBlogPosts/pho-in-ha-noi')).toBe(false);
    });

    it('refuses the publish when YouTube cannot be reached', async () => {
      answer({ oEmbed: new Error('timeout'), thumbnail: new Error('timeout') });

      await expect(
        call(publishBlogPostHandler, { postId: 'post-1' }),
      ).rejects.toMatchObject({ code: 'failed-precondition' });
    });

    it.each([
      [401, 'video-not-embeddable'],
      [403, 'video-not-embeddable'],
      [404, 'video-unavailable'],
      [400, 'video-unavailable'],
    ])(
      'refuses a video YouTube answers %i for, as %s, before copying anything',
      async (status, reason) => {
        answer({ oEmbed: status });

        await expect(
          call(publishBlogPostHandler, { postId: 'post-1' }),
        ).rejects.toMatchObject({
          code: 'failed-precondition',
          details: { reason, videoId: 'dQw4w9WgXcQ' },
        });
        expect(storedFiles.size).toBe(0);
        expect(db.exists('publishedBlogPosts/pho-in-ha-noi')).toBe(false);
      },
    );

    it('asks YouTube again on every publish, even with the thumbnail copied', async () => {
      await call(publishBlogPostHandler, { postId: 'post-1' });
      answer({ oEmbed: 401 });

      await expect(
        call(publishBlogPostHandler, { postId: 'post-1' }),
      ).rejects.toMatchObject({ details: { reason: 'video-not-embeddable' } });
    });

    it('publishes when only the embed check cannot reach YouTube', async () => {
      answer({ oEmbed: new Error('timeout') });

      await expect(
        call(publishBlogPostHandler, { postId: 'post-1' }),
      ).resolves.toEqual({ slug: 'pho-in-ha-noi' });

      answer({ oEmbed: 503 });

      await expect(
        call(publishBlogPostHandler, { postId: 'post-1' }),
      ).resolves.toEqual({ slug: 'pho-in-ha-noi' });
    });

    it('gives each refusal a reason the app can word', async () => {
      db.seed('bites/bite-1', bite({ imagePath: '' }));

      await expect(
        call(publishBlogPostHandler, { postId: 'post-1' }),
      ).rejects.toMatchObject({ details: { reason: 'no-bite' } });

      db.seed('blogPosts/post-1', draft({ title: '' }));

      await expect(
        call(publishBlogPostHandler, { postId: 'post-1' }),
      ).rejects.toMatchObject({ details: { reason: 'invalid-post' } });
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

  describe('unpublishBlogPostAsOperator', () => {
    const asOperator = (postId = 'post-1'): Promise<unknown> =>
      call(
        unpublishBlogPostAsOperatorHandler,
        { postId },
        { uid: OPERATOR, roles: ['admin'] },
      );

    it("takes a creator's post offline and marks the draft", async () => {
      await call(publishBlogPostHandler, { postId: 'post-1' });

      await expect(asOperator()).resolves.toEqual({ unpublished: true });

      expect(db.read('publishedBlogPosts/pho-in-ha-noi')).toMatchObject({
        status: 'unpublished',
        postId: 'post-1',
        ownerId: CREATOR,
      });
      const stored = db.read('blogPosts/post-1');
      expect(stored).toMatchObject({
        slug: 'pho-in-ha-noi',
        title: 'Phở in Hà Nội',
      });
      expect(stored).not.toHaveProperty('publishedAtTimestamp');
      expect(stored?.['unpublishedByOperatorAtTimestamp']).toEqual(
        expect.any(Number),
      );
    });

    it('clears the mark when the creator publishes again', async () => {
      await call(publishBlogPostHandler, { postId: 'post-1' });
      await asOperator();

      await call(publishBlogPostHandler, { postId: 'post-1' });

      expect(db.read('publishedBlogPosts/pho-in-ha-noi')).toMatchObject({
        status: 'published',
      });
      expect(db.read('blogPosts/post-1')).not.toHaveProperty(
        'unpublishedByOperatorAtTimestamp',
      );
    });

    it('does nothing to a post that is not live, and refuses an unknown one', async () => {
      await expect(asOperator()).resolves.toEqual({ unpublished: false });
      expect(db.read('blogPosts/post-1')).not.toHaveProperty(
        'unpublishedByOperatorAtTimestamp',
      );
      await expect(asOperator('missing')).rejects.toMatchObject({
        code: 'not-found',
      });
    });

    it('refuses a caller without the operator role, the creator included', async () => {
      await call(publishBlogPostHandler, { postId: 'post-1' });

      for (const caller of [
        { uid: CREATOR, roles: ['creator'] },
        { uid: STRANGER, roles: [] },
      ]) {
        await expect(
          call(
            unpublishBlogPostAsOperatorHandler,
            { postId: 'post-1' },
            caller,
          ),
        ).rejects.toMatchObject({ code: 'permission-denied' });
      }
      await expect(
        call(
          unpublishBlogPostAsOperatorHandler,
          { postId: 'post-1' },
          { signedIn: false },
        ),
      ).rejects.toMatchObject({ code: 'unauthenticated' });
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
      expect(deletedPrefixes).toEqual(['blogPosts/post-1/']);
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
