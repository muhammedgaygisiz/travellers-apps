import {
  currentPositionOf,
  type Geopoint,
  type NearbyRestaurant,
  type Restaurant,
} from 'model';
import { haversineDistance, MAX_RESTAURANT_DISTANCE_METERS } from 'utils';

const sameName = (a: string, b: string): boolean =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Whether two entries of one name can be the same place: within the radius
 * that decides which Bites belong to a restaurant, or not measurable. A stored
 * branch of a chain far from a Bite-derived one of the same name is a place of
 * its own (GitHub issue #2498).
 */
const atOnePlace = (
  a: Geopoint | undefined,
  b: Geopoint | undefined,
): boolean => {
  if (!a || !b) {
    return true;
  }

  const metres = haversineDistance(
    a.latitude,
    a.longitude,
    b.latitude,
    b.longitude,
    'm',
  );

  return (
    metres === undefined || Number(metres) <= MAX_RESTAURANT_DISTANCE_METERS
  );
};

const distanceTo = (
  target: Geopoint | undefined,
  position: Geopoint | null | undefined,
): string | undefined =>
  haversineDistance(
    target?.latitude,
    target?.longitude,
    position?.latitude ?? undefined,
    position?.longitude ?? undefined,
    'km',
  );

/**
 * Today's Bite-derived nearby list, with the stored restaurants near the guest
 * added (GitHub issue #2308). A restaurant set up in the business app with no
 * Bite yet used to be missing, so its first guest added it again by name.
 *
 * A stored restaurant already in the list - by id, or by name at the same
 * place for a Bite that never linked one - is not repeated; a name match without an id gains the
 * stored id, so picking it links the Bite to that restaurant. The result is in
 * name order, like the Bite-derived list.
 *
 * A mobile vendor is offered only where it stands now (GitHub issue #2344):
 * each of `vendors` at its current position, with the distance to it, and
 * none while that position is unknown. One found by its fixed address among
 * `stored` is never offered there, and a Bite-derived entry linked to a known
 * vendor is replaced by the vendor's own, so an old Bite cannot place it where
 * it stood last week. A vendor joins a Bite-derived entry by id only: an
 * unlinked Bite named like it stays an entry of its own.
 */
export const mergeNearbyRestaurants = (
  fromBites: readonly NearbyRestaurant[],
  stored: readonly Restaurant[],
  position: Geopoint | null | undefined,
  vendors: readonly Restaurant[] = [],
  now: number = Date.now(),
): NearbyRestaurant[] => {
  const vendorIds = new Set(
    [...stored, ...vendors]
      .filter((restaurant) => restaurant.mobile && !!restaurant.id)
      .map((restaurant) => restaurant.id),
  );
  const merged = fromBites
    .filter(
      (entry) => !entry.restaurantId || !vendorIds.has(entry.restaurantId),
    )
    .map((entry) => ({ ...entry }));

  for (const restaurant of stored) {
    if (restaurant.mobile || !restaurant.name?.trim()) {
      continue;
    }

    const known = merged.find(
      (entry) =>
        (!!entry.restaurantId && entry.restaurantId === restaurant.id) ||
        (sameName(entry.name, restaurant.name) &&
          atOnePlace(entry.position, restaurant.position)),
    );

    if (known) {
      known.restaurantId ??= restaurant.id;
      continue;
    }

    merged.push({
      name: restaurant.name,
      position: restaurant.position,
      restaurantId: restaurant.id,
      distance: distanceTo(restaurant.position, position),
    });
  }

  for (const vendor of vendors) {
    const current = currentPositionOf(vendor, now);

    if (
      !current ||
      !vendor.name?.trim() ||
      merged.some((entry) => entry.restaurantId === vendor.id)
    ) {
      continue;
    }

    const at = { latitude: current.latitude, longitude: current.longitude };

    merged.push({
      name: vendor.name,
      position: at,
      restaurantId: vendor.id,
      distance: distanceTo(at, position),
    });
  }

  return merged.sort((a, b) => a.name.localeCompare(b.name));
};
