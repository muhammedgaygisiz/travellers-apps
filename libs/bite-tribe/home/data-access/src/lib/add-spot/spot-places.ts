import type { Address, Geopoint, GooglePlace, Restaurant, Spot } from 'model';
import {
  getSimilarityScore,
  haversineDistance,
  MAX_RESTAURANT_DISTANCE_METERS,
  normalize,
} from 'utils';

/** No wider than a city: a search may return a place far off the others. */
const MAX_AREA_RADIUS_IN_M = 10_000;

/** The area to read known restaurants in: around the search results. */
export interface ResultsArea {
  center: Geopoint;
  radiusInM: number;
}

const metersBetween = (a: Geopoint, b: Geopoint): number =>
  parseFloat(
    haversineDistance(a.latitude, a.longitude, b.latitude, b.longitude, 'm') ??
      'Infinity',
  );

/**
 * The centre of the search results and the radius that covers them, capped
 * at 10 km, or `undefined` without results. Known BiteTribe restaurants are
 * read in this area, since a spot is searched without the device's position
 * (issue #2502).
 */
export const resultsArea = (
  places: readonly Pick<GooglePlace, 'position'>[],
): ResultsArea | undefined => {
  if (places.length === 0) {
    return undefined;
  }

  const center = {
    latitude:
      places.reduce((sum, { position }) => sum + position.latitude, 0) /
      places.length,
    longitude:
      places.reduce((sum, { position }) => sum + position.longitude, 0) /
      places.length,
  };
  const farthest = Math.max(
    ...places.map(({ position }) => metersBetween(center, position)),
  );

  return {
    center,
    radiusInM: Math.min(
      Math.max(farthest, MAX_RESTAURANT_DISTANCE_METERS),
      MAX_AREA_RADIUS_IN_M,
    ),
  };
};

/**
 * The known restaurant a Google place is, by the rule Bites are matched to a
 * restaurant with: within 200 m and named alike. A mobile vendor is never
 * one, as it stands somewhere else every day.
 */
export const knownRestaurantAt = (
  place: Pick<GooglePlace, 'name' | 'position'>,
  restaurants: readonly Restaurant[],
): Restaurant | undefined => {
  const name = normalize(place.name);

  return restaurants.find(
    (restaurant) =>
      !restaurant.mobile &&
      !!restaurant.position &&
      metersBetween(place.position, restaurant.position) <=
        MAX_RESTAURANT_DISTANCE_METERS &&
      getSimilarityScore(name, normalize(restaurant.name)).length > 0,
  );
};

const addressLine = (address?: Address): string =>
  [
    address?.street,
    [address?.postcode, address?.city].filter(Boolean).join(' '),
    address?.country,
  ]
    .filter(Boolean)
    .join(', ');

/**
 * The spot for a known restaurant picked by name. Such a place may have no
 * Google id, so the restaurant's id stands in for it, prefixed so the two
 * never collide; a list then holds the restaurant once.
 */
export const restaurantSpotOf = (
  restaurant: Restaurant,
  now: number,
): Spot => ({
  placeId: `restaurant:${restaurant.id}`,
  name: restaurant.name,
  address: addressLine(restaurant.address),
  position: {
    latitude: restaurant.position.latitude,
    longitude: restaurant.position.longitude,
  },
  restaurantId: restaurant.id,
  addedAt: new Date(now).toISOString(),
  addedAtTimestamp: now,
});
