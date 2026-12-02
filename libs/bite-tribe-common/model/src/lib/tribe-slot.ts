import type { Bite } from './bite';
import type { Geopoint } from './geopoint';

/**
 * The tribe slot on home (GitHub issue #2388, epic #2384): what the people a
 * member follows have eaten, in the place the follow suggestions card held.
 *
 * The slot is always there and changes density instead of coming and going
 * with every post, because networks are small and people do not post daily.
 * Which of its four states it is in is decided here, from the member's
 * timeline, the position the home feed already holds, and the member's
 * `tribeSeenAt`, so the rule has one home that the store service and its
 * tests share.
 */

/**
 * How near a Bite must be to count as nearby, in metres. The same radius as
 * `NEARBY_RADIUS_IN_M` in `suggest-people-to-follow.ts`, which the Functions
 * project repeats because it cannot reach a library.
 */
export const TRIBE_NEARBY_RADIUS_IN_M = 10 * 1000;

/** The most Bites the rail shows. */
export const TRIBE_RAIL_MAX_BITES = 10;

/** Under this many Bites, the rail ends with a card offering people to follow. */
export const TRIBE_RAIL_FEW_BITES = 3;

/** The most author avatars the one-line nearby state shows. */
export const TRIBE_NEARBY_MAX_AUTHORS = 3;

export type TribeSlotState = 'rail' | 'nearby' | 'far' | 'empty';

/**
 * A timeline Bite's author, as far as the slot can name them. A private
 * account's profile is not readable by its followers, so the name and photo
 * may be missing and the slot says "someone from your tribe" instead.
 */
export interface TribeSlotAuthor {
  userId: string;
  displayName?: string;
  photoUrl?: string;
}

export interface TribeSlotBite {
  bite: Bite;
  author: TribeSlotAuthor;
  distanceInM: number;
  /** Created after the member's `tribeSeenAt`, or there is none yet. */
  isNew: boolean;
}

export type TribeSlot =
  /** 1. Something new nearby: a rail of nearby Bites, nearest first. */
  | {
      state: 'rail';
      /** How many nearby Bites are new, whether or not the rail holds them all. */
      newCount: number;
      bites: TribeSlotBite[];
    }
  /** 2. Nothing new, tribe nearby: one line with the count and a few faces. */
  | { state: 'nearby'; count: number; authors: TribeSlotAuthor[] }
  /** 3. Tribe only far away, or no position: the most recent Bite, in a line. */
  | { state: 'far'; bite: Bite; author: TribeSlotAuthor }
  /** 4. No timeline Bite: the follow suggestions card, as before the slot. */
  | { state: 'empty' };

export interface DecideTribeSlotParams {
  /** The member's timeline Bites, already filtered to what they may see. */
  bites: readonly Bite[];
  /** The position the feed holds; none skips the two nearby states. */
  position?: Pick<Geopoint, 'latitude' | 'longitude'> | null;
  /** ISO 8601, `tribeSeenAt` as read at this home load. */
  seenAt?: string | null;
  /** The authors known so far, by uid. A missing one is named by uid alone. */
  authors?: ReadonlyMap<string, TribeSlotAuthor>;
}

const EARTH_RADIUS_IN_M = 6371000;

const toRad = (degrees: number): number => (degrees * Math.PI) / 180;

const distanceInM = (
  from: Pick<Geopoint, 'latitude' | 'longitude'>,
  bite: Bite,
): number | undefined => {
  const latitude = bite.position?.latitude;
  const longitude = bite.position?.longitude;

  if (typeof latitude !== 'number' || typeof longitude !== 'number') {
    return undefined;
  }

  const dLat = toRad(latitude - from.latitude);
  const dLon = toRad(longitude - from.longitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from.latitude)) *
      Math.cos(toRad(latitude)) *
      Math.sin(dLon / 2) ** 2;

  return EARTH_RADIUS_IN_M * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

/** When a Bite was created, in milliseconds, or undefined if it never said. */
export const biteCreatedAtMs = (bite: Bite): number | undefined => {
  if (typeof bite.createdAtTimestamp === 'number') {
    return bite.createdAtTimestamp;
  }

  const parsed = bite.createdAt ? Date.parse(bite.createdAt) : Number.NaN;

  return Number.isNaN(parsed) ? undefined : parsed;
};

const isNewSince = (bite: Bite, seenAtMs: number | undefined): boolean => {
  if (seenAtMs === undefined) {
    return true;
  }

  const createdAt = biteCreatedAtMs(bite);

  return createdAt !== undefined && createdAt > seenAtMs;
};

const authorOf = (
  bite: Bite,
  authors: ReadonlyMap<string, TribeSlotAuthor> | undefined,
): TribeSlotAuthor => {
  const userId = bite.userId ?? '';

  return authors?.get(userId) ?? { userId };
};

/** The slot's state for one member, from the inputs the issue names. */
export const decideTribeSlot = ({
  bites,
  position,
  seenAt,
  authors,
}: DecideTribeSlotParams): TribeSlot => {
  if (bites.length === 0) {
    return { state: 'empty' };
  }

  const parsedSeenAt = seenAt ? Date.parse(seenAt) : Number.NaN;
  const seenAtMs = Number.isNaN(parsedSeenAt) ? undefined : parsedSeenAt;

  const nearby: TribeSlotBite[] = position
    ? bites
        .map((bite) => ({ bite, distance: distanceInM(position, bite) }))
        .filter(
          (entry): entry is { bite: Bite; distance: number } =>
            entry.distance !== undefined &&
            entry.distance <= TRIBE_NEARBY_RADIUS_IN_M,
        )
        .sort((a, b) => a.distance - b.distance)
        .map(({ bite, distance }) => ({
          bite,
          author: authorOf(bite, authors),
          distanceInM: distance,
          isNew: isNewSince(bite, seenAtMs),
        }))
    : [];

  const newCount = nearby.filter(({ isNew }) => isNew).length;

  if (newCount > 0) {
    return {
      state: 'rail',
      newCount,
      bites: nearby.slice(0, TRIBE_RAIL_MAX_BITES),
    };
  }

  if (nearby.length > 0) {
    const authorIds = [
      ...new Set(nearby.map(({ author }) => author.userId)),
    ].slice(0, TRIBE_NEARBY_MAX_AUTHORS);

    return {
      state: 'nearby',
      count: nearby.length,
      authors: authorIds.map((userId) => authors?.get(userId) ?? { userId }),
    };
  }

  const latest = [...bites].sort(
    (a, b) => (biteCreatedAtMs(b) ?? 0) - (biteCreatedAtMs(a) ?? 0),
  )[0];

  return { state: 'far', bite: latest, author: authorOf(latest, authors) };
};

/** The uids a slot names, so their profiles can be read once. */
export const tribeSlotAuthorIds = (slot: TribeSlot): string[] => {
  switch (slot.state) {
    case 'rail':
      return [...new Set(slot.bites.map(({ author }) => author.userId))];
    case 'nearby':
      return slot.authors.map(({ userId }) => userId);
    case 'far':
      return [slot.author.userId];
    case 'empty':
      return [];
  }
};
