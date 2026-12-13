import {
  DocumentData,
  FieldValue,
  Firestore,
  Query,
} from 'firebase-admin/firestore';
import { isListableBite } from '../shared/utils/bite-listability';
import { USERS_COLLECTION } from '../shared/utils/user-blocks';
import {
  loadBiteReceiverUids,
  receivesBitesThroughEdge,
} from './bite-receivers';

/**
 * A member's timeline (GitHub issue #2385, epic #2384): one document per Bite
 * of every account the member follows and receives Bites from.
 *
 * ```text
 * /users/{uid}/timeline/{biteId}
 * ```
 *
 * A read model kept by triggers, because "the Bites of everyone I follow,
 * nearest first" cannot be one Firestore query once a member follows more
 * than the 30 values `in` takes. Who receives an entry is the rule the
 * new-Bite push reads, `bite-receivers.ts`. The member reads it and nobody
 * writes it but the backend: `firestore.rules` holds both.
 *
 * Repeated in `libs/bite-tribe-common/model/src/lib/timeline.ts`, because the
 * Functions project cannot reach a library; `timeline-parity.spec.ts` keeps
 * the two in step.
 */
export const TIMELINE_SUBCOLLECTION = 'timeline';

/** How many of an author's Bites a new follow back-fills. */
export const TIMELINE_BACKFILL_LIMIT = 20;

/** Firestore's hard limit on writes per batch. */
const WRITE_BATCH_LIMIT = 500;

const BITES_COLLECTION = 'bites';

export interface TimelineEntry {
  biteId: string;
  authorUid: string;
  /** ISO 8601, the Bite's own `createdAt`. */
  createdAt?: string;
  /** Milliseconds, the Bite's own `createdAtTimestamp`. */
  createdAtTimestamp?: number;
  latitude?: number;
  longitude?: number;
  geohash?: string;
  city?: string;
  /**
   * ISO 8601, when the member opened this Bite's detail page (GitHub issue
   * #2470). The one field a client writes, on its own entries; the triggers
   * merge, so a rewrite keeps it.
   */
  viewedAt?: string;
}

/** The position fields an entry copies from its Bite. */
const POSITION_FIELDS = ['latitude', 'longitude', 'geohash', 'city'] as const;

type PositionField = (typeof POSITION_FIELDS)[number];

/** The path of one member's entry for one Bite. */
export const timelineEntryPath = (uid: string, biteId: string): string =>
  `${USERS_COLLECTION}/${uid}/${TIMELINE_SUBCOLLECTION}/${biteId}`;

const numberOrUndefined = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

const stringOrUndefined = (value: unknown): string | undefined =>
  typeof value === 'string' && value ? value : undefined;

/** Where the Bite was eaten, as an entry stores it. Absent fields are left out. */
export const timelinePositionOf = (
  bite: DocumentData,
): Partial<Pick<TimelineEntry, PositionField>> => {
  const position = bite['position'] as DocumentData | undefined;
  const fields = {
    latitude: numberOrUndefined(position?.['latitude']),
    longitude: numberOrUndefined(position?.['longitude']),
    geohash: stringOrUndefined(bite['geohash']),
    city: stringOrUndefined(bite['city']),
  };

  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  );
};

/**
 * The entry a Bite gives every member who receives it. Fields the Bite does
 * not have are left out rather than written as `undefined`, which the Admin
 * SDK refuses.
 */
export const toTimelineEntry = (
  biteId: string,
  bite: DocumentData,
): TimelineEntry => {
  const createdAt = stringOrUndefined(bite['createdAt']);
  const createdAtTimestamp = numberOrUndefined(bite['createdAtTimestamp']);

  return {
    biteId,
    authorUid: bite['userId'] as string,
    ...(createdAt ? { createdAt } : {}),
    ...(createdAtTimestamp !== undefined ? { createdAtTimestamp } : {}),
    ...timelinePositionOf(bite),
  };
};

/** The fields an entry copies from its Bite and may lose when the Bite does. */
const OPTIONAL_COPIED_FIELDS = [
  'createdAt',
  'createdAtTimestamp',
  ...POSITION_FIELDS,
] as const;

