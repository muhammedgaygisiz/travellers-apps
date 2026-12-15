import type { Bite, Bucketlist, Geopoint, Spot } from 'model';
import { haversineDistance, spotBites } from 'utils';

/** A spot of a plan, with the owner's Bite there once it was tried. */
export interface PlanSpotItem {
  kind: 'spot';
  key: string;
  spot: Spot;
  /** Kilometres from the device, as `bt-distance` reads it. */
  distance?: string;
  /** The owner's newest Bite at the spot; set once the spot was tried. */
  bite?: Bite;
  tried: boolean;
}

/** A Bite saved to a plan, tried once it was swiped as tried out. */
export interface PlanBiteItem {
  kind: 'bite';
  key: string;
  bite: Bite;
  distance?: string;
  tried: boolean;
}

export type PlanItem = PlanSpotItem | PlanBiteItem;

const distanceTo = (
  from: Geopoint | undefined,
  to: Geopoint | undefined,
): string | undefined =>
  haversineDistance(
    from?.latitude,
    from?.longitude,
    to?.latitude,
    to?.longitude,
  );

const newestFirst = (a: Bite, b: Bite): number =>
  (b.createdAtTimestamp ?? 0) - (a.createdAtTimestamp ?? 0);

/**
 * Open items before tried ones. Each group runs nearest first when the device
 * position is known, and otherwise keeps the order it came in: spots newest
 * first, then the list's Bites.
 */
const byPlanOrder = (a: PlanItem, b: PlanItem): number => {
  if (a.tried !== b.tried) {
    return a.tried ? 1 : -1;
  }

  if (a.distance !== undefined && b.distance !== undefined) {
    return Number(a.distance) - Number(b.distance);
  }

  return 0;
};

/**
 * A plan's items (issue #2503): its spots and its Bites in one list. A spot is
 * tried once one of the owner's Bites stands at it, by the rule `spotBites`
 * shares with a restaurant's Bites; a Bite is tried once it was swiped as
 * tried out.
 */
export const planItemsOf = (
  list: Bucketlist | null | undefined,
  listBites: readonly Bite[],
  ownBites: readonly Bite[],
  position: Geopoint | undefined,
): PlanItem[] => {
  if (!list) {
    return [];
  }

  const triedBiteIds = new Set(
    (list.triedOutBites ?? []).map(({ biteId }) => biteId),
  );

  const spots: PlanItem[] = [...(list.spots ?? [])]
    .sort((a, b) => (b.addedAtTimestamp ?? 0) - (a.addedAtTimestamp ?? 0))
    .map((spot) => {
      const bite = spotBites([...ownBites], spot).sort(newestFirst)[0];

      return {
        kind: 'spot',
        key: `spot:${spot.placeId}`,
        spot,
        distance: distanceTo(position, spot.position),
        bite,
        tried: !!bite,
      };
    });

  const bites: PlanItem[] = listBites
    .filter(({ id }) => list.biteIds?.includes(id))
    .map((bite) => {
      const distance = distanceTo(position, bite.position);

      // The Bites are read without the store's metadata, so the card, in the
      // list and in the map's panel, gets its distance from here.
      return {
        kind: 'bite',
        key: `bite:${bite.id}`,
        bite: { ...bite, distance: bite.distance ?? distance },
        distance,
        tried: triedBiteIds.has(bite.id),
      };
    });

  return [...spots, ...bites].sort(byPlanOrder);
};

/** How many of the items are spots already tried. */
export const triedSpotCount = (items: readonly PlanItem[]): number =>
  items.filter((item) => item.kind === 'spot' && item.tried).length;
