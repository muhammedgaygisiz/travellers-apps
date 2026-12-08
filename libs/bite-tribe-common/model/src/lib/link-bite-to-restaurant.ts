/**
 * The business app's side of linking a mobile vendor's earlier Bites (GitHub
 * issue #2346): the three callables `listUnlinkedBitesForRestaurant`,
 * `linkBiteToRestaurant` and `dismissUnlinkedBite`.
 */

/**
 * A Bite that names the vendor and is linked to no restaurant, as the owner is
 * shown it: what a guest would see on the Bite's card.
 */
export interface UnlinkedBite {
  id: string;
  name: string;
  place: string;
  userId?: string;
  imagePath?: string;
  rating?: number;
  city?: string;
  country?: string;
  createdAt?: string;
  createdAtTimestamp?: number;
}

export interface ListUnlinkedBitesForRestaurantRequest {
  restaurantId: string;
}

export interface ListUnlinkedBitesForRestaurantResult {
  bites: UnlinkedBite[];
}

/** Links one unlinked Bite to the vendor, or says it is not the vendor's. */
export interface UnlinkedBiteRequest {
  biteId: string;
  restaurantId: string;
}

export interface LinkBiteToRestaurantResult {
  biteId: string;
  restaurantId: string;
  candidateIds: string[];
}

export interface DismissUnlinkedBiteResult {
  biteId: string;
  restaurantId: string;
}
