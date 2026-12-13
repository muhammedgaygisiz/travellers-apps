import { getAuth } from 'firebase-admin/auth';
import {
  DocumentData,
  Firestore,
  getFirestore,
} from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/https';
import { distanceBetween, geohashQueryBounds, Geopoint } from 'geofire-common';
import { onAppCheck } from '../shared/callable-options';
import { requireMember } from '../shared/roles';
import { isListableBite } from '../shared/utils/bite-listability';
import { loadBlockedUids } from '../shared/utils/user-blocks';
import { readFollowUpConfig } from './new-user-follow-up-picks';
import { isSuggestableProfile, toHttpsUrl, toText } from './suggestable-person';

/**
 * People a user could follow (GitHub issue #1708).
 *
 * A new account starts with an empty Following list and nothing that points
 * at anyone worth following. This answers with a handful of people who post,
 * ranked by how close their Bites are, then by hand, then by how much they
 * post. The rule is owned by `UC - Manage Profile And Social Graph`.
 *
 * Issue #2473 widens the first tier: a member who already follows everyone
 * posting nearby is offered the people posting a little farther away before
 * the hand-picked and most active accounts.
 */

/** How many people one answer carries, at most. */
export const MAX_SUGGESTIONS = 5;

/**
 * How recently a person must have opened the app to be suggested.
 *
 * A follow pays off as a push when the followed person posts, so somebody who
 * stopped using the app is a follow that never sends anything.
 */
export const ACTIVE_WITHIN_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * The same horizon as the nearby feed in `load-bites-by-location.ts`, so
 * "posts near you" means the Bites the user would see sorted by distance.
 */
export const NEARBY_RADIUS_IN_M = 10 * 1000;

/**
 * The rings the first tier searches, inside-out (issue #2473). A wider ring is
 * read only while the narrower ones left fewer than {@link MAX_SUGGESTIONS}
 * eligible people, so a member in a busy city costs one ring as before.
 */
export const SEARCH_RADII_IN_M = [
  NEARBY_RADIUS_IN_M,
  50 * 1000,
  250 * 1000,
  1000 * 1000,
];

/**
 * The most Bites one geohash range of a ring wider than the nearby one reads.
 * A 1,000 km ring spans whole countries; the cap keeps its cost bounded, at
 * the price of possibly missing a creator in a very dense range, who is then
 * found by a later tier or a later call.
 */
export const RING_READ_LIMIT = 500;

/**
 * How many of the most prolific accounts the last tier reads. The ranking is a
 * single-field order, so it needs no composite index; private and inactive
 * accounts are filtered afterwards, which is why it reads more than it keeps.
 */
const ACTIVE_CANDIDATE_LIMIT = 50;

/**
 * How many eligible people are checked against Firebase Auth before the answer
 * is cut to {@link MAX_SUGGESTIONS}, so a blocked account near the top does not
 * leave the list short.
 */
const AUTH_CHECK_LIMIT = MAX_SUGGESTIONS * 2;

export type SuggestionReason = 'nearby' | 'farther' | 'curated' | 'active';

export interface FollowSuggestion {
  userId: string;
  displayName: string;
  photoUrl?: string;
  biteCount: number;
  reason: SuggestionReason;
  /** For `farther` only: the nearest of their Bites, in whole kilometres. */
  distanceInKm?: number;
}

interface RingCreator {
  userId: string;
  nearestInM: number;
}

interface SuggestPeopleToFollowRequest {
  latitude?: unknown;
  longitude?: unknown;
}

const isValidCoordinate = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const biteCountOf = (data: DocumentData | undefined): number =>
  typeof data?.['biteCount'] === 'number' ? data['biteCount'] : 0;

/**
 * Whether one profile may be suggested at all, before anything about the
 * viewer is known: public with a name, at least one Bite, and seen recently.
 */
