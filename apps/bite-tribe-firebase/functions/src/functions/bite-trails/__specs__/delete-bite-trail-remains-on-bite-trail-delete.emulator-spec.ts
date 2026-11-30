import { deleteApp, getApps, initializeApp } from 'firebase-admin/app';
import {
  DocumentData,
  DocumentReference,
  getFirestore,
} from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import {
  BITE_TRAILS_COLLECTION,
  BUCKETLISTS_COLLECTION,
  handleDeleteBiteTrailRemains,
} from '../delete-bite-trail-remains-on-bite-trail-delete';

/**
 * What a deleted BiteTrail leaves behind, against the Firestore and Storage
 * emulators (GitHub issue #2373).
 *
 * The emulators rather than fakes, because the claim is about real leftovers:
 * a subcollection a deleted document does not take with it, objects under a
 * prefix, and bucket lists found by a query. The rules half - that only the
 * owner or an Operator may delete the trail - is in
 * `src/firestore-rules/__specs__/firestore-rules.emulator-spec.ts`.
 */
const PROJECT_ID = 'bite-tribe-emulator-tests';
const BUCKET = `${PROJECT_ID}.appspot.com`;

const TRAIL = 'deleted-trail';
const OTHER_TRAIL = 'kept-trail';

const urlOf = (path: string): string =>
  `https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o/${encodeURIComponent(path)}?alt=media&token=t`;

const storeObject = async (path: string): Promise<string> => {
  await getStorage()
    .bucket()
    .file(path)
    .save(Buffer.from(path), { contentType: 'image/jpeg' });

  return path;
};

const objectExists = async (path: string): Promise<boolean> =>
  (await getStorage().bucket().file(path).exists())[0];

const trailRef = (id: string): DocumentReference =>
  getFirestore().collection(BITE_TRAILS_COLLECTION).doc(id);

const bucketlist = async (id: string): Promise<DocumentData | undefined> =>
  (
    await getFirestore().collection(BUCKETLISTS_COLLECTION).doc(id).get()
  ).data();

/** A published trail with a photo, a sale, a rating and a saved bucket list. */
const seedTrail = async (id: string): Promise<DocumentData> => {
  const photo = await storeObject(`images/biteTrails/${id}/photo.jpg`);
  const data = {
    ownerId: 'creator-1',
    name: `Trail ${id}`,
    biteIds: ['bite-1', 'bite-2'],
    imagePath: urlOf(photo),
    imageStatus: 'uploaded',
  };

  await trailRef(id).set(data);
  await trailRef(id).collection('sells').doc('sale-1').set({ userId: 'saver' });
  await trailRef(id).collection('ratings').doc('saver').set({ rating: 4 });
  await getFirestore()
    .collection(BUCKETLISTS_COLLECTION)
    .doc(`saved-${id}`)
    .set({
      userId: 'saver',
      name: `Saved ${id}`,
      biteIds: ['bite-1', 'bite-2'],
      biteTrailId: id,
    });

  return data;
};

/** Deletes the trail and runs what the trigger runs. */
const deleteTrail = async (id: string): Promise<void> => {
  const data = (await trailRef(id).get()).data();

  await trailRef(id).delete();
  await handleDeleteBiteTrailRemains(id, data);
};

const clear = async (): Promise<void> => {
  const db = getFirestore();

  await Promise.all(
    [BITE_TRAILS_COLLECTION, BUCKETLISTS_COLLECTION].map((name) =>
      db.recursiveDelete(db.collection(name)),
    ),
  );
  await getStorage().bucket().deleteFiles({ prefix: 'images/' });
};

describe('deleteBiteTrailRemainsOnBiteTrailDelete in the emulators', () => {
  beforeAll(() => {
    if (
      !process.env['FIRESTORE_EMULATOR_HOST'] ||
      !process.env['FIREBASE_STORAGE_EMULATOR_HOST']
    ) {
      throw new Error(
        'BiteTrail delete specs require the Firestore and Storage emulators.',
      );
    }

    if (!getApps().length) {
      initializeApp({ projectId: PROJECT_ID, storageBucket: BUCKET });
    }
  });

  beforeEach(clear);

  afterAll(async () => {
    await clear();
    await Promise.all(getApps().map((app) => deleteApp(app)));
  });

  it('deletes the sells and ratings of a deleted trail', async () => {
    await seedTrail(TRAIL);

    await deleteTrail(TRAIL);

    expect((await trailRef(TRAIL).collection('sells').get()).empty).toBe(true);
    expect((await trailRef(TRAIL).collection('ratings').get()).empty).toBe(
      true,
    );
  });

  it('deletes the published photo and every earlier upload', async () => {
    await seedTrail(TRAIL);
    const earlier = await storeObject(`images/biteTrails/${TRAIL}/old.jpg`);

    await deleteTrail(TRAIL);

    expect(await objectExists(`images/biteTrails/${TRAIL}/photo.jpg`)).toBe(
      false,
    );
    expect(await objectExists(earlier)).toBe(false);
  });

  it('keeps a saved bucket list with its Bites and clears its link', async () => {
    await seedTrail(TRAIL);

    await deleteTrail(TRAIL);

    const saved = await bucketlist(`saved-${TRAIL}`);
    expect(saved).toEqual(
      expect.objectContaining({
        biteIds: ['bite-1', 'bite-2'],
        userId: 'saver',
      }),
    );
    expect(saved).not.toHaveProperty('biteTrailId');
  });

  it('leaves every other trail, its photo and its bucket lists alone', async () => {
    await seedTrail(TRAIL);
    await seedTrail(OTHER_TRAIL);

    await deleteTrail(TRAIL);

    expect((await trailRef(OTHER_TRAIL).get()).exists).toBe(true);
    expect((await trailRef(OTHER_TRAIL).collection('sells').get()).size).toBe(
      1,
    );
    expect(
      await objectExists(`images/biteTrails/${OTHER_TRAIL}/photo.jpg`),
    ).toBe(true);
    expect(await bucketlist(`saved-${OTHER_TRAIL}`)).toHaveProperty(
      'biteTrailId',
      OTHER_TRAIL,
    );
  });

  it('reports what it removed', async () => {
    await seedTrail(TRAIL);

    const data = (await trailRef(TRAIL).get()).data();
    await trailRef(TRAIL).delete();

    await expect(handleDeleteBiteTrailRemains(TRAIL, data)).resolves.toEqual({
      photos: [`images/biteTrails/${TRAIL}/photo.jpg`],
      unlinkedBucketlists: 1,
    });
  });

  it('removes nothing more when it runs a second time', async () => {
    await seedTrail(TRAIL);
    await deleteTrail(TRAIL);

    await expect(
      handleDeleteBiteTrailRemains(TRAIL, undefined),
    ).resolves.toEqual({ photos: [], unlinkedBucketlists: 0 });
  });
});
