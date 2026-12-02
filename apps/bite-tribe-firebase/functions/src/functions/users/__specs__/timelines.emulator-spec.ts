import { deleteApp, getApps, initializeApp } from 'firebase-admin/app';
import { DocumentData, getFirestore } from 'firebase-admin/firestore';
import { MIGRATION_RUNS_COLLECTION } from '../../shared/migration-runs';
import { backfillTimelines } from '../backfill-timelines';
import {
  backfillTimelineOnFollow,
  keepTimelinesOnBiteWrite,
  pruneTimelineOnUnfollow,
} from '../keep-timelines';
import { TIMELINE_SUBCOLLECTION } from '../timeline';

/**
 * The timeline end to end against the Firestore emulator: the validation of
 * epic #2384. The first spec follows, posts, reads, unfollows and reads again;
 * the second runs the migration (#2386) over the same follows and finds the
 * timeline unchanged, because the triggers (#2385) and the migration share one
 * writer.
 *
 * Only the Firestore emulator runs, not the Functions one, so each trigger is
 * run by hand with the event the write would have raised. Everything they read
 * and write is real.
 */
const PROJECT_ID = 'bite-tribe-emulator-tests';

const AUTHOR = 'timeline-author';
const FOLLOWER = 'timeline-follower';
const BITE = 'timeline-bite';

type TriggerRun = { run: (event: unknown) => Promise<unknown> };

const snapshot = (data: DocumentData | undefined): unknown => ({
  data: () => data,
  exists: data !== undefined,
});

const db = (): FirebaseFirestore.Firestore => getFirestore();

const followerEdge = (): FirebaseFirestore.DocumentReference =>
  db().doc(`users/${AUTHOR}/followers/${FOLLOWER}`);

/** A one-tap follow of a public profile: both edges, then the trigger. */
const follow = async (): Promise<void> => {
  const edge = { followerUid: FOLLOWER, createdAt: new Date().toISOString() };

  await followerEdge().set(edge);
  await db()
    .doc(`users/${FOLLOWER}/following/${AUTHOR}`)
    .set({ followedUid: AUTHOR });
  await (backfillTimelineOnFollow as unknown as TriggerRun).run({
    params: { followedUid: AUTHOR, followerUid: FOLLOWER },
    data: snapshot(edge),
  });
};

const unfollow = async (): Promise<void> => {
  const edge = (await followerEdge().get()).data();

  await followerEdge().delete();
  await db().doc(`users/${FOLLOWER}/following/${AUTHOR}`).delete();
  await (pruneTimelineOnUnfollow as unknown as TriggerRun).run({
    params: { followedUid: AUTHOR, followerUid: FOLLOWER },
    data: snapshot(edge),
  });
};

/** Posts a Bite and lets its photo upload make it listable. */
const post = async (): Promise<DocumentData> => {
  const pending = {
    userId: AUTHOR,
    name: 'Ramen',
    imageStatus: 'pending',
    createdAt: '2026-12-01T12:00:00.000Z',
    createdAtTimestamp: Date.parse('2026-12-01T12:00:00.000Z'),
    position: { latitude: 47.37, longitude: 8.54 },
    geohash: 'u0qj',
    city: 'Zurich',
  };
  const uploaded = { ...pending, imageStatus: 'uploaded' };

  await db().doc(`bites/${BITE}`).set(uploaded);
  await (keepTimelinesOnBiteWrite as unknown as TriggerRun).run({
    params: { biteId: BITE },
    data: { before: snapshot(pending), after: snapshot(uploaded) },
  });

  return uploaded;
};

const timeline = async (): Promise<Record<string, DocumentData>> => {
  const entries = await db()
    .collection(`users/${FOLLOWER}/${TIMELINE_SUBCOLLECTION}`)
    .get();

  return Object.fromEntries(entries.docs.map((doc) => [doc.id, doc.data()]));
};

const runMigration = async (): Promise<void> => {
  for (let call = 0; call < 10; call++) {
    const { complete } = await backfillTimelines({ db: db(), dryRun: false });

    if (complete) {
      return;
    }
  }

  throw new Error('The timeline back-fill did not complete in ten calls.');
};

const clear = async (): Promise<void> => {
  await Promise.all(
    ['users', 'bites', MIGRATION_RUNS_COLLECTION].map((name) =>
      db().recursiveDelete(db().collection(name)),
    ),
  );
};

describe('timelines in the emulator (epic #2384)', () => {
  beforeAll(() => {
    if (!process.env['FIRESTORE_EMULATOR_HOST']) {
      throw new Error('Timeline specs require the Firestore emulator.');
    }

    if (!getApps().length) {
      initializeApp({ projectId: PROJECT_ID });
    }
  });

  beforeEach(async () => {
    await clear();
    await db().doc(`users/${AUTHOR}`).set({ userId: AUTHOR, public: true });
    await db().doc(`users/${FOLLOWER}`).set({ userId: FOLLOWER, public: true });
  });

  afterAll(async () => {
    await clear();
    await Promise.all(getApps().map((app) => deleteApp(app)));
  });

  it('puts a followed member’s new Bite in the timeline, and takes it out on unfollow', async () => {
    await follow();
    expect(await timeline()).toEqual({});

    await post();

    expect(await timeline()).toEqual({
      [BITE]: expect.objectContaining({
        biteId: BITE,
        authorUid: AUTHOR,
        createdAt: '2026-12-01T12:00:00.000Z',
        latitude: 47.37,
        longitude: 8.54,
        city: 'Zurich',
      }),
    });

    await unfollow();

    expect(await timeline()).toEqual({});
  });

  it('leaves the timeline the triggers wrote unchanged when the migration runs over the same follows', async () => {
    await follow();
    await post();
    const written = await timeline();

    expect(Object.keys(written)).toEqual([BITE]);

    await runMigration();

    expect(await timeline()).toEqual(written);
  });
});
