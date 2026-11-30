import {
  DocumentData,
  FieldValue,
  getFirestore,
} from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { logger } from 'firebase-functions';
import { onDocumentDeleted } from 'firebase-functions/firestore';
import { storagePathFromDownloadUrl } from '../bites/delete-bite-as-operator';

export const BITE_TRAILS_COLLECTION = 'biteTrails';
export const BUCKETLISTS_COLLECTION = 'bucketlists';

/** Firestore caps a batch at 500 writes. */
const BATCH_LIMIT = 500;

export const biteTrailImagePrefix = (biteTrailId: string): string =>
  `images/biteTrails/${biteTrailId}/`;

export interface BiteTrailRemovals {
  /** Storage objects deleted. */
  photos: string[];
  /** Bucket lists whose `biteTrailId` was cleared. */
  unlinkedBucketlists: number;
}

/**
 * Deletes everything a deleted BiteTrail leaves behind (GitHub issue #2373).
 *
 * A creator deletes a trail for good from the Bite Creator app, and an
 * Operator may delete one too. Both delete only the document, because the rest
 * is out of a client's reach: `firestore.rules` lets an Operator alone delete
 * a `sells` record and an account only its own rating. Left behind, each of
 * these is data that nothing reads again:
 *
 * - the `sells` and `ratings` subcollections, which a deleted document does
 *   not take with it;
 * - the photo, and every earlier upload, under `images/biteTrails/{id}/`;
 * - the `biteTrailId` of every bucket list saved from the trail. The bucket
 *   list itself stays - it holds its own copy of `biteIds` and is the saver's,
 *   not the creator's - but its link to a trail that is gone is cleared. That
 *   also takes the consumer app's Rate button away from it, which would
 *   otherwise write a rating under the deleted trail that nobody reads.
 *
 * The photo is found two ways, unioned, as `deleteImagesForBite` does: the
 * prefix listing catches every upload the trail ever had, and `imagePath` names
 * the one object certainly published.
 *
 * A trigger rather than a callable, because a trail is deleted from the
 * creator app and from the Firebase console alike, and only a trigger sees
 * both. Running it twice is harmless: each step finds nothing left to remove.
 */
export const handleDeleteBiteTrailRemains = async (
  biteTrailId: string,
  biteTrail: DocumentData | undefined,
): Promise<BiteTrailRemovals> => {
  const db = getFirestore();
  const trail = db.collection(BITE_TRAILS_COLLECTION).doc(biteTrailId);

  await db.recursiveDelete(trail.collection('sells'));
  await db.recursiveDelete(trail.collection('ratings'));

  const photos = await deleteBiteTrailPhotos(biteTrailId, biteTrail);
  const unlinkedBucketlists = await unlinkBucketlists(biteTrailId);

  logger.info(
    `deleteBiteTrailRemainsOnBiteTrailDelete: removed what BiteTrail ${biteTrailId} left behind`,
    { biteTrailId, photos, unlinkedBucketlists },
  );

  return { photos, unlinkedBucketlists };
};

const deleteBiteTrailPhotos = async (
  biteTrailId: string,
  biteTrail: DocumentData | undefined,
): Promise<string[]> => {
  const bucket = getStorage().bucket();
  const [files] = await bucket.getFiles({
    prefix: biteTrailImagePrefix(biteTrailId),
  });
  const paths = new Set(files.map((file) => file.name));
  const namedPath = storagePathFromDownloadUrl(biteTrail?.['imagePath']);

  if (namedPath) {
    paths.add(namedPath);
  }

  await Promise.all(
    [...paths].map((path) =>
      bucket.file(path).delete({ ignoreNotFound: true }),
    ),
  );

  return [...paths];
};

const unlinkBucketlists = async (biteTrailId: string): Promise<number> => {
  const db = getFirestore();
  const saved = await db
    .collection(BUCKETLISTS_COLLECTION)
    .where('biteTrailId', '==', biteTrailId)
    .get();

  for (let start = 0; start < saved.docs.length; start += BATCH_LIMIT) {
    const batch = db.batch();

    saved.docs
      .slice(start, start + BATCH_LIMIT)
      .forEach((bucketlist) =>
        batch.update(bucketlist.ref, { biteTrailId: FieldValue.delete() }),
      );

    await batch.commit();
  }

  return saved.size;
};

export const deleteBiteTrailRemainsOnBiteTrailDelete = onDocumentDeleted(
  `${BITE_TRAILS_COLLECTION}/{biteTrailId}`,
  async (event) => {
    await handleDeleteBiteTrailRemains(
      event.params.biteTrailId,
      event.data?.data(),
    );
  },
);
