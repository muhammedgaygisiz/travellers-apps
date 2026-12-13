import type { Bite } from './bite';
import type { Geopoint } from './geopoint';
import type { TimelineBite } from './timeline';

/**
 * The tribe slot on home (GitHub issue #2388, epic #2384): what the people a
 * member follows have eaten, in the place the follow suggestions card held.
 *
 * The slot is always there and changes density instead of coming and going
 * with every post, because networks are small and people do not post daily.
 * Which of its four states it is in is decided here, from the member's
 * timeline with what they opened, the position the home feed already holds,
 * and the time now, so the rule has one home that the store service and its
 * tests share. The rail is GitHub issue #2470's: the tribe's Bites of the last
 * 24 hours until they are opened, wherever they were eaten.
 */

/**
 * How near a Bite must be to count as nearby, in metres. The same radius as
 * `NEARBY_RADIUS_IN_M` in `suggest-people-to-follow.ts`, which the Functions
 * project repeats because it cannot reach a library.
 */
export const TRIBE_NEARBY_RADIUS_IN_M = 10 * 1000;

/** The most Bites the rail shows. */
export const TRIBE_RAIL_MAX_BITES = 10;

/** How long a Bite stays in the rail after it was posted. */
export const TRIBE_RAIL_WINDOW_MS = 24 * 60 * 60 * 1000;

/** How long a rail Bite carries its `New` badge after it was posted. */
export const TRIBE_NEW_BADGE_MS = 2 * 60 * 60 * 1000;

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
  /** Metres, when within {@link TRIBE_NEARBY_RADIUS_IN_M}; else its place is shown. */
  distanceInM?: number;
  /** How long ago it was posted, in milliseconds. */
  ageMs: number;
  /** Posted less than {@link TRIBE_NEW_BADGE_MS} ago. */
  isNew: boolean;
  /** The share of its {@link TRIBE_RAIL_WINDOW_MS} still left, from 1 to 0. */
  timeLeft: number;
}

export type TribeSlot =
  /** 1. Unopened Bites of the last 24 hours, from anywhere, newest first. */
  | {
      state: 'rail';
      /** How many Bites qualify, whether or not the rail holds them all. */
      newCount: number;
      bites: TribeSlotBite[];
    }
  /** 2. Nothing unopened, tribe nearby: one line with the count and faces. */
  | { state: 'nearby'; count: number; authors: TribeSlotAuthor[] }
  /** 3. Tribe only far away, or no position: the most recent Bite, in a line. */
  | { state: 'far'; bite: Bite; author: TribeSlotAuthor }
  /** 4. No timeline Bite: the follow suggestions card, as before the slot. */
  | { state: 'empty' };

export interface DecideTribeSlotParams {
  /** The member's timeline, already filtered to what they may see. */
  bites: readonly TimelineBite[];
  /** The position the feed holds; none skips the distances and nearby line. */
  position?: Pick<Geopoint, 'latitude' | 'longitude'> | null;
  /** Milliseconds since the epoch: what "the last 24 hours" is counted from. */
  now: number;
  /** Bites opened since the timeline was read, on top of its `viewedAt`. */
  viewedIds?: ReadonlySet<string>;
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
  now,
  viewedIds,
  authors,
}: DecideTribeSlotParams): TribeSlot => {
  if (bites.length === 0) {
    return { state: 'empty' };
  }

  const nearbyDistance = (bite: Bite): number | undefined => {
    const distance = position ? distanceInM(position, bite) : undefined;

    return distance !== undefined && distance <= TRIBE_NEARBY_RADIUS_IN_M
      ? distance
      : undefined;
  };

  const fresh = bites
    .filter(({ bite, viewedAt }) => !viewedAt && !viewedIds?.has(bite.id))
    .map(({ bite }) => ({ bite, createdAt: biteCreatedAtMs(bite) }))
    .filter(
      (entry): entry is { bite: Bite; createdAt: number } =>
        entry.createdAt !== undefined &&
        now - entry.createdAt < TRIBE_RAIL_WINDOW_MS,
    )
    .sort((a, b) => b.createdAt - a.createdAt)
    .map(({ bite, createdAt }): TribeSlotBite => {
      const ageMs = Math.max(0, now - createdAt);
      const distance = nearbyDistance(bite);

      return {
        bite,
        author: authorOf(bite, authors),
        ...(distance !== undefined ? { distanceInM: distance } : {}),
        ageMs,
        isNew: ageMs < TRIBE_NEW_BADGE_MS,
        timeLeft: Math.max(0, 1 - ageMs / TRIBE_RAIL_WINDOW_MS),
      };
    });

  if (fresh.length > 0) {
    return {
      state: 'rail',
      newCount: fresh.length,
      bites: fresh.slice(0, TRIBE_RAIL_MAX_BITES),
    };
  }

  const nearby = bites
    .map(({ bite }) => ({ bite, distance: nearbyDistance(bite) }))
    .filter(
      (entry): entry is { bite: Bite; distance: number } =>
        entry.distance !== undefined,
    )
    .sort((a, b) => a.distance - b.distance);

  if (nearby.length > 0) {
    const authorIds = [
      ...new Set(nearby.map(({ bite }) => bite.userId ?? '')),
    ].slice(0, TRIBE_NEARBY_MAX_AUTHORS);

    return {
      state: 'nearby',
      count: nearby.length,
      authors: authorIds.map((userId) => authors?.get(userId) ?? { userId }),
    };
  }

  const latest = bites
    .map(({ bite }) => bite)
    .sort((a, b) => (biteCreatedAtMs(b) ?? 0) - (biteCreatedAtMs(a) ?? 0))[0];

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
