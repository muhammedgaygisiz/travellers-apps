import type { Geopoint } from './geopoint';
import type { GooglePlace } from './google-place';

/**
 * A place the user wants to try, kept in a Bucket List next to its Bites: a
 * restaurant, a food stand or similar, like a marker in Google Maps. It holds
 * the place only, never a dish or a note (epic #2499, issue #2500).
 *
 * Whether it was tried is never stored: it is tried once one of the owner's
 * Bites was eaten there (`spotBites` in `utils`).
 */
export interface Spot {
  /** Google's id for the place; one list holds a place once. */
  placeId: string;
  name: string;
  address: string;
  position: Geopoint;
  /** Set when the place is a known BiteTribe restaurant. */
  restaurantId?: string;
  addedAt: string;
  addedAtTimestamp: number;
}

/** The spot for a place picked in the restaurant search. */
export const spotOf = (
  place: Pick<GooglePlace, 'placeId' | 'name' | 'address' | 'position'>,
  now: number,
  restaurantId?: string,
): Spot => ({
  placeId: place.placeId,
  name: place.name,
  address: place.address,
  position: {
    latitude: place.position.latitude,
    longitude: place.position.longitude,
  },
  ...(restaurantId ? { restaurantId } : {}),
  addedAt: new Date(now).toISOString(),
  addedAtTimestamp: now,
});