/**
 * An entry as the triggers write it, for a `set` with `merge` (GitHub issue
 * #2470): every copied field the Bite no longer has is deleted, so the entry
 * matches the Bite as a plain `set` would, while `viewedAt`, which the member
 * writes, is kept.
 */
export const toTimelineWrite = (
  biteId: string,
  bite: DocumentData,
): DocumentData => {
  const entry: DocumentData = toTimelineEntry(biteId, bite);

  return {
    ...Object.fromEntries(
      OPTIONAL_COPIED_FIELDS.map((field) => [field, FieldValue.delete()]),
    ),
    ...entry,
  };
};

/** A Bite that belongs in timelines: listable, and still with an author. */
export const belongsInTimelines = (
  bite: DocumentData | undefined,
): bite is DocumentData =>
  !!bite &&
  isListableBite(bite) &&
  stringOrUndefined(bite['userId']) !== undefined;

/** Whether a Bite's move changes what its entries store. */
export const timelinePositionChanged = (
  before: DocumentData,
  after: DocumentData,
): boolean => {
  const old = timelinePositionOf(before);
  const next = timelinePositionOf(after);

  return POSITION_FIELDS.some((field) => old[field] !== next[field]);
};

const writeInBatches = async <T>(
  db: Firestore,
  items: T[],
  write: (batch: FirebaseFirestore.WriteBatch, item: T) => void,
): Promise<void> => {
  for (let index = 0; index < items.length; index += WRITE_BATCH_LIMIT) {
    const batch = db.batch();

    items
      .slice(index, index + WRITE_BATCH_LIMIT)
      .forEach((item) => write(batch, item));
    await batch.commit();
  }
};

/**
 * Deletes every document `query` matches, re-running it after each commit:
 * every delete shrinks the matching set, so re-running converges where a
 * cursor would skip.
 */
const deleteAllMatching = async (
  db: Firestore,
  query: Query,
): Promise<number> => {
  let deleted = 0;

  for (;;) {
    const snapshot = await query.limit(WRITE_BATCH_LIMIT).get();

    if (snapshot.empty) {
      return deleted;
    }

    const batch = db.batch();

    snapshot.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    deleted += snapshot.size;

    if (snapshot.size < WRITE_BATCH_LIMIT) {
      return deleted;
    }
  }
};

/** Every entry for one Bite, across every member's timeline. */
const entriesOfBite = (db: Firestore, biteId: string): Query =>
  db.collectionGroup(TIMELINE_SUBCOLLECTION).where('biteId', '==', biteId);

/**
 * Writes the Bite into the timeline of every follower who receives its
 * author's Bites. Returns the number of entries written. An author whose
 * profile is gone has nobody to write to.
 */
export const fanOutBiteToTimelines = async (
  db: Firestore,
  biteId: string,
  bite: DocumentData,
): Promise<number> => {
  const authorUid = bite['userId'] as string;
  const author = (
    await db.collection(USERS_COLLECTION).doc(authorUid).get()
  ).data();

  if (!author) {
    return 0;
  }

  const receivers = await loadBiteReceiverUids(db, authorUid, author);
  const entry = toTimelineWrite(biteId, bite);

  await writeInBatches(
    db,
    receivers.map((uid) => db.doc(timelineEntryPath(uid, biteId))),
    (batch, ref) => batch.set(ref, entry, { merge: true }),
  );

  return receivers.length;
};

/** Removes the Bite from every timeline it is in. Returns the entries removed. */
export const removeBiteFromTimelines = (
  db: Firestore,
  biteId: string,
): Promise<number> => deleteAllMatching(db, entriesOfBite(db, biteId));

/**
 * Copies the Bite's position onto every entry it has. A field the Bite no
 * longer has is deleted from the entry. Returns the entries updated.
 */
export const updateBitePositionInTimelines = async (
  db: Firestore,
  biteId: string,
  bite: DocumentData,
): Promise<number> => {
  const position = timelinePositionOf(bite);
  const update = Object.fromEntries(
    POSITION_FIELDS.map((field) => [
      field,
      position[field] ?? FieldValue.delete(),
    ]),
  );
  const entries = await entriesOfBite(db, biteId).get();

  await writeInBatches(
    db,
    entries.docs.map((doc) => doc.ref),
    (batch, ref) => batch.update(ref, update),
  );

  return entries.size;
};

