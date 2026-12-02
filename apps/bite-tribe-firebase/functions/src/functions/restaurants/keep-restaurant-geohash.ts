import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import type { DocumentData } from 'firebase-admin/firestore';
import { onDocumentWritten } from 'firebase-functions/firestore';
import { geohashForLocation } from 'geofire-common';
import { RESTAURANT_COLLECTION } from './restaurant-authority';

/** A position a geohash can be computed from, or nothing. */
const validPosition = (
  position: DocumentData | undefined,
): { latitude: number; longitude: number } | undefined => {
  const latitude = position?.latitude;
  const longitude = position?.longitude;

  return Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180
    ? { latitude, longitude }
    : undefined;
};

/**
 * The `geohash` a restaurant document should carry, or `undefined` for one
 * whose position cannot place it. Exported for its spec.
 */
export const geohashFor = (
  data: DocumentData | undefined,
): string | undefined => hashOf(data?.['position']);

/**
 * The `currentGeohash` a restaurant document should carry (GitHub issue
 * #2341): the geohash of a mobile vendor's `currentPosition`, or `undefined`
 * for a restaurant that is not mobile or has no usable current position.
 *
 * Staleness is not the trigger's to judge: nothing writes when a position goes
 * stale, so a nearby read checks `staleAtTimestamp` itself. Exported for its
 * spec.
 */
export const currentGeohashFor = (
  data: DocumentData | undefined,
): string | undefined =>
  data?.['mobile'] === true ? hashOf(data?.['currentPosition']) : undefined;

const hashOf = (position: DocumentData | undefined): string | undefined => {
  const valid = validPosition(position);

  return valid
    ? geohashForLocation([valid.latitude, valid.longitude])
    : undefined;
};

/**
 * Keeps a restaurant's `geohash` in step with its `position` (GitHub issue
 * #2308), and a mobile vendor's `currentGeohash` with its `currentPosition`
 * (GitHub issue #2341), whoever wrote them: candidate verification sets
 * `position` and `geohash` together, but the owner's position section, the
 * admin app and seed scripts write the position alone, and a restaurant that
 * moves keeps its old geohash.
 *
 * Create Bite finds restaurants near the guest by geohash range, so a
 * restaurant without one, or with a stale one, cannot be picked by name. Only a
 * difference is written, so the trigger's own write - which fires it again -
 * changes nothing and stops there. A position that cannot place the restaurant
 * removes the geohash rather than leaving one pointing elsewhere.
 */
export const keepRestaurantGeohash = onDocumentWritten(
  `${RESTAURANT_COLLECTION}/{restaurantId}`,
  async (event) => {
    const after = event.data?.after;

    if (after?.exists) {
      await syncRestaurantGeohash(after.id, after.data());
    }
  },
);

/**
 * Writes the geohashes `data` should carry, those that differ from the stored
 * ones, in one update. Exported for its spec; returns whether it wrote.
 */
export const syncRestaurantGeohash = async (
  restaurantId: string,
  data: DocumentData | undefined,
): Promise<boolean> => {
  const wanted = {
    geohash: geohashFor(data),
    currentGeohash: currentGeohashFor(data),
  };
  const changes = Object.fromEntries(
    Object.entries(wanted)
      .filter(([field, hash]) => hash !== data?.[field])
      .map(([field, hash]) => [field, hash ?? FieldValue.delete()]),
  );

  if (!Object.keys(changes).length) {
    return false;
  }

  await getFirestore()
    .collection(RESTAURANT_COLLECTION)
    .doc(restaurantId)
    .update(changes);

  return true;
};
