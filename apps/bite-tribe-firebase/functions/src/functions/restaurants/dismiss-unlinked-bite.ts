import { getFirestore } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError } from 'firebase-functions/https';
import { onAppCheck } from '../shared/callable-options';
import { logOperatorAction } from '../shared/operator-log';
import {
  BITE_COLLECTION,
  DISMISSED_BITE_LINKS_COLLECTION,
  requireMobileRestaurant,
} from './mobile-vendor-bites';
import {
  RESTAURANT_COLLECTION,
  parseRequiredString,
  requireRestaurantAuthority,
} from './restaurant-authority';

export interface DismissUnlinkedBiteRequest {
  biteId: string;
  restaurantId: string;
}

export interface DismissUnlinkedBiteResult {
  biteId: string;
  restaurantId: string;
}

/**
 * The owner of a mobile vendor says an unlinked Bite named like it is not
 * theirs (GitHub issue #2346): "Not ours" on Guest Bites.
 *
 * It writes `restaurants/{restaurantId}/dismissedBiteLinks/{biteId}`, which
 * `listUnlinkedBitesForRestaurant` leaves out from then on. The Bite itself is
 * not touched: it stays unlinked, for its author, for any other restaurant,
 * and for candidate detection. Dismissing a Bite twice writes the same
 * document again.
 */
export const dismissUnlinkedBiteHandler = async (
  request: CallableRequest<DismissUnlinkedBiteRequest>,
): Promise<DismissUnlinkedBiteResult> => {
  const biteId = parseRequiredString(request.data?.biteId, 'biteId');
  const restaurantId = parseRequiredString(
    request.data?.restaurantId,
    'restaurantId',
  );
  const actingUid = await requireRestaurantAuthority(request, restaurantId);
  const db = getFirestore();
  const restaurantRef = db.collection(RESTAURANT_COLLECTION).doc(restaurantId);
  const [restaurantSnapshot, biteSnapshot] = await Promise.all([
    restaurantRef.get(),
    db.collection(BITE_COLLECTION).doc(biteId).get(),
  ]);

  requireMobileRestaurant(restaurantSnapshot.data());

  if (!biteSnapshot.exists) {
    throw new HttpsError('not-found', 'Bite was not found.');
  }

  const now = new Date();

  await restaurantRef
    .collection(DISMISSED_BITE_LINKS_COLLECTION)
    .doc(biteId)
    .set({
      biteId,
      dismissedByUserId: actingUid,
      dismissedAt: now.toISOString(),
      dismissedAtTimestamp: now.getTime(),
    });

  const result = { biteId, restaurantId };

  logOperatorAction(request, {
    action: 'dismissUnlinkedBite',
    targetType: 'bite',
    targetId: biteId,
    outcome: 'succeeded',
    details: { restaurantId },
  });

  return result;
};

export const dismissUnlinkedBite = onAppCheck<DismissUnlinkedBiteRequest>(
  dismissUnlinkedBiteHandler,
);
