import {
  DocumentData,
  getFirestore,
  QueryDocumentSnapshot,
} from 'firebase-admin/firestore';
import { CallableRequest } from 'firebase-functions/https';
import { onAppCheck } from '../shared/callable-options';
import { isBiteVisibleTo } from '../shared/utils/bite-listability';
import { namesRestaurant } from '../shared/utils/restaurant-name-match';
import {
  BITE_COLLECTION,
  DISMISSED_BITE_LINKS_COLLECTION,
  requireMobileRestaurant,
} from './mobile-vendor-bites';
import {
  RESTAURANT_COLLECTION,
  parseRequiredString,
  requireRestaurantAuthority,
} from './restaurant-authority';

export interface ListUnlinkedBitesForRestaurantRequest {
  restaurantId: string;
}

/**
 * An unlinked Bite as the owner is shown it: what a guest would see on the
 * Bite's card, and nothing about its author but the id the Bite already
 * carries.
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

export interface ListUnlinkedBitesForRestaurantResult {
  bites: UnlinkedBite[];
}

/** At most this many Bites are offered, newest first. */
export const UNLINKED_BITES_LIMIT = 100;

/** Unlinked Bites are read in pages of this size. */
export const UNLINKED_BITES_PAGE_SIZE = 300;

/**
 * The newest unlinked Bites a single call looks through.
 *
 * Every Bite that names no restaurant has to be read to compare its place
 * with the vendor's name, because no index can answer a fuzzy name. The cap
 * keeps one call's cost bounded however many unlinked Bites BiteTribe holds;
 * a Bite older than the newest {@link UNLINKED_BITES_SCAN_LIMIT} is not found.
 */
export const UNLINKED_BITES_SCAN_LIMIT = 3000;

const BITE_FIELDS = [
  'name',
  'place',
  'userId',
  'imagePath',
  'imageStatus',
  'rating',
  'city',
  'country',
  'createdAt',
  'createdAtTimestamp',
] as const;

const stringOf = (data: DocumentData, field: string): string | undefined =>
  typeof data[field] === 'string' && data[field] !== ''
    ? (data[field] as string)
    : undefined;

const numberOf = (data: DocumentData, field: string): number | undefined =>
  typeof data[field] === 'number' ? (data[field] as number) : undefined;

const toUnlinkedBite = (snapshot: QueryDocumentSnapshot): UnlinkedBite => {
  const data = snapshot.data();
  const optional = {
    userId: stringOf(data, 'userId'),
    imagePath: stringOf(data, 'imagePath'),
    rating: numberOf(data, 'rating'),
    city: stringOf(data, 'city'),
    country: stringOf(data, 'country'),
    createdAt: stringOf(data, 'createdAt'),
    createdAtTimestamp: numberOf(data, 'createdAtTimestamp'),
  };

  return {
    id: snapshot.id,
    name: stringOf(data, 'name') ?? '',
    place: stringOf(data, 'place') ?? '',
    ...Object.fromEntries(
      Object.entries(optional).filter(([, value]) => value !== undefined),
    ),
  };
};

/**
 * The Bites that name a mobile vendor but are linked to no restaurant
 * (GitHub issue #2346), for its owner to link or dismiss on Guest Bites.
 *
 * ## Why it reads the unlinked Bites and not the restaurant candidates
 *
 * The issue named the pending restaurant candidates as the source, provided
 * every unlinked Bite joins one. None but a few do:
 * `createRestaurantCandidateOnBiteCreate` writes a candidate only once five
 * Bites named alike sit within 200 m, and not at all where a verified
 * restaurant of that name stands nearby. A vendor's Bites are spread across a
 * city, so most of them would never reach a candidate. The callable therefore
 * reads the Bites themselves: `restaurantId == ''`, newest first, in pages,
 * keeping those whose place names the vendor by the rule
 * `matchRestaurantBites` applies to a fixed restaurant
 * ({@link namesRestaurant}), wherever they were eaten.
 *
 * Left out: a Bite not visible to guests (`isBiteVisibleTo` with no viewer),
 * and one this restaurant dismissed. A Bite linked to any restaurant is not
 * read at all.
 */
export const listUnlinkedBitesForRestaurantHandler = async (
  request: CallableRequest<ListUnlinkedBitesForRestaurantRequest>,
): Promise<ListUnlinkedBitesForRestaurantResult> => {
  const restaurantId = parseRequiredString(
    request.data?.restaurantId,
    'restaurantId',
  );

  await requireRestaurantAuthority(request, restaurantId);

  const db = getFirestore();
  const restaurantRef = db.collection(RESTAURANT_COLLECTION).doc(restaurantId);
  const [restaurantSnapshot, dismissedSnapshot] = await Promise.all([
    restaurantRef.get(),
    restaurantRef.collection(DISMISSED_BITE_LINKS_COLLECTION).select().get(),
  ]);
  const restaurant = restaurantSnapshot.data();

  requireMobileRestaurant(restaurant);

  const restaurantName =
    typeof restaurant?.['name'] === 'string' ? restaurant['name'] : '';
  const dismissed = new Set(dismissedSnapshot.docs.map(({ id }) => id));
  const bites: UnlinkedBite[] = [];
  let scanned = 0;
  let after: QueryDocumentSnapshot | undefined;

  while (
    bites.length < UNLINKED_BITES_LIMIT &&
    scanned < UNLINKED_BITES_SCAN_LIMIT
  ) {
    let query = db
      .collection(BITE_COLLECTION)
      .where('restaurantId', '==', '')
      .orderBy('createdAtTimestamp', 'desc')
      .select(...BITE_FIELDS)
      .limit(
        Math.min(UNLINKED_BITES_PAGE_SIZE, UNLINKED_BITES_SCAN_LIMIT - scanned),
      );

    if (after) {
      query = query.startAfter(after);
    }

    const page = await query.get();

    for (const snapshot of page.docs) {
      const data = snapshot.data();

      if (
        bites.length < UNLINKED_BITES_LIMIT &&
        !dismissed.has(snapshot.id) &&
        isBiteVisibleTo(data, undefined) &&
        namesRestaurant(stringOf(data, 'place'), restaurantName)
      ) {
        bites.push(toUnlinkedBite(snapshot));
      }
    }

    scanned += page.size;
    after = page.docs[page.docs.length - 1];

    if (page.size < UNLINKED_BITES_PAGE_SIZE) {
      break;
    }
  }

  return { bites };
};

export const listUnlinkedBitesForRestaurant =
  onAppCheck<ListUnlinkedBitesForRestaurantRequest>(
    listUnlinkedBitesForRestaurantHandler,
  );
