import type { Firestore } from 'firebase-admin/firestore';
import type { CallableRequest } from 'firebase-functions/https';
import type { FakeFirestore } from './fake-firestore';
import { createFakeFirestore, DELETE_SENTINEL } from './fake-firestore';

let db: FakeFirestore;

jest.mock('firebase-admin/firestore', () => ({
  getFirestore: (): FakeFirestore => db,
  FieldPath: { documentId: (): string => '__name__' },
  FieldValue: { delete: (): unknown => DELETE_SENTINEL },
}));

jest.mock('firebase-functions', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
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
  onCall: jest.fn((_options, handler) => handler),
}));

import {
  backfillTimelines,
  BackfillTimelinesRequest,
  BackfillTimelinesResult,
  backfillTimelinesHandler,
  TIMELINE_BACKFILL_PAGE_SIZE,
  TIMELINE_BACKFILL_RUN_DOCS,
} from '../backfill-timelines';
import { TIMELINE_BACKFILL_LIMIT, timelineEntryPath } from '../timeline';

type Data = Record<string, unknown>;

const PUBLIC_AUTHOR = 'author-public';
const PRIVATE_AUTHOR = 'author-private';
const FAN = 'fan-1';
const ASKER = 'asker-1';
const BLOCKED = 'blocked-1';

const bite = (
  userId: string,
  createdAtTimestamp: number,
  extra: Data = {},
): Data => ({
  userId,
  name: 'Ramen',
  imageStatus: 'uploaded',
  createdAt: new Date(createdAtTimestamp).toISOString(),
  createdAtTimestamp,
  ...extra,
});

const seedFollow = (
  authorUid: string,
  followerUid: string,
  accepted: boolean,
  store: FakeFirestore = db,
): void =>
  store.seed(`users/${authorUid}/followers/${followerUid}`, {
    followerUid,
    followedUid: authorUid,
    ...(accepted ? { acceptedAt: '2026-11-19T00:00:00.000Z' } : {}),
  });

/** Every timeline entry in the store, by path. */
const timelines = async (store: FakeFirestore = db): Promise<Data> =>
  Object.fromEntries(
    (await store.collectionGroup('timeline').get()).docs.map((doc) => [
      doc.ref.path,
      doc.data(),
    ]),
  );

const call = (
  dryRun: boolean,
  store: FakeFirestore = db,
): Promise<BackfillTimelinesResult> =>
  backfillTimelines({ db: store as unknown as Firestore, dryRun });

/** Calls until the run reports complete, as the admin app does. */
const runToEnd = async (
  dryRun: boolean,
  store: FakeFirestore = db,
): Promise<BackfillTimelinesResult> => {
  for (;;) {
    const result = await call(dryRun, store);

    if (result.complete) {
      return result;
    }
  }
};

/**
 * Two authors, each followed by a fan, an unanswered asker and an account
 * blocked by the author. The public author has 25 listable Bites and one
 * that is not; the private author has two.
 */
const seedTribe = (store: FakeFirestore = db): void => {
  store.seed(`users/${PUBLIC_AUTHOR}`, { public: true });
  store.seed(`users/${PRIVATE_AUTHOR}`, { public: false });
  store.seed(`users/${FAN}`, { public: true });
  store.seed(`users/${ASKER}`, { public: true });
  store.seed(`users/${BLOCKED}`, { public: true });

  for (const author of [PUBLIC_AUTHOR, PRIVATE_AUTHOR]) {
    seedFollow(author, FAN, true, store);
    seedFollow(author, ASKER, false, store);
    seedFollow(author, BLOCKED, true, store);
    store.seed(`users/${author}/blocked/${BLOCKED}`, { blockedUid: BLOCKED });
  }

  for (let index = 0; index < 25; index += 1) {
    store.seed(`bites/public-${index}`, bite(PUBLIC_AUTHOR, 1_000 + index));
  }
  store.seed(
    'bites/public-pending',
    bite(PUBLIC_AUTHOR, 9_999, { imageStatus: 'pending' }),
  );
  store.seed('bites/private-0', bite(PRIVATE_AUTHOR, 1_000));
  store.seed('bites/private-1', bite(PRIVATE_AUTHOR, 2_000));
};

