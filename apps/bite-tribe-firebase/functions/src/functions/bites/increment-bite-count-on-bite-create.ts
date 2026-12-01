import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import {
  onDocumentCreated,
  onDocumentDeleted,
} from 'firebase-functions/firestore';
import { Bite } from '../shared/model/bite';
import { removeBiteCountryIfUnused } from '../shared/utils/bite-countries';
import { rebuildLeaderboard } from '../shared/utils/leaderboard';
import {
  rebuildWeeklyLeaderboard,
  weekOf,
} from '../shared/utils/weekly-leaderboard';
import {
  LEADERBOARD_MOST_LIKED_DOC,
  rebuildMostLiked,
} from '../shared/utils/weekly-most-liked';
import { removeCountryCodeFromUser } from '../shared/utils/user-country-codes';
import { applyBiteToPostingStreak } from '../shared/utils/user-posting-streak';
import { recordFirstBite } from '../users/first-bite-activation';

const db = getFirestore();

/**
 * Rebuilds the running week's board when the Bite belongs to it (issue
 * #2027). A Bite from an earlier week cannot move this week's ranking, and
 * the frozen last week is never rebuilt. A failure here must not fail the
 * trigger: the all-time count and board are already written, and the weekly
 * board is rebuilt again on the next read of a stale week.
 */
const rebuildWeeklyIfCurrent = async (
  biteId: string,
  createdAtTimestamp: unknown,
): Promise<void> => {
  const week = weekOf(Date.now());

  if (
    typeof createdAtTimestamp !== 'number' ||
    createdAtTimestamp < week.start ||
    createdAtTimestamp >= week.end
  ) {
    return;
  }

  try {
    await rebuildWeeklyLeaderboard(db);
  } catch (error) {
    logger.warn('failed to rebuild the weekly leaderboard', {
      biteId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};

/**
 * A deleted Bite leaves the running Most liked board at once rather than at
 * the next like (issue #2028). Only rebuilt when the board lists it.
 */
const dropFromMostLiked = async (biteId: string): Promise<void> => {
  try {
    const board = (
      await db.collection('meta').doc(LEADERBOARD_MOST_LIKED_DOC).get()
    ).data();
    const listed =
      Array.isArray(board?.['bites']) &&
      (board['bites'] as { biteId?: string }[]).some(
        (bite) => bite?.biteId === biteId,
      );

    if (listed) {
      await rebuildMostLiked(db);
    }
  } catch (error) {
    logger.warn('failed to drop a deleted Bite from the most-liked board', {
      biteId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};

/**
 * Applies the new Bite to the author's weekly posting streak (issue #2146).
 * The Bite's own creation time decides its week; one without it falls back to
 * the event's. A failure here must not fail the trigger: the count and the
 * boards matter more, and the weekly resync recomputes the streak anyway.
 */
const updatePostingStreak = async (
  biteId: string,
  authorUid: string,
  createdAtTimestamp: unknown,
  eventTime: string,
): Promise<void> => {
  const now = Date.now();
  const eventAt = Date.parse(eventTime);
  const createdAt =
    typeof createdAtTimestamp === 'number'
      ? createdAtTimestamp
      : Number.isFinite(eventAt)
        ? eventAt
        : now;

  try {
    await applyBiteToPostingStreak(db, authorUid, createdAt, now);
  } catch (error) {
    logger.warn('failed to update the posting streak', {
      biteId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};

/**
 * Records the author's activation when this is their first Bite (issue
 * #2382). A failure here must not fail the trigger: the count is already
 * written, and the activation is only analytics state.
 */
const recordActivation = async (
  biteId: string,
  authorUid: string,
  bite: Bite,
): Promise<void> => {
  try {
    const outcome = await recordFirstBite(authorUid, biteId, bite);

    if (outcome !== 'already-recorded') {
      logger.info('recorded the first Bite of an account', { biteId, outcome });
    }
  } catch (error) {
    logger.warn('failed to record the first Bite of an account', {
      biteId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};

export const incrementBiteCountOnBiteCreate = onDocumentCreated(
  'bites/{biteId}',
  async (event) => {
    const snap = event.data;
    const biteId = event.params.biteId;

    if (!snap) {
      logger.warn('incrementBiteCountOnBiteCreate: no bite snapshot found');
      return;
    }

    const bite = snap.data() as Bite;
    const authorUid = bite.userId;

    if (!authorUid) {
      logger.warn(
        `incrementBiteCountOnBiteCreate: bite ${biteId} has no author UID`,
      );
      return;
    }

    await db.doc(`users/${authorUid}`).set(
      {
        biteCount: FieldValue.increment(1),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    logger.info(
      `incrementBiteCountOnBiteCreate: incremented biteCount for ${authorUid}`,
    );

    await updatePostingStreak(
      biteId,
      authorUid,
      bite.createdAtTimestamp,
      event.time,
    );

    await recordActivation(biteId, authorUid, bite);

    await rebuildLeaderboard(db);
    await rebuildWeeklyIfCurrent(biteId, bite.createdAtTimestamp);
  },
);

export const decrementBiteCountOnBiteDelete = onDocumentDeleted(
  'bites/{biteId}',
  async (event) => {
    const snap = event.data;
    const biteId = event.params.biteId;

    if (!snap) {
      logger.warn('decrementBiteCountOnBiteDelete: no bite snapshot found');
      return;
    }

    const bite = snap.data() as Bite;
    const authorUid = bite.userId;

    if (!authorUid) {
      logger.warn(
        `decrementBiteCountOnBiteDelete: bite ${biteId} has no author UID`,
      );
      return;
    }

    const userRef = db.doc(`users/${authorUid}`);

    await db.runTransaction(async (transaction) => {
      const userSnap = await transaction.get(userRef);

      if (!userSnap.exists) {
        logger.warn(
          `decrementBiteCountOnBiteDelete: user ${authorUid} not found`,
        );
        return;
      }

      const user = userSnap.data() || {};
      const currentBiteCount =
        typeof user['biteCount'] === 'number' ? user['biteCount'] : 0;

      transaction.update(userRef, {
        biteCount: Math.max(currentBiteCount - 1, 0),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    logger.info(
      `decrementBiteCountOnBiteDelete: decremented biteCount for ${authorUid}`,
    );

    await removeCountryCodeFromUser(db, authorUid, bite.countryCode);

    // The About page's globe drops the country with its last Bite (#1893).
    // A failure here must not cost the leaderboard rebuild below.
    try {
      await removeBiteCountryIfUnused(db, bite.countryCode);
    } catch (error) {
      logger.warn(
        'decrementBiteCountOnBiteDelete: failed to update the Bite countries',
        {
          biteId,
          error: error instanceof Error ? error.message : String(error),
        },
      );
    }

    await rebuildLeaderboard(db);
    await rebuildWeeklyIfCurrent(biteId, bite.createdAtTimestamp);
    await dropFromMostLiked(biteId);
  },
);
