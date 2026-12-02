import { getAuth } from 'firebase-admin/auth';
import {
  DocumentData,
  DocumentReference,
  FieldValue,
  Firestore,
  Query,
  getFirestore,
} from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { logger } from 'firebase-functions';
import { CallableRequest, HttpsError } from 'firebase-functions/https';
import { deleteBiteReportsByReporter } from '../bites/bite-report';
import { removeTaggedUserFromBites } from '../bites/bite-tagged-users';
import { deleteUserReportsForUser } from './user-report';
import { removeReviewsByAuthor } from '../reviews/delete-review';
import { deleteReviewReportsForAccount } from '../reviews/review-report';
import { deleteHiddenReviewsForAccount } from '../reviews/hidden-review';
import { deleteDietaryLabelVotesByUser } from '../dietary/dietary-votes';
import { RESTAURANT_STAFF_COLLECTION } from '../restaurants/restaurant-authority';
import { releaseRestaurantsOwnedBy } from '../restaurants/restaurant-ownership';
import { onAppCheck } from '../shared/callable-options';
import {
  LEADERBOARD_DAILY_DOC,
  LeaderboardUser,
  META_COLLECTION,
  rebuildLeaderboard,
  toLeaderboardEntry,
} from '../shared/utils/leaderboard';
import {
  LEADERBOARD_LAST_WEEK_DOC,
  rebuildWeeklyLeaderboard,
} from '../shared/utils/weekly-leaderboard';
import {
  LEADERBOARD_MOST_LIKED_LAST_WEEK_DOC,
  pruneMostLiked,
  rebuildMostLiked,
} from '../shared/utils/weekly-most-liked';
import {
  DISPLAY_NAMES_COLLECTION,
  USERS_COLLECTION,
  normalizeDisplayName,
} from './display-name-utils';
import { requireMember } from '../shared/roles';
import { EMAIL_OPT_OUTS_COLLECTION } from './email-opt-out';
import { AI_USAGE_COLLECTION } from '../shared/utils/ai-usage';
import { NEW_USER_FOLLOW_UPS_COLLECTION } from './new-user-follow-up-picks';
import {
  NEW_USER_MONTH_FOLLOW_UPS_COLLECTION,
  NEW_USER_WEEK_FOLLOW_UPS_COLLECTION,
} from './new-user-week-follow-up-picks';
import {
  BLOCKED_BY_SUBCOLLECTION,
  BLOCKED_SUBCOLLECTION,
} from '../shared/utils/user-blocks';
import { FOLLOW_REQUESTS_COLLECTION } from './follow-request';
import { deleteTimelinesForAccount } from './timeline';
import {
  BLOG_POSTS_COLLECTION,
  PUBLISHED_BLOG_POSTS_COLLECTION,
} from '../shared/model/blog-post';

const BITES_COLLECTION = 'bites';
const BITE_TRAILS_COLLECTION = 'biteTrails';
const BUCKETLISTS_COLLECTION = 'bucketlists';
const TRIPS_COLLECTION = 'trips';
const LIKES_COLLECTION = 'likes';
const AUTHOR_PRIVATE_COLLECTION = 'authorPrivate';
const RATINGS_COLLECTION = 'ratings';
const SELLS_COLLECTION = 'sells';
const SETTINGS_COLLECTION = 'settings';

const FOLLOWERS_SUBCOLLECTION = 'followers';
const FOLLOWING_SUBCOLLECTION = 'following';
/** Spelled out: importing it would pull the restaurant modules in here. */
const FOLLOWED_RESTAURANTS_SUBCOLLECTION = 'followedRestaurants';
const PUSH_TOKENS_SUBCOLLECTION = 'pushTokens';

export const ACCOUNT_DELETIONS_COLLECTION = 'accountDeletions';

/** Storage prefix holding a user's profile images. */
const userImagePrefix = (uid: string): string =>
  `images/${USERS_COLLECTION}/${uid}/`;