describe('backfillTimelines', () => {
  beforeEach(() => {
    db = createFakeFirestore();
    seedTribe();
  });

  describe('a dry run', () => {
    it('reports the follow edges and the entries a run would write', async () => {
      await expect(runToEnd(true)).resolves.toEqual({
        dryRun: true,
        complete: true,
        users: 5,
        follows: 6,
        // FAN and ASKER receive the public author's newest 20; only FAN the
        // private author's two.
        entries: 2 * TIMELINE_BACKFILL_LIMIT + 2,
      });
    });

    it('writes no entry', async () => {
      await runToEnd(true);

      await expect(timelines()).resolves.toEqual({});
    });
  });

  describe('a run', () => {
    it('writes what a dry run counted', async () => {
      const dryRun = await runToEnd(true);
      const run = await runToEnd(false);

      expect(run).toEqual({ ...dryRun, dryRun: false });
      expect(Object.keys(await timelines())).toHaveLength(run.entries);
    });

    it("writes a public author's newest listable Bites, at most 20, for every follower", async () => {
      await runToEnd(false);

      for (const follower of [FAN, ASKER]) {
        for (let index = 5; index < 25; index += 1) {
          expect(
            db.read(timelineEntryPath(follower, `public-${index}`)),
          ).toMatchObject({
            biteId: `public-${index}`,
            authorUid: PUBLIC_AUTHOR,
          });
        }
        expect(
          db.read(timelineEntryPath(follower, 'public-4')),
        ).toBeUndefined();
        expect(
          db.read(timelineEntryPath(follower, 'public-pending')),
        ).toBeUndefined();
      }
    });

    it("writes a private author's Bites for accepted followers only", async () => {
      await runToEnd(false);

      expect(db.read(timelineEntryPath(FAN, 'private-0'))).toBeDefined();
      expect(db.read(timelineEntryPath(ASKER, 'private-0'))).toBeUndefined();
    });

    it('writes nothing for a follower the author blocks', async () => {
      await runToEnd(false);

      const blockedTimeline = Object.keys(await timelines()).filter((path) =>
        path.startsWith(`users/${BLOCKED}/`),
      );

      expect(blockedTimeline).toEqual([]);
    });

    it('changes no entry and adds none when run again', async () => {
      await runToEnd(false);
      const first = await timelines();

      await runToEnd(false);

      await expect(timelines()).resolves.toEqual(first);
    });

    it('keeps an entry the triggers wrote for an older Bite', async () => {
      const kept = timelineEntryPath(FAN, 'public-0');

      db.seed(kept, { biteId: 'public-0', authorUid: PUBLIC_AUTHOR });

      await runToEnd(false);

      expect(db.read(kept)).toEqual({
        biteId: 'public-0',
        authorUid: PUBLIC_AUTHOR,
      });
    });
  });

  describe('across pages', () => {
    const MANY_AUTHORS = TIMELINE_BACKFILL_PAGE_SIZE * 2 + 3;

    const seedManyAuthors = (store: FakeFirestore): void => {
      for (let index = 0; index < MANY_AUTHORS; index += 1) {
        const author = `many-${String(index).padStart(3, '0')}`;

        store.seed(`users/${author}`, { public: true });
        seedFollow(author, FAN, false, store);
        store.seed(`bites/${author}-bite`, bite(author, 1_000 + index));
      }
    };

    beforeEach(() => seedManyAuthors(db));

    it('answers one page per call and completes on the last', async () => {
      const first = await call(false);

      expect(first).toMatchObject({
        complete: false,
        users: TIMELINE_BACKFILL_PAGE_SIZE,
      });
      expect(
        db.read(`migrationRuns/${TIMELINE_BACKFILL_RUN_DOCS.run}`)?.['cursor'],
      ).toBeDefined();

      const last = await runToEnd(false);

      expect(last.users).toBe(MANY_AUTHORS + 5);
    });

    it('starts a new run after a complete one', async () => {
      await runToEnd(false);

      await expect(call(false)).resolves.toMatchObject({
        users: TIMELINE_BACKFILL_PAGE_SIZE,
      });
    });

    it('keeps the dry run and the run apart', async () => {
      await call(true);

      await expect(call(false)).resolves.toMatchObject({
        users: TIMELINE_BACKFILL_PAGE_SIZE,
      });
    });

    it('ends, interrupted after any page, with the timelines of an uninterrupted run', async () => {
      const uninterrupted = createFakeFirestore();

      seedTribe(uninterrupted);
      seedManyAuthors(uninterrupted);
      await runToEnd(false, uninterrupted);

      // The second page's call dies on its first commit, after part of the
      // page may be written; the next press carries on from the cursor.
      await call(false);
      const failing = {
        ...db,
        batch: (): unknown => ({
          set: (): undefined => undefined,
          commit: (): Promise<never> =>
            Promise.reject(new Error('DEADLINE_EXCEEDED')),
        }),
      } as unknown as FakeFirestore;

      await expect(call(false, failing)).rejects.toThrow('DEADLINE_EXCEEDED');
      await runToEnd(false);

      await expect(timelines()).resolves.toEqual(
        await timelines(uninterrupted),
      );
    });
  });
});

describe('backfillTimelinesHandler', () => {
  const asCaller = (
    roles: string[],
    data?: BackfillTimelinesRequest,
  ): CallableRequest<BackfillTimelinesRequest | undefined> =>
    ({
      data,
      auth: { uid: 'operator-1', token: { roles } },
    }) as unknown as CallableRequest<BackfillTimelinesRequest | undefined>;

  beforeEach(() => {
    db = createFakeFirestore();
    seedTribe();
  });

  it('refuses a caller without the admin role', async () => {
    await expect(
      backfillTimelinesHandler(asCaller([], { dryRun: false })),
    ).rejects.toMatchObject({ code: 'permission-denied' });

    await expect(timelines()).resolves.toEqual({});
  });

  it('runs a dry run only when asked for one', async () => {
    await expect(
      backfillTimelinesHandler(asCaller(['admin'], { dryRun: true })),
    ).resolves.toMatchObject({ dryRun: true });
    await expect(timelines()).resolves.toEqual({});

    await expect(
      backfillTimelinesHandler(asCaller(['admin'])),
    ).resolves.toMatchObject({ dryRun: false, complete: true });
    expect(Object.keys(await timelines()).length).toBeGreaterThan(0);
  });
});
