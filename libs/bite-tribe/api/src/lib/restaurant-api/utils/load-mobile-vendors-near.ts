import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { distanceBetween, geohashQueryBounds } from 'geofire-common';
import { currentPositionOf, type Geopoint, type Restaurant } from 'model';
import { RESTAURANT_COLLECTION } from '../../utils/constants';

/**
 * The mobile vendors standing within `radiusInM` of `center` right now (GitHub
 * issue #2343).
 *
 * The read {@link loadRestaurantsNear} makes, as a range on `currentGeohash`
 * instead of `geohash`. Only a mobile restaurant with a usable current position
 * carries `currentGeohash`, so the read finds vendors only, and a single-field
 * range needs no composite index. Nothing rewrites `currentGeohash` when a
 * position goes stale, so each result still goes through `currentPositionOf`
 * at `now` and is dropped while it reads as unknown. The radius is cut to the
 * current position, never the fixed address.
 */
export const loadMobileVendorsNear = async (
  center: Geopoint,
  radiusInM: number,
  now: number = Date.now(),
): Promise<Restaurant[]> => {
  const origin: [number, number] = [center.latitude, center.longitude];
  const reads = geohashQueryBounds(origin, radiusInM).map(([start, end]) =>
    FirebaseFirestore.getCollection({
      reference: RESTAURANT_COLLECTION,
      compositeFilter: {
        type: 'and',
        queryConstraints: [
          {
            type: 'where',
            fieldPath: 'currentGeohash',
            opStr: '>=',
            value: start,
          },
          {
            type: 'where',
            fieldPath: 'currentGeohash',
            opStr: '<=',
            value: end,
          },
        ],
      },
      queryConstraints: [
        { type: 'orderBy', fieldPath: 'currentGeohash', directionStr: 'asc' },
      ],
    }),
  );

  const byId = new Map<string, Restaurant>();

  for (const { snapshots } of await Promise.all(reads)) {
    for (const snapshot of snapshots) {
      const restaurant = { ...snapshot.data, id: snapshot.id } as Restaurant;
      const current = currentPositionOf(restaurant, now);

      if (
        current &&
        distanceBetween([current.latitude, current.longitude], origin) * 1000 <=
          radiusInM
      ) {
        byId.set(restaurant.id, restaurant);
      }
    }
  }

  return [...byId.values()];
};
