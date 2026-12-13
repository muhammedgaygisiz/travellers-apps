import {
  DocumentReference,
  Firestore,
  getFirestore,
  Transaction,
} from 'firebase-admin/firestore';
import { CallableRequest, HttpsError } from 'firebase-functions/https';
import { onAppCheck } from '../shared/callable-options';
import { logOperatorAction } from '../shared/operator-log';
import { requireAnyRole } from '../shared/roles';
import { aggregateRestaurantCandidateEvidence } from '../shared/utils/restaurant-candidates';
import {
  RESTAURANT_CANDIDATES_COLLECTION,
  toCandidateBite,
} from '../shared/utils/restaurant-candidate-store';
import {
  BITE_COLLECTION,
  linkedRestaurantIdOf,
  requireMobileRestaurant,
} from './mobile-vendor-bites';
import {
  RESTAURANT_COLLECTION,
  holdsRestaurant,
  parseRequiredString,
} from './restaurant-authority';

export interface LinkBiteToRestaurantRequest {
  biteId: string;
  restaurantId: string;
}

export interface LinkBiteToRestaurantResult {
  biteId: string;
  restaurantId: string;
  /** The pending candidates the Bite was taken out of. */
  candidateIds: string[];
}

/**
 * What happens to one pending candidate that held the Bite: emptied, it is
 * deleted; otherwise it keeps the other Bites, with its evidence worked out
 * again from them.
 */
type CandidateChange =
  | { kind: 'delete'; ref: DocumentReference }
  | {
      kind: 'update';
      ref: DocumentReference;
      biteIds: string[];
      remainingRefs: DocumentReference[];
      name: string;
      position: { latitude: number; longitude: number };
    };

const planCandidateChanges = async (
  db: Firestore,
  transaction: Transaction,
  biteId: string,
): Promise<CandidateChange[]> => {
  const holding = await transaction.get(
    db
      .collection(RESTAURANT_CANDIDATES_COLLECTION)
      .where('biteIds', 'array-contains', biteId),
  );

  // Only a pending candidate changes. A verified, dismissed or merged one is
  // a decision already taken, and its record stays as it was decided.
  return holding.docs
    .filter((candidate) => candidate.get('status') === 'pending')
    .map((candidate): CandidateChange => {
      const biteIds = (
        (candidate.get('biteIds') as unknown[] | undefined) ?? []
      ).filter((id): id is string => typeof id === 'string' && id !== biteId);

      if (!biteIds.length) {
        return { kind: 'delete', ref: candidate.ref };
      }

      return {
        kind: 'update',
        ref: candidate.ref,
        biteIds,
        remainingRefs: biteIds.map((id) =>
          db.collection(BITE_COLLECTION).doc(id),
        ),
        name: String(candidate.get('name') ?? ''),
        position: candidate.get('position') ?? { latitude: 0, longitude: 0 },
      };
    });
};

/**
 * Links a guest's earlier Bite to the mobile vendor it names (GitHub issue
 * #2346), so it counts for the vendor: on its page, its rating and the owner's
 * dashboard, which count a mobile vendor's Bites by link only (#2344).
 *
 * ## Why a callable
 *
 * The rules let only a Bite's creator and an operator change it, as for
 * `linkBiteToMenuItem` (#2216). This is the second time an owner writes a
 * guest's Bite, and again the decision needs more than rules can read: the
 * caller holds the restaurant, the restaurant is mobile, the Bite names no
 * restaurant yet, and the candidate holding the Bite gives it up.
 *
 * ## What it writes, in one transaction
 *
 * - the Bite's `restaurantId`, and nothing else on the Bite: what the guest
 *   wrote stays as written, and `updatedAt` is left alone;
 * - every pending restaurant candidate holding the Bite loses it from
 *   `biteIds`, and its evidence is worked out again from the Bites it keeps.
 *   A candidate left with no Bite is deleted.
 *
 * ## Refusals, with the codes Guest Bites already explains (#2262)
 *
 * - `failed-precondition` (`already-linked`): the Bite is linked to a
 *   restaurant, this one or another;
 * - `not-found` (`bite-gone`): the Bite, or the restaurant, is gone;
 * - `permission-denied` (`not-assigned`): the caller does not hold the
 *   restaurant;
 * - `invalid-argument`: the restaurant is not mobile.
 */
export const linkBiteToRestaurantHandler = async (
  request: CallableRequest<LinkBiteToRestaurantRequest>,
): Promise<LinkBiteToRestaurantResult> => {
  const result = await linkInTransaction(request);

  logOperatorAction(request, {
    action: 'linkBiteToRestaurant',
    targetType: 'bite',
    targetId: result.biteId,
    outcome: 'succeeded',
    details: { ...result },
  });

  return result;
};

const linkInTransaction = async (
  request: CallableRequest<LinkBiteToRestaurantRequest>,
): Promise<LinkBiteToRestaurantResult> => {
  const actingUid = requireAnyRole(request, 'business', 'admin');
  const biteId = parseRequiredString(request.data?.biteId, 'biteId');
  const restaurantId = parseRequiredString(
    request.data?.restaurantId,
    'restaurantId',
  );
  const db = getFirestore();
  const biteRef = db.collection(BITE_COLLECTION).doc(biteId);
  const restaurantRef = db.collection(RESTAURANT_COLLECTION).doc(restaurantId);

  return db.runTransaction(async (transaction) => {
    const [biteSnapshot, restaurantSnapshot] = await Promise.all([
      transaction.get(biteRef),
      transaction.get(restaurantRef),
    ]);
    const restaurant = restaurantSnapshot.data();

    if (!restaurantSnapshot.exists || !restaurant) {
      throw new HttpsError('not-found', 'Restaurant was not found.');
    }

    if (!holdsRestaurant(request, restaurant, actingUid)) {
      throw new HttpsError(
        'permission-denied',
        'This restaurant is not assigned to your account.',
      );
    }

    requireMobileRestaurant(restaurant);

    const bite = biteSnapshot.data();

    if (!biteSnapshot.exists || !bite) {
      throw new HttpsError('not-found', 'Bite was not found.');
    }

    if (linkedRestaurantIdOf(bite)) {
      throw new HttpsError(
        'failed-precondition',
        'This Bite is linked to a restaurant already.',
      );
    }

    const changes = await planCandidateChanges(db, transaction, biteId);
    const updates = changes.filter(
      (change): change is Extract<CandidateChange, { kind: 'update' }> =>
        change.kind === 'update',
    );
    const remaining = await Promise.all(
      updates.map((change) => transaction.getAll(...change.remainingRefs)),
    );

    transaction.update(biteRef, { restaurantId });

    const now = new Date();

    for (const change of changes) {
      if (change.kind === 'delete') {
        transaction.delete(change.ref);
      }
    }

    updates.forEach((change, index) => {
      const bites = remaining[index]
        .filter((snapshot) => snapshot.exists)
        .map((snapshot) => toCandidateBite(snapshot));
      const { evidence } = aggregateRestaurantCandidateEvidence(
        bites,
        change.name,
        change.position,
      );

      transaction.update(change.ref, {
        biteIds: change.biteIds,
        evidence: { ...evidence, biteCount: change.biteIds.length },
        updatedAt: now.toISOString(),
        updatedAtTimestamp: now.getTime(),
      });
    });

    return {
      biteId,
      restaurantId,
      candidateIds: changes.map((change) => change.ref.id),
    };
  });
};

export const linkBiteToRestaurant = onAppCheck<LinkBiteToRestaurantRequest>(
  linkBiteToRestaurantHandler,
);
