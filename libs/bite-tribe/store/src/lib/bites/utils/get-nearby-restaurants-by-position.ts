import type { Bite, Geopoint, NearbyRestaurant } from 'model';
import { haversineDistance, MAX_RESTAURANT_DISTANCE_METERS } from 'utils';
import { getNearbyBites } from './get-nearby-bites';
import { getUniqueRestaurantNames } from './get-unique-restaurant-names';
import { isSimilar } from './is-similar';

const parseDistance = (distance?: string): number =>
  distance ? parseFloat(distance) : Infinity;

/** Metres between two points, or `undefined` when either is unknown. */
const metresBetween = (a?: Geopoint, b?: Geopoint): number | undefined => {
  if (!a || !b) {
    return undefined;
  }

  const metres = haversineDistance(
    a.latitude,
    a.longitude,
    b.latitude,
    b.longitude,
    'm',
  );

  return metres === undefined ? undefined : Number(metres);
};

/**
 * Splits one name's Bites, nearest first, into the places they were eaten at.
 * A Bite joins the first place whose nearest Bite is within
 * `MAX_RESTAURANT_DISTANCE_METERS`, the same radius that decides which Bites
 * belong to a restaurant, and starts a place of its own otherwise. A Bite with
 * no position cannot be placed, so it joins the first place.
 */
const splitIntoPlaces = (bites: Bite[]): Bite[][] => {
  const places: Bite[][] = [];

  for (const bite of bites) {
    const place = places.find((candidate) => {
      const metres = metresBetween(candidate[0].position, bite.position);

      return metres === undefined || metres <= MAX_RESTAURANT_DISTANCE_METERS;
    });

    if (place) {
      place.push(bite);
    } else {
      places.push([bite]);
    }
  }

  return places;
};

/**
 * Builds the nearby restaurant options from nearby bites: one entry per place,
 * carrying the position/distance of its nearest bite and the verified
 * restaurant id when any of its bites has one.
 *
 * A place is a (fuzzy-deduped) restaurant name at one spot. Two branches of a
 * chain in one city, such as two McDonald's, are two entries rather than one
 * at the nearer branch's position, so a Bite at the second branch is not
 * placed at the first. See GitHub issue #2498.
 */
export const getNearbyRestaurantsByPosition = (
  bites: Bite[],
): NearbyRestaurant[] => {
  if (!bites?.length) {
    return [];
  }

  const nearbyBites = getNearbyBites(bites);
  const uniqueNames = Array.from(getUniqueRestaurantNames(nearbyBites));

  return uniqueNames
    .flatMap((name): NearbyRestaurant[] => {
      const matchingBites = nearbyBites
        .filter((bite) => !!bite.place && isSimilar(bite.place, name))
        .sort((a, b) => parseDistance(a.distance) - parseDistance(b.distance));

      return splitIntoPlaces(matchingBites).map((placeBites) => {
        const nearestBite = placeBites[0];
        const verifiedBite = placeBites.find((bite) => !!bite.restaurantId);

        return {
          name,
          position: nearestBite?.position,
          distance: nearestBite?.distance,
          restaurantId: verifiedBite?.restaurantId,
        };
      });
    })
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name) ||
        parseDistance(a.distance) - parseDistance(b.distance),
    );
};