/**
 * How recently the caller must have signed in for the deletion to run. Firebase
 * enforces the same idea client-side for `deleteUser`, but the cascade runs with
 * admin privileges, so the recency has to be proven from the ID token instead.
 */
export const REAUTH_MAX_AGE_SECONDS = 5 * 60;

/** Documents written per batch. Firestore's hard limit is 500. */
const WRITE_BATCH_LIMIT = 400;

export type AccountDeletionStatus = 'running' | 'completed' | 'failed';

export interface DeleteOwnAccountResult {
  status: AccountDeletionStatus;
}

/**
 * Applies `mutate` to every document matched by `query`, committing in batches.
 *
 * The query is re-run after each commit rather than paged with a cursor: every
 * mutation either deletes the document or clears the field the query filters
 * on, so the matching set always shrinks and re-running converges. Returns the
 * number of documents written.
 */
const applyToQuery = async (
  db: Firestore,
  query: Query,
  mutate: (batch: FirebaseFirestore.WriteBatch, ref: DocumentReference) => void,
): Promise<number> => {
  let written = 0;

  for (;;) {
    const snapshot = await query.limit(WRITE_BATCH_LIMIT).get();

    if (snapshot.empty) {
      return written;
    }

    const batch = db.batch();
    snapshot.docs.forEach((doc) => mutate(batch, doc.ref));
    await batch.commit();

    written += snapshot.size;

    if (snapshot.size < WRITE_BATCH_LIMIT) {
      return written;
    }
  }
};

