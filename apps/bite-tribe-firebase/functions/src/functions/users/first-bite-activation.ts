import { getFirestore } from 'firebase-admin/firestore';
import { CallableRequest } from 'firebase-functions/https';
import { onAppCheck } from '../shared/callable-options';
import { requireMember } from '../shared/roles';

const USERS_COLLECTION = 'users';
const BITES_COLLECTION = 'bites';

/**
 * When first-Bite tracking started (GitHub issue #2382): 1 December 2026, UTC.
 *
 * A member with a Bite created before this moment was a contributor before
 * anything recorded activations, so their next Bite is not a first one. Read
 * off the Bite's own `createdAtTimestamp`, which the app sets when the Bite is
 * written on the device - a Bite posted offline before the cut-off and synced
 * after it still counts as before.
 */
export const FIRST_BITE_TRACKING_SINCE = Date.UTC(2026, 11, 1);

/**
 * The account-level activation state on `users/{uid}` (GitHub issue #2382).
 *
 * Backend-owned: the rules refuse a client write to it. `firstBiteAtTimestamp`
 * and `firstBiteId` are set once, by the trigger, for the first Bite of an
 * account created after {@link FIRST_BITE_TRACKING_SINCE}. `backfilled` marks a
 * member who already had Bites before then instead. `reportedAtTimestamp` is
 * set once, by {@link claimFirstBiteActivation}, when an app took the analytics
 * event for it.
 */
export interface UserActivation {
  firstBiteId?: string;
  firstBiteAtTimestamp?: number;
  backfilled?: boolean;
  reportedAtTimestamp?: number;
}

export type RecordFirstBiteOutcome =
  'recorded' | 'backfilled' | 'already-recorded' | 'no-profile';

interface BiteForActivation {
  createdAtTimestamp?: number;
}

const activationOf = (user: Record<string, unknown>): UserActivation =>
  (user['activation'] as UserActivation | undefined) ?? {};

/**
 * Records the account's first Bite, once (GitHub issue #2382).
 *
 * Runs for every created Bite and does nothing after the first: one read of
 * the user document, in a transaction so two first Bites posted at the same
 * moment from two devices record one of them and the retry of the other sees
 * it. Edits and deletions never reach this; it is called from the create
 * trigger only, and deleting the first Bite leaves the activation standing.
 *
 * A member who had a Bite before tracking started is marked `backfilled`
 * rather than activated. That is found lazily - one indexed query, the first
 * time this sees an account created before the cut-off - instead of with a
 * migration over every user. An account created after the cut-off cannot
 * have such a Bite and skips the query.
 *
 * No profile, no activation: a Bite from an account without a `/users`
 * document is not a member's (an anonymous table guest has none).
 */
export const recordFirstBite = async (
  uid: string,
  biteId: string,
  bite: BiteForActivation,
): Promise<RecordFirstBiteOutcome> => {
  const db = getFirestore();
  const userRef = db.collection(USERS_COLLECTION).doc(uid);

  return db.runTransaction(async (transaction) => {
    const userSnap = await transaction.get(userRef);

    if (!userSnap.exists) {
      return 'no-profile';
    }

    const user = userSnap.data() ?? {};
    const activation = activationOf(user);

    if (activation.firstBiteId || activation.backfilled) {
      return 'already-recorded';
    }

    const userCreatedAt = user['createdAtTimestamp'];
    const mayPredateTracking =
      typeof userCreatedAt !== 'number' ||
      userCreatedAt < FIRST_BITE_TRACKING_SINCE;

    if (mayPredateTracking) {
      const earlier = await transaction.get(
        db
          .collection(BITES_COLLECTION)
          .where('userId', '==', uid)
          .where('createdAtTimestamp', '<', FIRST_BITE_TRACKING_SINCE)
          .orderBy('createdAtTimestamp', 'desc')
          .limit(1),
      );

      if (!earlier.empty) {
        transaction.update(userRef, { 'activation.backfilled': true });

        return 'backfilled';
      }
    }

    // Dotted paths, so a field of `activation` written earlier - none today,
    // but `reportedAtTimestamp` lives in the same map - is never replaced.
    transaction.update(userRef, {
      'activation.firstBiteId': biteId,
      'activation.firstBiteAtTimestamp':
        typeof bite.createdAtTimestamp === 'number'
          ? bite.createdAtTimestamp
          : Date.now(),
    });

    return 'recorded';
  });
};

/**
 * What {@link claimFirstBiteActivation} answers.
 *
 * - `claimed`: this call took the event. The app logs `first_bite_created`.
 * - `already-reported`: an earlier call took it, on this device or another.
 * - `not-new`: the member was a contributor before tracking started.
 * - `pending`: no first Bite is recorded yet - none posted, or one written
 *   offline that has not reached the server. The app asks again later.
 */
export type ClaimFirstBiteStatus =
  'claimed' | 'already-reported' | 'not-new' | 'pending';

export interface ClaimFirstBiteResult {
  status: ClaimFirstBiteStatus;
  /** Whole hours from the account's creation to its first Bite, on `claimed`. */
  hoursToFirstBite?: number;
}

const MS_PER_HOUR = 60 * 60 * 1000;

/**
 * Hands the `first_bite_created` analytics event to exactly one caller per
 * account (GitHub issue #2382).
 *
 * The event is logged by the app, not here, because only an event the app
 * logs carries the session's acquisition attribution: an event sent from a
 * Cloud Function has no GA4 session and no traffic source. So the state
 * transition lives here and the delivery lives on the device: this marks
 * `reportedAtTimestamp` in a transaction and answers `claimed` to the one call
 * that set it. What happens after is best effort. An app that claims and then
 * loses the event - killed before the analytics SDK flushed - does not get a
 * second chance, so the event is at most once per account, not exactly once;
 * the user document stays the authoritative count.
 */
export const claimFirstBiteActivationForUser = async (
  uid: string,
): Promise<ClaimFirstBiteResult> => {
  const db = getFirestore();
  const userRef = db.collection(USERS_COLLECTION).doc(uid);

  return db.runTransaction(async (transaction) => {
    const userSnap = await transaction.get(userRef);
    const user = userSnap.exists ? (userSnap.data() ?? {}) : {};
    const activation = activationOf(user);

    if (activation.backfilled) {
      return { status: 'not-new' };
    }

    if (!activation.firstBiteId) {
      return { status: 'pending' };
    }

    if (activation.reportedAtTimestamp) {
      return { status: 'already-reported' };
    }

    transaction.update(userRef, {
      'activation.reportedAtTimestamp': Date.now(),
    });

    const userCreatedAt = user['createdAtTimestamp'];
    const hoursToFirstBite =
      typeof userCreatedAt === 'number' &&
      typeof activation.firstBiteAtTimestamp === 'number'
        ? Math.max(
            0,
            Math.floor(
              (activation.firstBiteAtTimestamp - userCreatedAt) / MS_PER_HOUR,
            ),
          )
        : undefined;

    return hoursToFirstBite === undefined
      ? { status: 'claimed' }
      : { status: 'claimed', hoursToFirstBite };
  });
};

export const claimFirstBiteActivationHandler = async (
  request: CallableRequest<void>,
): Promise<ClaimFirstBiteResult> => {
  // A table guest's anonymous session is never a member, so it has no
  // activation to claim.
  requireMember(request, 'You must be signed in.');

  return claimFirstBiteActivationForUser(request.auth.uid);
};

export const claimFirstBiteActivation = onAppCheck<void>(
  claimFirstBiteActivationHandler,
);
