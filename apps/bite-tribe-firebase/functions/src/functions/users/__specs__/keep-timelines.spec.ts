import type { Firestore } from 'firebase-admin/firestore';
import type { FakeFirestore } from './fake-firestore';
import { createFakeFirestore, DELETE_SENTINEL } from './fake-firestore';

let db: FakeFirestore;

jest.mock('firebase-admin/firestore', () => ({
  getFirestore: (): FakeFirestore => db,
  FieldValue: { delete: (): unknown => DELETE_SENTINEL },
}));

jest.mock('firebase-functions', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

jest.mock('firebase-functions/firestore', () => ({
  onDocumentWritten: jest.fn((_path: string, handler: unknown) => handler),
  onDocumentCreated: jest.fn((_path: string, handler: unknown) => handler),
  onDocumentDeleted: jest.fn((_path: string, handler: unknown) => handler),
}));

import {
  backfillTimelineOnFollow,
  keepTimelinesOnBiteWrite,
  pruneTimelineOnUnfollow,
} from '../keep-timelines';
import {
  deleteTimelinesForAccount,
  TIMELINE_BACKFILL_LIMIT,
  timelineEntryPath,
} from '../timeline';

const AUTHOR = 'author-1';
const ACCEPTED = 'accepted-1';
const UNAPPROVED = 'unapproved-1';
const BITE_ID = 'bite-1';

type Data = Record<string, unknown>;

type WriteTrigger = (event: {
  params: { biteId: string };
  data: {
    before: { data: () => Data | undefined };
    after: { data: () => Data | undefined };
  };
}) => Promise<void>;

type EdgeTrigger = (event: {
  params: { followedUid: string; followerUid: string };
  data?: { data: () => Data | undefined };
}) => Promise<void>;

const listableBite = (overrides: Data = {}): Data => ({
  userId: AUTHOR,
  name: 'Ramen',
  imageStatus: 'uploaded',
  createdAt: '2026-11-30T12:00:00.000Z',
  createdAtTimestamp: 1_764_504_000_000,
  position: { latitude: 48.2, longitude: 16.37 },
  geohash: 'u2edk',
  city: 'Vienna',
  ...overrides,
});

/** Runs the Bite trigger as Firestore would for a write from `before` to `after`. */
const writeBite = async (
  before: Data | undefined,
  after: Data | undefined,
  biteId = BITE_ID,
): Promise<void> => {
  if (after) {
    db.seed(`bites/${biteId}`, after);
  }

  await (keepTimelinesOnBiteWrite as unknown as WriteTrigger)({
    params: { biteId },
    data: { before: { data: () => before }, after: { data: () => after } },
  });
};

const followerEdge = (uid: string, accepted: boolean): Data => ({
  createdAt: '2026-11-01T00:00:00.000Z',
  followerUid: uid,
  followedUid: AUTHOR,
  ...(accepted ? { acceptedAt: '2026-11-19T00:00:00.000Z' } : {}),
});

const seedFollower = (uid: string, accepted: boolean): void =>
  db.seed(`users/${AUTHOR}/followers/${uid}`, followerEdge(uid, accepted));

const follow = (uid: string, accepted: boolean): Promise<void> => {
  const edge = followerEdge(uid, accepted);

  db.seed(`users/${AUTHOR}/followers/${uid}`, edge);

  return (backfillTimelineOnFollow as unknown as EdgeTrigger)({
    params: { followedUid: AUTHOR, followerUid: uid },
    data: { data: () => edge },
  });
};

const entry = (uid: string, biteId = BITE_ID): Data | undefined =>
  db.read(timelineEntryPath(uid, biteId));

const timelineIds = async (uid: string): Promise<string[]> =>
  (await db.collection(`users/${uid}/timeline`).get()).docs.map((d) => d.id);

describe('timeline', () => {
  beforeEach(() => {
    db = createFakeFirestore();
    seedFollower(ACCEPTED, true);
    seedFollower(UNAPPROVED, false);
  });

  describe('when a Bite becomes listable', () => {
    it('writes an entry for every follower of a public author', async () => {
      db.seed(`users/${AUTHOR}`, { public: true });

      await writeBite(undefined, listableBite());

      expect(entry(ACCEPTED)).toEqual({
        biteId: BITE_ID,
        authorUid: AUTHOR,
        createdAt: '2026-11-30T12:00:00.000Z',
        createdAtTimestamp: 1_764_504_000_000,
        latitude: 48.2,
        longitude: 16.37,
        geohash: 'u2edk',
        city: 'Vienna',
      });
      expect(entry(UNAPPROVED)).toBeDefined();
    });

    it('writes none for a follower the author blocks or who blocks the author', async () => {
      db.seed(`users/${AUTHOR}`, { public: true });
      db.seed(`users/${AUTHOR}/blocked/${ACCEPTED}`, { blockedUid: ACCEPTED });
      db.seed(`users/${AUTHOR}/blockedBy/${UNAPPROVED}`, {
        blockerUid: UNAPPROVED,
      });

      await writeBite(undefined, listableBite());

      expect(entry(ACCEPTED)).toBeUndefined();
      expect(entry(UNAPPROVED)).toBeUndefined();
    });

    it("writes one only for a private author's accepted followers", async () => {
      db.seed(`users/${AUTHOR}`, { public: false });

      await writeBite(undefined, listableBite());

      expect(entry(ACCEPTED)).toBeDefined();
      expect(entry(UNAPPROVED)).toBeUndefined();
    });

    it('leaves out the position fields a Bite does not have', async () => {
      db.seed(`users/${AUTHOR}`, { public: true });

      await writeBite(
        undefined,
        listableBite({ position: undefined, geohash: undefined, city: '' }),
      );

      expect(entry(ACCEPTED)).toEqual({
        biteId: BITE_ID,
        authorUid: AUTHOR,
        createdAt: '2026-11-30T12:00:00.000Z',
        createdAtTimestamp: 1_764_504_000_000,
      });
    });

    it('writes no entry for a Bite that is not listable, and one once it is', async () => {
      db.seed(`users/${AUTHOR}`, { public: true });
      const pending = listableBite({ imageStatus: 'pending' });

      await writeBite(undefined, pending);

      expect(entry(ACCEPTED)).toBeUndefined();

      await writeBite(pending, listableBite());

      expect(entry(ACCEPTED)).toBeDefined();
    });

    it('writes nothing for an author whose profile is gone', async () => {
      await writeBite(undefined, listableBite());

      expect(entry(ACCEPTED)).toBeUndefined();
    });

    it("keeps the member's viewedAt when a retried event rewrites the entry", async () => {
      db.seed(`users/${AUTHOR}`, { public: true });
      db.seed(timelineEntryPath(ACCEPTED, BITE_ID), {
        biteId: BITE_ID,
        authorUid: AUTHOR,
        city: 'Graz',
        viewedAt: '2026-12-01T08:00:00.000Z',
      });

      await writeBite(undefined, listableBite({ city: undefined }));

      expect(entry(ACCEPTED)).toEqual(
        expect.objectContaining({ viewedAt: '2026-12-01T08:00:00.000Z' }),
      );
      expect(entry(ACCEPTED)).not.toHaveProperty('city');
    });
  });

  describe('when a Bite leaves timelines', () => {
    beforeEach(async () => {
      db.seed(`users/${AUTHOR}`, { public: true });
      await writeBite(undefined, listableBite());
    });

    it('removes every entry when the Bite is deleted', async () => {
      await writeBite(listableBite(), undefined);

      expect(entry(ACCEPTED)).toBeUndefined();
      expect(entry(UNAPPROVED)).toBeUndefined();
    });

    it('removes every entry when the Bite stops being listable', async () => {
      await writeBite(listableBite(), listableBite({ imageStatus: 'refused' }));

      expect(entry(ACCEPTED)).toBeUndefined();
      expect(entry(UNAPPROVED)).toBeUndefined();
    });

    it('removes every entry when the Bite loses its author', async () => {
      await writeBite(listableBite(), listableBite({ userId: undefined }));

      expect(entry(ACCEPTED)).toBeUndefined();
    });

    it("keeps another Bite's entries", async () => {
      await writeBite(undefined, listableBite(), 'bite-2');
      await writeBite(listableBite(), undefined);

      expect(entry(ACCEPTED, 'bite-2')).toBeDefined();
    });
  });

  describe('when a Bite moves', () => {
    beforeEach(async () => {
      db.seed(`users/${AUTHOR}`, { public: true });
      await writeBite(undefined, listableBite());
    });

    it("updates its entries' position fields", async () => {
      await writeBite(
        listableBite(),
        listableBite({
          position: { latitude: 46.05, longitude: 14.5 },
          geohash: 'u241',
          city: 'Ljubljana',
        }),
      );

      expect(entry(ACCEPTED)).toMatchObject({
        latitude: 46.05,
        longitude: 14.5,
        geohash: 'u241',
        city: 'Ljubljana',
      });
      expect(entry(UNAPPROVED)).toMatchObject({ city: 'Ljubljana' });
    });

    it('drops a position field the Bite no longer has', async () => {
      await writeBite(listableBite(), listableBite({ city: undefined }));

      expect(entry(ACCEPTED)).not.toHaveProperty('city');
      expect(entry(ACCEPTED)).toMatchObject({ geohash: 'u2edk' });
    });

    it('rewrites nothing when only other fields change', async () => {
      db.seed(timelineEntryPath(ACCEPTED, BITE_ID), { marker: true });

      await writeBite(listableBite(), listableBite({ name: 'Udon' }));

      expect(entry(ACCEPTED)).toEqual({ marker: true });
    });
  });

  describe('when a follow is created', () => {
    const FOLLOWER = 'follower-9';

    const seedBites = (count: number): void => {
      for (let index = 0; index < count; index += 1) {
        db.seed(
          `bites/bite-${index}`,
          listableBite({ createdAtTimestamp: 1_000 + index }),
        );
      }
    };

    it('back-fills the 20 most recent listable Bites of a public author', async () => {
      db.seed(`users/${AUTHOR}`, { public: true });
      seedBites(25);
      db.seed('bites/newest-pending', {
        ...listableBite({ imageStatus: 'pending', createdAtTimestamp: 9_999 }),
      });
      db.seed('bites/other-author', listableBite({ userId: 'someone-else' }));

      await follow(FOLLOWER, false);

      const ids = await timelineIds(FOLLOWER);

      expect(ids).toHaveLength(TIMELINE_BACKFILL_LIMIT);
      expect(ids).not.toContain('newest-pending');
      expect(ids).not.toContain('other-author');
      expect(ids).toContain('bite-24');
      expect(ids).not.toContain('bite-4');
    });

    it("keeps the member's viewedAt on an entry the back-fill rewrites", async () => {
      db.seed(`users/${AUTHOR}`, { public: true });
      seedBites(1);
      db.seed(timelineEntryPath(FOLLOWER, 'bite-0'), {
        biteId: 'bite-0',
        authorUid: AUTHOR,
        viewedAt: '2026-12-01T08:00:00.000Z',
      });

      await follow(FOLLOWER, false);

      expect(entry(FOLLOWER, 'bite-0')).toEqual(
        expect.objectContaining({
          biteId: 'bite-0',
          viewedAt: '2026-12-01T08:00:00.000Z',
        }),
      );
    });

    it("back-fills a private author's Bites only through an accepted edge", async () => {
      db.seed(`users/${AUTHOR}`, { public: false });
      seedBites(2);

      await follow(FOLLOWER, false);

      expect(await timelineIds(FOLLOWER)).toEqual([]);

      await follow('accepted-9', true);

      expect(await timelineIds('accepted-9')).toHaveLength(2);
    });

    it('back-fills nothing across a block', async () => {
      db.seed(`users/${AUTHOR}`, { public: true });
      db.seed(`users/${FOLLOWER}/blocked/${AUTHOR}`, { blockedUid: AUTHOR });
      seedBites(2);

      await follow(FOLLOWER, false);

      expect(await timelineIds(FOLLOWER)).toEqual([]);
    });
  });

  describe('when a follow ends', () => {
    it("removes every one of the author's entries and keeps the rest", async () => {
      db.seed(timelineEntryPath(ACCEPTED, 'a'), {
        biteId: 'a',
        authorUid: AUTHOR,
      });
      db.seed(timelineEntryPath(ACCEPTED, 'b'), {
        biteId: 'b',
        authorUid: AUTHOR,
      });
      db.seed(timelineEntryPath(ACCEPTED, 'c'), {
        biteId: 'c',
        authorUid: 'someone-else',
      });

      await (pruneTimelineOnUnfollow as unknown as EdgeTrigger)({
        params: { followedUid: AUTHOR, followerUid: ACCEPTED },
      });

      expect(await timelineIds(ACCEPTED)).toEqual(['c']);
    });
  });

  describe('deleteTimelinesForAccount', () => {
    it("deletes the account's timeline and its entries in every other", async () => {
      db.seed(timelineEntryPath(AUTHOR, 'theirs'), {
        biteId: 'theirs',
        authorUid: 'someone-else',
      });
      db.seed(timelineEntryPath(ACCEPTED, 'mine'), {
        biteId: 'mine',
        authorUid: AUTHOR,
      });
      db.seed(timelineEntryPath(ACCEPTED, 'kept'), {
        biteId: 'kept',
        authorUid: 'someone-else',
      });

      const removed = await deleteTimelinesForAccount(
        db as unknown as Firestore,
        AUTHOR,
      );

      expect(removed).toBe(2);
      expect(await timelineIds(AUTHOR)).toEqual([]);
      expect(await timelineIds(ACCEPTED)).toEqual(['kept']);
    });
  });
});