const deleteRefs = async (
  db: Firestore,
  refs: DocumentReference[],
): Promise<void> => {
  for (let index = 0; index < refs.length; index += WRITE_BATCH_LIMIT) {
    const batch = db.batch();
    refs
      .slice(index, index + WRITE_BATCH_LIMIT)
      .forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
};

/**
 * Clears the author from every Bite the user created, keeping the Bite itself.
 *
 * Bites are shared content: other users' bucket lists and BiteTrails reference
 * them by id, and the discovery surfaces are built from them. Dropping the
 * `userId` removes the link to the person without tearing holes in that graph.
 * The Bite then renders the way a private user's Bite does.
 */
export const anonymizeBitesByUser = (
  db: Firestore,
  uid: string,
): Promise<number> =>
  applyToQuery(
    db,
    db.collection(BITES_COLLECTION).where('userId', '==', uid),
    (batch, ref) => batch.update(ref, { userId: FieldValue.delete() }),
  );

/**
 * Deletes every like the user gave. The like-count triggers on the Bite keep
 * `thumbup`/`drooling`/`mindblown` correct as the documents go.
 *
 * Likes live at `/bites/{biteId}/likes/{uid}`, so they can only be found across
 * every Bite with a collection-group query. Firestore indexes single fields at
 * collection scope by default, so `likes.userId` needs the collection-group
 * exemption in `firestore.indexes.json` or this query fails with `FAILED_PRECONDITION`.
 */
export const deleteLikesByUser = (
  db: Firestore,
  uid: string,
): Promise<number> =>
  applyToQuery(
    db,
    db.collectionGroup(LIKES_COLLECTION).where('userId', '==', uid),
    (batch, ref) => batch.delete(ref),
  );

/**
 * Deletes what the account kept privately about its own Bites (GitHub issue
 * #1290): the position read from each photo, stored even where the account
 * chose another source.
 *
 * The Bite itself survives the account with its author cleared, so this cannot
 * ride on the Bite-delete trigger. Left behind, it would keep the photo's
 * location under a uid that no longer resolves. Like {@link deleteLikesByUser},
 * the collection-group filter needs its exemption in `firestore.indexes.json`.
 */
export const deleteBiteAuthorPrivateByUser = (
  db: Firestore,
  uid: string,
): Promise<number> =>
  applyToQuery(
    db,
    db.collectionGroup(AUTHOR_PRIVATE_COLLECTION).where('userId', '==', uid),
    (batch, ref) => batch.delete(ref),
  );

/**
 * Removes every review the user wrote. Reviews store the author's display name
 * alongside the id, so they cannot survive the account - but a review somebody
 * answered becomes a tombstone rather than taking their reply with it, per
 * `deleteReview` (issue #2116). A tombstone holds neither the name nor the id.
 */
export const deleteReviewsByUser = (
  db: Firestore,
  uid: string,
): Promise<number> => removeReviewsByAuthor(db, uid);

export const deleteBucketlistsByUser = (
  db: Firestore,
  uid: string,
): Promise<number> =>
  applyToQuery(
    db,
    db.collection(BUCKETLISTS_COLLECTION).where('userId', '==', uid),
    (batch, ref) => batch.delete(ref),
  );

/** Deletes the user's trips. A trip stores no Bites, so nothing else goes with it (issue #2352). */
export const deleteTripsByUser = (
  db: Firestore,
  uid: string,
): Promise<number> =>
  applyToQuery(
    db,
    db.collection(TRIPS_COLLECTION).where('userId', '==', uid),
    (batch, ref) => batch.delete(ref),
  );

/**
 * Deletes the user's blog posts and their public copies (issue #2400): the
 * drafts, and every published page or tombstone, so the account's `/blog/`
 * pages go offline and their slugs are free again.
 */
export const deleteBlogPostsByUser = async (
  db: Firestore,
  uid: string,
): Promise<number> => {
  await applyToQuery(
    db,
    db.collection(PUBLISHED_BLOG_POSTS_COLLECTION).where('ownerId', '==', uid),
    (batch, ref) => batch.delete(ref),
  );

  return applyToQuery(
    db,
    db.collection(BLOG_POSTS_COLLECTION).where('ownerId', '==', uid),
    (batch, ref) => batch.delete(ref),
  );
};

/**
 * Deletes the user's BiteTrail ratings.
 *
 * A rating lives at `/biteTrails/{id}/ratings/{uid}` and carries no `userId`
 * field, so it cannot be found with a collection-group filter. The BiteTrail
 * collection is small enough to walk instead.
 */
export const deleteBiteTrailRatingsByUser = async (
  db: Firestore,
  uid: string,
): Promise<number> => {
  const biteTrails = await db.collection(BITE_TRAILS_COLLECTION).get();

  const ratingRefs = biteTrails.docs.map((biteTrail) =>
    biteTrail.ref.collection(RATINGS_COLLECTION).doc(uid),
  );

  const existing = await Promise.all(
    ratingRefs.map(async (ref) => ((await ref.get()).exists ? ref : undefined)),
  );

  const refsToDelete = existing.filter(
    (ref): ref is DocumentReference => ref !== undefined,
  );

  await deleteRefs(db, refsToDelete);

  return refsToDelete.length;
};

/**
 * Strips the buyer from the user's BiteTrail purchase records without removing
 * them. The seller's `soldCount` is derived from the number of documents in
 * `/biteTrails/{id}/sells`, so deleting them would silently reduce another
 * user's sales figure.
 *
 * Like {@link deleteLikesByUser}, this reaches into a subcollection, so
 * `sells.userId` needs the collection-group exemption in `firestore.indexes.json`.
 */
export const anonymizeBiteTrailSalesByUser = (
  db: Firestore,
  uid: string,
): Promise<number> =>
  applyToQuery(
    db,
    db.collectionGroup(SELLS_COLLECTION).where('userId', '==', uid),
    (batch, ref) => batch.update(ref, { userId: FieldValue.delete() }),
  );

/**
 * Removes the user from both sides of every follow relationship. The follow
 * write triggers keep `followersCount`/`followingCount` correct on the users
 * who remain.
 */
export const deleteFollowEdgesForUser = async (
  db: Firestore,
  uid: string,
): Promise<number> => {
  const userRef = db.collection(USERS_COLLECTION).doc(uid);

  const [followers, following] = await Promise.all([
    userRef.collection(FOLLOWERS_SUBCOLLECTION).get(),
    userRef.collection(FOLLOWING_SUBCOLLECTION).get(),
  ]);

  const refs: DocumentReference[] = [];

  followers.docs.forEach((follower) => {
    refs.push(follower.ref);
    refs.push(
      db
        .collection(USERS_COLLECTION)
        .doc(follower.id)
        .collection(FOLLOWING_SUBCOLLECTION)
        .doc(uid),
    );
  });

  following.docs.forEach((followed) => {
    refs.push(followed.ref);
    refs.push(
      db
        .collection(USERS_COLLECTION)
        .doc(followed.id)
        .collection(FOLLOWERS_SUBCOLLECTION)
        .doc(uid),
    );
  });

  await deleteRefs(db, refs);

  return refs.length;
};

/**
 * Deletes every restaurant the user follows (GitHub issue #2132). The unfollow
 * trigger lowers each restaurant's `followersCount`, the way the user follow
 * triggers keep the user counts.
 */
export const deleteRestaurantFollowsForUser = async (
  db: Firestore,
  uid: string,
): Promise<number> => {
  const follows = await db
    .collection(USERS_COLLECTION)
    .doc(uid)
    .collection(FOLLOWED_RESTAURANTS_SUBCOLLECTION)
    .get();

  await deleteRefs(
    db,
    follows.docs.map((follow) => follow.ref),
  );

  return follows.size;
};

/**
 * Removes the user from both sides of every block, the ones they placed and the
 * ones placed on them (GitHub issue #1609). Each block is a mirrored edge, so
 * this walks it the way {@link deleteFollowEdgesForUser} walks a follow.
 */
export const deleteBlockEdgesForUser = async (
  db: Firestore,
  uid: string,
): Promise<number> => {
  const userRef = db.collection(USERS_COLLECTION).doc(uid);

  const [blocked, blockedBy] = await Promise.all([
    userRef.collection(BLOCKED_SUBCOLLECTION).get(),
    userRef.collection(BLOCKED_BY_SUBCOLLECTION).get(),
  ]);

  const refs: DocumentReference[] = [];

  blocked.docs.forEach((edge) => {
    refs.push(edge.ref);
    refs.push(
      db
        .collection(USERS_COLLECTION)
        .doc(edge.id)
        .collection(BLOCKED_BY_SUBCOLLECTION)
        .doc(uid),
    );
  });

  blockedBy.docs.forEach((edge) => {
    refs.push(edge.ref);
    refs.push(
      db
        .collection(USERS_COLLECTION)
        .doc(edge.id)
        .collection(BLOCKED_SUBCOLLECTION)
        .doc(uid),
    );
  });

  await deleteRefs(db, refs);

  return refs.length;
};

/**
 * Deletes every follow request the user sent or received (GitHub issue
 * #2163). A request is one top-level document naming both parties, so the two
 * sides are two single-field queries rather than a walk of mirrored edges.
 */
export const deleteFollowRequestsForUser = async (
  db: Firestore,
  uid: string,
): Promise<number> => {
  const requests = db.collection(FOLLOW_REQUESTS_COLLECTION);
  const received = await applyToQuery(
    db,
    requests.where('ownerUid', '==', uid),
    (batch, ref) => batch.delete(ref),
  );
  const sent = await applyToQuery(
    db,
    requests.where('requesterUid', '==', uid),
    (batch, ref) => batch.delete(ref),
  );

  return received + sent;
};

export const deletePushTokensForUser = async (
  db: Firestore,
  uid: string,
): Promise<number> => {
  const tokens = await db
    .collection(USERS_COLLECTION)
    .doc(uid)
    .collection(PUSH_TOKENS_SUBCOLLECTION)
    .get();

  await deleteRefs(
    db,
    tokens.docs.map((token) => token.ref),
  );

  return tokens.size;
};

/**
 * Deletes the public profile and releases the display-name claim so the name
 * becomes available again. The claim is only released when it still points at
 * this user, so a name already re-claimed by someone else is left alone.
 */
/**
 * Takes the account off the restaurant it works at, if it works at one.
 *
 * `/restaurantStaff/{uid}` is half of a staff grant (issue #1537); the other
 * half is the `staff` custom claim, which goes with the Auth account a few
 * steps below. Without this the surviving half is an association naming a uid
 * that no longer exists, and the restaurant's own staff list — which reads the
 * email off Firebase Auth — would show it as a blank row its owner cannot
 * remove, because removal resolves the same deleted account.
 *
 * The document is named by the uid, so this is one read and one delete rather
 * than a query. The read is only there to make the count honest: deleting a
 * document that is not there succeeds silently, and the job record would then
 * claim a removal that never happened.
 */
export const deleteRestaurantStaffForUser = async (
  db: Firestore,
  uid: string,
): Promise<number> => {
  const staffRef = db.collection(RESTAURANT_STAFF_COLLECTION).doc(uid);

  if (!(await staffRef.get()).exists) {
    return 0;
  }

  await staffRef.delete();

  return 1;
};

export const deleteUserProfileAndClaim = async (
  db: Firestore,
  uid: string,
): Promise<void> => {
  const userRef = db.collection(USERS_COLLECTION).doc(uid);
  const userSnapshot = await userRef.get();
  const user: DocumentData | undefined = userSnapshot.data();

  const storedNormalized =
    typeof user?.['normalizedDisplayName'] === 'string'
      ? (user['normalizedDisplayName'] as string)
      : '';
  const storedDisplayName =
    typeof user?.['displayName'] === 'string'
      ? (user['displayName'] as string)
      : '';
  const normalized =
    storedNormalized || normalizeDisplayName(storedDisplayName);

  if (normalized) {
    const claimRef = db.collection(DISPLAY_NAMES_COLLECTION).doc(normalized);
    const claimSnapshot = await claimRef.get();

    if (claimSnapshot.exists && claimSnapshot.data()?.['userId'] === uid) {
      await claimRef.delete();
    }
  }

  await userRef.delete();
};

export const deleteSettingsForUser = (
  db: Firestore,
  uid: string,
): Promise<FirebaseFirestore.WriteResult> =>
  db.collection(SETTINGS_COLLECTION).doc(uid).delete();

/**
 * Deletes what the new-user follow-up mails kept about the account
 * (GitHub issues #1707, #1874 and #1894): the once-only claim of each mail and
 * every unsubscribe token issued to it. A token outliving its account would
 * answer a click with a page about an account that no longer exists.
 */
export const deleteFollowUpRecordsForUser = async (
  db: Firestore,
  uid: string,
): Promise<void> => {
  await applyToQuery(
    db,
    db.collection(EMAIL_OPT_OUTS_COLLECTION).where('uid', '==', uid),
    (batch, ref) => batch.delete(ref),
  );
  await db.collection(NEW_USER_FOLLOW_UPS_COLLECTION).doc(uid).delete();
  await db.collection(NEW_USER_WEEK_FOLLOW_UPS_COLLECTION).doc(uid).delete();
  await db.collection(NEW_USER_MONTH_FOLLOW_UPS_COLLECTION).doc(uid).delete();
  // The day's count of AI descriptions and explanations (#2030, #2106).
  await db.collection(AI_USAGE_COLLECTION).doc(uid).delete();
};

export const deleteProfileImagesForUser = async (
  uid: string,
): Promise<void> => {
  await getStorage()
    .bucket()
    .deleteFiles({ prefix: userImagePrefix(uid) });
};

/**
 * Drops the user's entry from one snapshot in place, leaving the rest of the
 * document as it is.
 */
const pruneSnapshot = async (
  db: Firestore,
  docId: string,
  uid: string,
): Promise<void> => {
  const ref = db.collection(META_COLLECTION).doc(docId);
  const users = (await ref.get()).data()?.['users'];

  if (!Array.isArray(users)) {
    return;
  }

  const remaining = (users as LeaderboardUser[])
    .filter((user) => user?.userId !== uid)
    .map(toLeaderboardEntry);

  if (remaining.length !== users.length) {
    await ref.set({ users: remaining }, { merge: true });
  }
};

/**
 * Removes the user from every persisted leaderboard snapshot.
 *
 * The leaderboard is a cached document, not a live query, and it stores each
 * entry's display name and photo. Nothing rebuilds it except a Bite
 * create or delete — and this flow keeps the Bites — so without this step a
 * deleted user's personal data would sit in `/meta/leaderboard` until some
 * unrelated user happens to post. The daily baseline is pruned in place so the
 * next notification run does not treat the account as a user who dropped rank.
 * Last week's frozen standings are pruned in place too, since they are never
 * rebuilt; the running week is rebuilt, which skips the deleted account
 * (issue #2027).
 */
export const refreshLeaderboardsAfterDeletion = async (
  db: Firestore,
  uid: string,
): Promise<void> => {
  await pruneSnapshot(db, LEADERBOARD_DAILY_DOC, uid);
  await pruneSnapshot(db, LEADERBOARD_LAST_WEEK_DOC, uid);
  await rebuildLeaderboard(db);
  await rebuildWeeklyLeaderboard(db);
  // The Most liked boards name each Bite's creator (issue #2028). Last week's
  // is frozen, so pruned; the running one is rebuilt, which skips Bites whose
  // author no longer exists.
  await pruneMostLiked(db, LEADERBOARD_MOST_LIKED_LAST_WEEK_DOC, uid);
  await rebuildMostLiked(db);
};

/**
 * Runs the full account deletion cascade for `uid`.
 *
 * Data is removed before the Firebase Auth account so a failure always leaves a
 * signed-in user who can retry, never an orphaned data set nobody can reach.
 * Progress is recorded in `/accountDeletions/{uid}`, and an already completed
 * job returns immediately so a retried call is a no-op rather than a second
 * pass.
 */
export const deleteAccountForUser = async (
  uid: string,
  now: Date = new Date(),
): Promise<DeleteOwnAccountResult> => {
  const db = getFirestore();
  const jobRef = db.collection(ACCOUNT_DELETIONS_COLLECTION).doc(uid);
  const job = await jobRef.get();

  if (job.data()?.['status'] === 'completed') {
    logger.info('deleteOwnAccount: account already deleted', { uid });

    return { status: 'completed' };
  }

  const startedAt = now.toISOString();

  await jobRef.set(
    {
      userId: uid,
      status: 'running',
      startedAt,
      startedAtTimestamp: now.getTime(),
    },
    { merge: true },
  );

  try {
    const anonymizedBites = await anonymizeBitesByUser(db, uid);
    const removedBiteTags = await removeTaggedUserFromBites(db, uid);
    const deletedLikes = await deleteLikesByUser(db, uid);
    const deletedBitePhotoPositions = await deleteBiteAuthorPrivateByUser(
      db,
      uid,
    );
    const deletedReviews = await deleteReviewsByUser(db, uid);
    const deletedBucketlists = await deleteBucketlistsByUser(db, uid);
    const deletedTrips = await deleteTripsByUser(db, uid);
    const deletedBlogPosts = await deleteBlogPostsByUser(db, uid);
    const deletedRatings = await deleteBiteTrailRatingsByUser(db, uid);
    const anonymizedSales = await anonymizeBiteTrailSalesByUser(db, uid);
    const deletedFollowEdges = await deleteFollowEdgesForUser(db, uid);
    const deletedBlockEdges = await deleteBlockEdgesForUser(db, uid);
    // The account's own timeline and its Bites in everyone else's (#2385).
    const deletedTimelineEntries = await deleteTimelinesForAccount(db, uid);
    const deletedRestaurantFollows = await deleteRestaurantFollowsForUser(
      db,
      uid,
    );
    const deletedFollowRequests = await deleteFollowRequestsForUser(db, uid);
    const deletedPushTokens = await deletePushTokensForUser(db, uid);
    const deletedRestaurantStaff = await deleteRestaurantStaffForUser(db, uid);
    const releasedRestaurants = await releaseRestaurantsOwnedBy(db, uid);
    const deletedBiteReports = await deleteBiteReportsByReporter(db, uid);
    const deletedUserReports = await deleteUserReportsForUser(db, uid);
    const deletedReviewReports = await deleteReviewReportsForAccount(db, uid);
    const deletedHiddenReviews = await deleteHiddenReviewsForAccount(db, uid);
    // Votes on dietary labels, with the counts corrected (issue #2197).
    const deletedDietaryVotes = await deleteDietaryLabelVotesByUser(db, uid);

    await deleteSettingsForUser(db, uid);
    await deleteFollowUpRecordsForUser(db, uid);
    await deleteProfileImagesForUser(uid);
    await deleteUserProfileAndClaim(db, uid);
    await refreshLeaderboardsAfterDeletion(db, uid);

    await getAuth().deleteUser(uid);

    const completedAt = new Date();

    await jobRef.set(
      {
        status: 'completed',
        completedAt: completedAt.toISOString(),
        completedAtTimestamp: completedAt.getTime(),
        anonymizedBites,
        removedBiteTags,
        deletedLikes,
        deletedBitePhotoPositions,
        deletedReviews,
        deletedBucketlists,
        deletedTrips,
        deletedBlogPosts,
        deletedRatings,
        anonymizedSales,
        deletedFollowEdges,
        deletedBlockEdges,
        deletedTimelineEntries,
        deletedRestaurantFollows,
        deletedFollowRequests,
        deletedPushTokens,
        deletedRestaurantStaff,
        releasedRestaurants,
        deletedBiteReports,
        deletedUserReports,
        deletedReviewReports,
        deletedHiddenReviews,
        deletedDietaryVotes,
      },
      { merge: true },
    );

    logger.info('deleteOwnAccount: account deleted', {
      uid,
      anonymizedBites,
      removedBiteTags,
      deletedLikes,
      deletedBitePhotoPositions,
      deletedReviews,
      deletedBucketlists,
      deletedRatings,
      anonymizedSales,
      deletedFollowEdges,
      deletedBlockEdges,
      deletedTimelineEntries,
      deletedRestaurantFollows,
      deletedFollowRequests,
      deletedPushTokens,
      deletedRestaurantStaff,
      releasedRestaurants,
      deletedBiteReports,
      deletedUserReports,
      deletedReviewReports,
      deletedHiddenReviews,
      deletedDietaryVotes,
    });

    return { status: 'completed' };
  } catch (error) {
    logger.error('deleteOwnAccount: account deletion failed', { uid, error });

    await jobRef.set(
      {
        status: 'failed',
        failedAt: new Date().toISOString(),
        error: error instanceof Error ? error.message : String(error),
      },
      { merge: true },
    );

    throw new HttpsError('internal', 'account_deletion_failed');
  }
};

/**
 * Rejects callers whose sign-in is older than {@link REAUTH_MAX_AGE_SECONDS}.
 * The app turns `reauth_required` into a fresh provider login and retries.
 */
export const assertRecentSignIn = (
  authTime: unknown,
  now: Date = new Date(),
): void => {
  if (typeof authTime !== 'number') {
    throw new HttpsError('failed-precondition', 'reauth_required');
  }

  const ageInSeconds = Math.floor(now.getTime() / 1000) - authTime;

  if (ageInSeconds > REAUTH_MAX_AGE_SECONDS) {
    throw new HttpsError('failed-precondition', 'reauth_required');
  }
};

export const deleteOwnAccountHandler = async (
  request: CallableRequest<unknown>,
): Promise<DeleteOwnAccountResult> => {
  requireMember(request, 'You must be signed in to delete your account.');

  assertRecentSignIn(request.auth.token.auth_time);

  return deleteAccountForUser(request.auth.uid);
};

/**
 * Deletes the calling user's own account and the data owned by it.
 *
 * The contract is deliberate per data category: Bites survive with the author
 * cleared, BiteTrail purchase records survive with the buyer cleared, and
 * everything else that identifies the user is removed. See
 * `ssot/use-cases/uc-use-account-and-legal-flows.md`.
 */
export const deleteOwnAccount = onAppCheck(
  { timeoutSeconds: 540, memory: '512MiB' },
  deleteOwnAccountHandler,
);