export const isEligibleSuggestion = (
  data: DocumentData | undefined,
  now: number,
): boolean => {
  const lastSeen = data?.['lastSeenTimestamp'];

  return (
    isSuggestableProfile(data) &&
    biteCountOf(data) >= 1 &&
    typeof lastSeen === 'number' &&
    lastSeen >= now - ACTIVE_WITHIN_MS
  );
};

/**
 * Creators of listable Bites within `radiusInM` of the position, the one with
 * the most Bites there first, each with the distance to their nearest one. A
 * Bite without a creator is a deleted account's and names nobody.
 */
const creatorsWithin = async (
  db: Firestore,
  center: Geopoint,
  radiusInM: number,
): Promise<RingCreator[]> => {
  const bounds = geohashQueryBounds(center, radiusInM);
  const snapshots = await Promise.all(
    bounds.map(([start, end]) => {
      const range = db
        .collection('bites')
        .where('geohash', '>=', start)
        .where('geohash', '<=', end)
        .orderBy('geohash', 'asc');

      // The nearby ring reads in full, as it always has.
      return (
        radiusInM > NEARBY_RADIUS_IN_M ? range.limit(RING_READ_LIMIT) : range
      ).get();
    }),
  );

  const creators = new Map<string, { count: number; nearestInM: number }>();

  snapshots
    .flatMap((snapshot) => snapshot.docs)
    .map((doc) => doc.data())
    .forEach((bite) => {
      const position = bite['position'];

      if (
        !isListableBite(bite) ||
        typeof bite['userId'] !== 'string' ||
        !isValidCoordinate(position?.latitude) ||
        !isValidCoordinate(position?.longitude)
      ) {
        return;
      }

      const distanceInM =
        distanceBetween([position.latitude, position.longitude], center) * 1000;

      if (distanceInM > radiusInM) {
        return;
      }

      const userId = bite['userId'] as string;
      const known = creators.get(userId);

      creators.set(userId, {
        count: (known?.count ?? 0) + 1,
        nearestInM: Math.min(known?.nearestInM ?? Infinity, distanceInM),
      });
    });

  return [...creators.entries()]
    .sort((left, right) => right[1].count - left[1].count)
    .map(([userId, { nearestInM }]) => ({ userId, nearestInM }));
};

const readProfiles = async (
  db: Firestore,
  userIds: string[],
): Promise<Map<string, DocumentData | undefined>> => {
  if (userIds.length === 0) {
    return new Map();
  }

  const snapshots = await db.getAll(
    ...userIds.map((userId) => db.doc(`users/${userId}`)),
  );

  return new Map(
    snapshots.map((snapshot) => [
      snapshot.id,
      snapshot.exists ? snapshot.data() : undefined,
    ]),
  );
};

/**
 * Drops accounts Firebase Auth no longer has or has blocked. A blocked account
 * keeps its public profile document, and suggesting it to a newcomer would
 * advertise exactly the account an operator took out.
 */
const keepEnabledAccounts = async (
  suggestions: FollowSuggestion[],
): Promise<FollowSuggestion[]> => {
  if (suggestions.length === 0) {
    return suggestions;
  }

  const { users } = await getAuth().getUsers(
    suggestions.map(({ userId }) => ({ uid: userId })),
  );
  const enabled = new Set(
    users.filter((user) => !user.disabled).map((user) => user.uid),
  );

  return suggestions.filter(({ userId }) => enabled.has(userId));
};

