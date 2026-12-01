import { DocumentData, Firestore } from 'firebase-admin/firestore';
import {
  blocksEitherWay,
  loadBlockedEitherWayUids,
  USERS_COLLECTION,
} from '../shared/utils/user-blocks';

const FOLLOWERS_SUBCOLLECTION = 'followers';

/**
 * Who receives an author's Bites: the new-Bite push (issue #2167) and the
 * timeline (issue #2385) both read this one rule, so the two cannot disagree.
 *
 * Every follower of a public author. A private author's followers only when
 * the edge carries `acceptedAt`, which `acceptFollowRequest` writes, the
 * switch to private writes on every follower (issue #2168), and a client never
 * does: an edge without it was never approved by the owner. Either way an
 * account that blocks the author, or that the author blocks, is left out.
 */
export const receivesBitesOf = (
  edge: DocumentData | undefined,
  isAuthorPublic: boolean,
): boolean => isAuthorPublic || edge?.['acceptedAt'] !== undefined;

/** Whether a profile is public. A profile without the flag is private. */
export const isPublicAuthor = (author: DocumentData | undefined): boolean =>
  author?.['public'] === true;

/**
 * Of `followers`, the edges of `authorUid`'s `followers` subcollection, the
 * uids that receive the author's Bites, in the order given. Reads the block
 * edges only when there is a follower to filter.
 */
export const filterBiteReceiverUids = async (
  db: Firestore,
  authorUid: string,
  author: DocumentData,
  followers: { id: string; data: () => DocumentData }[],
): Promise<string[]> => {
  if (followers.length === 0) {
    return [];
  }

  const isPublic = isPublicAuthor(author);
  const blockedUids = await loadBlockedEitherWayUids(db, authorUid);

  return followers
    .filter((follower) => receivesBitesOf(follower.data(), isPublic))
    .map((follower) => follower.id)
    .filter((uid) => !blockedUids.has(uid));
};

/** The edges of `authorUid`'s `followers` subcollection. */
export const loadFollowerEdges = async (
  db: Firestore,
  authorUid: string,
): Promise<{ id: string; data: () => DocumentData }[]> =>
  (
    await db
      .collection(USERS_COLLECTION)
      .doc(authorUid)
      .collection(FOLLOWERS_SUBCOLLECTION)
      .get()
  ).docs;

/**
 * The followers of `authorUid` who receive the author's Bites, in the order
 * the `followers` subcollection reads.
 */
export const loadBiteReceiverUids = async (
  db: Firestore,
  authorUid: string,
  author: DocumentData,
): Promise<string[]> =>
  filterBiteReceiverUids(
    db,
    authorUid,
    author,
    await loadFollowerEdges(db, authorUid),
  );

/**
 * Whether `followerUid`, following `authorUid` through `edge`, receives the
 * author's Bites. The single-follower form of {@link loadBiteReceiverUids}.
 */
export const receivesBitesThroughEdge = async (
  db: Firestore,
  authorUid: string,
  followerUid: string,
  author: DocumentData,
  edge: DocumentData | undefined,
): Promise<boolean> =>
  receivesBitesOf(edge, isPublicAuthor(author)) &&
  !(await blocksEitherWay(db, authorUid, followerUid));
