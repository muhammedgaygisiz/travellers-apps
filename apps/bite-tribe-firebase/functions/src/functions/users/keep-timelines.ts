import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import {
  onDocumentCreated,
  onDocumentDeleted,
  onDocumentWritten,
} from 'firebase-functions/firestore';
import {
  backfillTimelineForFollow,
  belongsInTimelines,
  fanOutBiteToTimelines,
  removeAuthorFromTimeline,
  removeBiteFromTimelines,
  timelinePositionChanged,
  updateBitePositionInTimelines,
} from './timeline';

/**
 * Keeps every member's timeline in step with the Bites (GitHub issue #2385).
 *
 * A Bite enters timelines when it becomes listable - usually when its photo
 * upload sets `imageStatus`, an update rather than the create - and leaves them
 * when it is deleted, stops being listable, or loses its author to account
 * deletion. A listable Bite that moves has its entries' position updated.
 * Every write is idempotent, so a retried event rewrites the same entries.
 */
export const keepTimelinesOnBiteWrite = onDocumentWritten(
  'bites/{biteId}',
  async (event) => {
    const db = getFirestore();
    const biteId = event.params.biteId;
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    const wasIn = belongsInTimelines(before);
    const isIn = belongsInTimelines(after);

    if (isIn && !wasIn) {
      const written = await fanOutBiteToTimelines(db, biteId, after);

      logger.info('keepTimelinesOnBiteWrite: fanned out', { biteId, written });
      return;
    }

    if (wasIn && !isIn) {
      const removed = await removeBiteFromTimelines(db, biteId);

      logger.info('keepTimelinesOnBiteWrite: removed', { biteId, removed });
      return;
    }

    if (isIn && wasIn && timelinePositionChanged(before, after)) {
      const updated = await updateBitePositionInTimelines(db, biteId, after);

      logger.info('keepTimelinesOnBiteWrite: moved', { biteId, updated });
    }
  },
);

/**
 * Back-fills a new follower's timeline with the author's recent Bites. Fires
 * on the `followers` edge, which a one-tap follow of a public profile and
 * `acceptFollowRequest` both write.
 */
export const backfillTimelineOnFollow = onDocumentCreated(
  'users/{followedUid}/followers/{followerUid}',
  async (event) => {
    const { followedUid, followerUid } = event.params;
    const written = await backfillTimelineForFollow(
      getFirestore(),
      followedUid,
      followerUid,
      event.data?.data(),
    );

    logger.info('backfillTimelineOnFollow: back-filled', {
      followedUid,
      followerUid,
      written,
    });
  },
);

/**
 * Removes the author's entries from the former follower's timeline when the
 * `followers` edge goes: an unfollow, a block, or an account deletion.
 */
export const pruneTimelineOnUnfollow = onDocumentDeleted(
  'users/{followedUid}/followers/{followerUid}',
  async (event) => {
    const { followedUid, followerUid } = event.params;
    const removed = await removeAuthorFromTimeline(
      getFirestore(),
      followerUid,
      followedUid,
    );

    logger.info('pruneTimelineOnUnfollow: removed', {
      followedUid,
      followerUid,
      removed,
    });
  },
);
