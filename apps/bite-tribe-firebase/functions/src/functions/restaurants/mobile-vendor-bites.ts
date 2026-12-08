import { DocumentData } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/https';

/**
 * What the three callables that link a mobile vendor's earlier Bites share
 * (GitHub issue #2346): `listUnlinkedBitesForRestaurant`,
 * `linkBiteToRestaurant` and `dismissUnlinkedBite`.
 */

export const BITE_COLLECTION = 'bites';

/**
 * The Bites a restaurant's owner said are not theirs.
 *
 * ```text
 * /restaurants/{restaurantId}/dismissedBiteLinks/{biteId}
 * ```
 *
 * Read and written by the backend alone: the rules refuse every client. A
 * subcollection of the restaurant rather than a field on the Bite, because the
 * Bite is the guest's and a dismissal is one restaurant's answer about it.
 */
export const DISMISSED_BITE_LINKS_COLLECTION = 'dismissedBiteLinks';

/** Whether the restaurant is a mobile vendor (GitHub issue #2341). */
export const isMobileRestaurant = (
  restaurant: DocumentData | undefined,
): boolean => restaurant?.['mobile'] === true;

/**
 * Refuses a restaurant that is not a mobile vendor.
 *
 * A fixed restaurant's Bites count by position and name, so linking one by
 * hand would change nothing it shows. `invalid-argument` rather than
 * `failed-precondition`, which the business app reads as a Bite linked
 * already.
 */
export const requireMobileRestaurant = (
  restaurant: DocumentData | undefined,
): void => {
  if (!isMobileRestaurant(restaurant)) {
    throw new HttpsError(
      'invalid-argument',
      'Only a mobile vendor links earlier Bites.',
    );
  }
};

/**
 * The restaurant a Bite is linked to, or `''`. Create Bite writes `''` for a
 * Bite that names no restaurant, and an older Bite can lack the field.
 */
export const linkedRestaurantIdOf = (bite: DocumentData | undefined): string =>
  typeof bite?.['restaurantId'] === 'string' ? bite['restaurantId'].trim() : '';
