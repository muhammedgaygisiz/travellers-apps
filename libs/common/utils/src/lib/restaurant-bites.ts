import { getSimilarityScore } from './get-similarity-score';
import { haversineDistance } from './haversine-distance';
import { normalize } from './normalize';

/**
 * Which Bites belong to a restaurant: the one rule the consumer restaurant
 * page and the owner's dashboard both read, so the figures an owner sees are
 * the ones a guest sees (GitHub issue #2133). The types are structural
 * because this library sits below the BiteTribe model.
 */

/** How far from the centre a Bite can be and still be at the place. */
export const MAX_RESTAURANT_DISTANCE_METERS = 200;

interface Point {
  latitude: number;
  longitude: number;
}

/** What the rule reads of a Bite. */
export interface RestaurantBiteLike {
  place?: string;
  restaurantId?: string;
  position?: Point;
  rating?: number | null;
}

/** What the rule reads of a restaurant. */
export interface RestaurantLike {
  id?: string;
  name?: string;
  /** A vendor that moves (GitHub issue #2344): its Bites count by link only. */
  mobile?: boolean;
}

/** The Bites close enough to `center` to have been eaten at one place. */
export const closeTo = <T extends RestaurantBiteLike>(
  bites: T[],
  center: Point,
): T[] =>
  bites.filter((bite) => {
    if (!bite.position) {
      return false;
    }

    const dist = Number(
      haversineDistance(
        center.latitude,
        center.longitude,
        bite.position.latitude,
        bite.position.longitude,
        'm',
      ),
    );

    return dist <= MAX_RESTAURANT_DISTANCE_METERS;
  });

/**
 * Which of the close Bites belong to the place: linked to the restaurant or
 * named like it, or named like `fallbackName` when no restaurant was read.
 *
 * A mobile restaurant's Bites are the ones linked to it and nothing else
 * (GitHub issue #2344): an exact `restaurantId`, with no name similarity, as
 * a vendor stands somewhere else every day. Its readers pass the Bites read by
 * that link rather than the Bites close to a centre.
 */
export const matchRestaurantBites = <T extends RestaurantBiteLike>(
  closeBites: T[],
  restaurant: RestaurantLike | undefined,
  fallbackName: string | undefined,
): T[] => {
  if (restaurant?.mobile) {
    const restaurantId = restaurant.id;

    return restaurantId
      ? closeBites.filter((bite) => bite.restaurantId === restaurantId)
      : [];
  }

  if (restaurant?.name) {
    const normalizedName = normalize(restaurant.name);
    const restaurantId = restaurant.id;

    return closeBites.filter((bite) => {
      const score = getSimilarityScore(
        normalize(bite.place ?? ''),
        normalizedName,
      );
      return (
        (restaurantId !== undefined &&
          !!bite.restaurantId?.includes(restaurantId)) ||
        score.length > 0
      );
    });
  }

  if (fallbackName) {
    const normalizedName = normalize(decodeURIComponent(fallbackName));

    return closeBites.filter((bite) => {
      const normalizedBitePlace = normalize(bite.place ?? '');
      if (normalizedBitePlace === normalizedName) {
        return true;
      }
      const score = getSimilarityScore(normalizedBitePlace, normalizedName);
      return !!bite.restaurantId?.includes(normalizedName) || score.length > 0;
    });
  }

  return closeBites;
};

/** What the tried rule reads of a spot, a place to try (issue #2500). */
export interface SpotLike {
  name: string;
  position: Point;
  restaurantId?: string;
}

/**
 * The Bites eaten at a spot: close to it and linked to its restaurant or named
 * like it, by the same rule a restaurant's Bites are found with. A spot is
 * tried once this has one of the owner's Bites; pass only the owner's Bites,
 * since another member's Bite there says nothing about the owner's plan.
 */
export const spotBites = <T extends RestaurantBiteLike>(
  bites: T[],
  spot: SpotLike,
): T[] =>
  matchRestaurantBites(
    closeTo(bites, spot.position),
    { id: spot.restaurantId, name: spot.name },
    spot.name,
  );

/** How close two spots of one name must be to count as one place. */
export const SAME_SPOT_DISTANCE_METERS = 50;

/**
 * Whether two spots are one place (issue #2502). A place can be picked from
 * BiteTribe's restaurants and from Google, under two place ids, so the same
 * restaurant, or the same name within 50 m, also counts as the same place.
 */
export const isSameSpot = (
  a: SpotLike & { placeId: string },
  b: SpotLike & { placeId: string },
): boolean => {
  if (a.placeId === b.placeId) {
    return true;
  }

  if (a.restaurantId && a.restaurantId === b.restaurantId) {
    return true;
  }

  const meters = parseFloat(
    haversineDistance(
      a.position.latitude,
      a.position.longitude,
      b.position.latitude,
      b.position.longitude,
      'm',
    ) ?? 'Infinity',
  );

  return (
    meters <= SAME_SPOT_DISTANCE_METERS &&
    getSimilarityScore(normalize(a.name), normalize(b.name)).length > 0
  );
};

/**
 * How many of a list's spots the owner has tried, by `spotBites`. Every place
 * that shows or celebrates a list's progress counts with this, so they agree
 * with the trip's plan (issue #2500). Pass only the owner's Bites.
 */
export const triedSpotsOf = <T extends RestaurantBiteLike>(
  spots: readonly SpotLike[] | undefined,
  ownBites: T[],
): number =>
  (spots ?? []).filter((spot) => spotBites(ownBites, spot).length > 0).length;

/** The Bites that carry a rating; 0 and a missing one do not count. */
export const ratedBitesOf = <T extends RestaurantBiteLike>(
  bites: T[],
): (T & { rating: number })[] =>
  bites.filter(
    (bite): bite is T & { rating: number } =>
      bite.rating !== undefined && bite.rating !== null && bite.rating !== 0,
  );

/** The average rating to one decimal, or 0 without a rated Bite. */
export const averageRatingOf = (bites: RestaurantBiteLike[]): number => {
  const rated = ratedBitesOf(bites);
  const total = rated.reduce((sum, bite) => sum + bite.rating, 0);
  const average = rated.length > 0 ? total / rated.length : 0;

  return Math.round(average * 10) / 10;
};