/**
 * The author's most recent listable Bites, newest first, at most
 * {@link TIMELINE_BACKFILL_LIMIT}: what a follow back-fills.
 *
 * The author's Bites are read whole and sorted here rather than queried with
 * `orderBy` and `limit`: listability is not a query constraint (see
 * `bite-listability.ts`), so the newest twenty Bites may hold fewer than twenty
 * listable ones, and one author's Bites are few enough to read.
 */
export const loadRecentTimelineBites = async (
  db: Firestore,
  authorUid: string,
): Promise<TimelineBite[]> => {
  const bites = await db
    .collection(BITES_COLLECTION)
    .where('userId', '==', authorUid)
    .get();

  return bites.docs
    .map((doc) => ({ id: doc.id, data: doc.data() }))
    .filter((bite) => belongsInTimelines(bite.data))
    .sort(
      (a, b) =>
        (numberOrUndefined(b.data['createdAtTimestamp']) ?? 0) -
        (numberOrUndefined(a.data['createdAtTimestamp']) ?? 0),
    )
    .slice(0, TIMELINE_BACKFILL_LIMIT);
};

/** A Bite as the back-fill writes it: its id and its document. */
export interface TimelineBite {
  id: string;
  data: DocumentData;
}

/**
 * Writes every one of `bites` into the timeline of every one of
 * `followerUids`, by Bite id, so writing the same Bites again rewrites the
 * same documents. Returns the entries written.
 */
export const writeTimelineEntries = async (
  db: Firestore,
  followerUids: string[],
  bites: TimelineBite[],
): Promise<number> => {
  const writes = followerUids.flatMap((followerUid) =>
    bites.map((bite) => ({ followerUid, bite })),
  );

  await writeInBatches(db, writes, (batch, { followerUid, bite }) =>
    batch.set(
      db.doc(timelineEntryPath(followerUid, bite.id)),
      toTimelineWrite(bite.id, bite.data),
      { merge: true },
    ),
  );

  return writes.length;
};

/**
 * Back-fills a new follower's timeline with the author's most recent listable
 * Bites, at most {@link TIMELINE_BACKFILL_LIMIT}, under the receiving rule.
 * Returns the entries written. `backfillTimelines` (issue #2386) writes the
 * follows made before the timeline existed through the same two steps.
 */
export const backfillTimelineForFollow = async (
  db: Firestore,
  authorUid: string,
  followerUid: string,
  edge: DocumentData | undefined,
): Promise<number> => {
  const author = (
    await db.collection(USERS_COLLECTION).doc(authorUid).get()
  ).data();

  if (
    !author ||
    !(await receivesBitesThroughEdge(db, authorUid, followerUid, author, edge))
  ) {
    return 0;
  }

  return writeTimelineEntries(
    db,
    [followerUid],
    await loadRecentTimelineBites(db, authorUid),
  );
};

/**
 * Removes every entry of `authorUid` from `memberUid`'s timeline: an unfollow,
 * or a block in either direction. Returns the entries removed.
 */
export const removeAuthorFromTimeline = (
  db: Firestore,
  memberUid: string,
  authorUid: string,
): Promise<number> =>
  deleteAllMatching(
    db,
    db
      .collection(USERS_COLLECTION)
      .doc(memberUid)
      .collection(TIMELINE_SUBCOLLECTION)
      .where('authorUid', '==', authorUid),
  );

/**
 * Deletes the account's own timeline and its entries in every other member's
 * (account deletion). Returns the entries removed.
 */
export const deleteTimelinesForAccount = async (
  db: Firestore,
  uid: string,
): Promise<number> => {
  const own = await deleteAllMatching(
    db,
    db.collection(USERS_COLLECTION).doc(uid).collection(TIMELINE_SUBCOLLECTION),
  );
  const authored = await deleteAllMatching(
    db,
    db.collectionGroup(TIMELINE_SUBCOLLECTION).where('authorUid', '==', uid),
  );

  return own + authored;
};