export const suggestPeopleToFollowFor = async (
  db: Firestore,
  viewerUid: string,
  center: Geopoint | undefined,
  now: number,
): Promise<FollowSuggestion[]> => {
  const [followingSnapshot, blockedUids, config, activeSnapshot] =
    await Promise.all([
      db.collection(`users/${viewerUid}/following`).get(),
      loadBlockedUids(db, viewerUid),
      readFollowUpConfig(db),
      db
        .collection('users')
        .orderBy('biteCount', 'desc')
        .limit(ACTIVE_CANDIDATE_LIMIT)
        .get(),
    ]);

  // Nobody the viewer blocked either (GitHub issue #1609): a blocked
  // account appears to the blocker nowhere, and a suggestion to follow it
  // would be the opposite of the boundary they set.
  const excluded = new Set([
    viewerUid,
    ...followingSnapshot.docs.map((doc) => doc.id),
    ...blockedUids,
  ]);

  const activeProfiles = new Map<string, DocumentData>(
    activeSnapshot.docs.map((doc) => [doc.id, doc.data()]),
  );
  const readBack = new Map<string, DocumentData | undefined>();
  const readMissing = async (userIds: string[]): Promise<void> => {
    const unread = [...new Set(userIds)].filter(
      (userId) =>
        !excluded.has(userId) &&
        !activeProfiles.has(userId) &&
        !readBack.has(userId),
    );

    (await readProfiles(db, unread)).forEach((profile, userId) =>
      readBack.set(userId, profile),
    );
  };
  const profileOf = (userId: string): DocumentData | undefined =>
    activeProfiles.get(userId) ?? readBack.get(userId);

  const seen = new Set<string>();
  const candidates: FollowSuggestion[] = [];

  /** Adds the people of one tier, in order, until the list is long enough. */
  const take = (
    userIds: string[],
    reasonOf: (
      userId: string,
    ) => Pick<FollowSuggestion, 'reason' | 'distanceInKm'>,
  ): void => {
    for (const userId of userIds) {
      if (candidates.length >= AUTH_CHECK_LIMIT) {
        return;
      }

      if (excluded.has(userId) || seen.has(userId)) {
        continue;
      }

      seen.add(userId);

      const profile = profileOf(userId);

      if (!isEligibleSuggestion(profile, now)) {
        continue;
      }

      const photoUrl = toHttpsUrl(profile?.['photoUrl']);

      candidates.push({
        userId,
        displayName: toText(profile?.['displayName']) as string,
        ...(photoUrl ? { photoUrl } : {}),
        biteCount: biteCountOf(profile),
        ...reasonOf(userId),
      });
    }
  };

  if (center) {
    for (const radiusInM of SEARCH_RADII_IN_M) {
      if (candidates.length >= MAX_SUGGESTIONS) {
        break;
      }

      const ring = await creatorsWithin(db, center, radiusInM);
      const nearestOf = new Map(
        ring.map(({ userId, nearestInM }) => [userId, nearestInM]),
      );

      await readMissing(ring.map(({ userId }) => userId));
      take([...nearestOf.keys()], (userId) => {
        const nearestInM = nearestOf.get(userId) as number;

        return nearestInM <= NEARBY_RADIUS_IN_M
          ? { reason: 'nearby' }
          : {
              reason: 'farther',
              distanceInKm: Math.round(nearestInM / 1000),
            };
      });
    }
  }

  await readMissing(config.userIds);
  take(config.userIds, () => ({ reason: 'curated' }));
  take([...activeProfiles.keys()], () => ({ reason: 'active' }));

  return (await keepEnabledAccounts(candidates)).slice(0, MAX_SUGGESTIONS);
};

export const suggestPeopleToFollow = onAppCheck<SuggestPeopleToFollowRequest>(
  async (request) => {
    requireMember(request, 'You must be signed in to get suggestions.');

    const { latitude, longitude } = request.data ?? {};
    const hasPosition = latitude !== undefined || longitude !== undefined;

    if (
      hasPosition &&
      (!isValidCoordinate(latitude) || !isValidCoordinate(longitude))
    ) {
      throw new HttpsError(
        'invalid-argument',
        'latitude and longitude must both be numbers when given.',
      );
    }

    return suggestPeopleToFollowFor(
      getFirestore(),
      request.auth.uid,
      hasPosition ? [latitude as number, longitude as number] : undefined,
      Date.now(),
    );
  },
);
