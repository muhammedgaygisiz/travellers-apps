import type { Geopoint } from './geopoint';
import type { Bite } from './bite';
import type { Link } from './link';
import type { DaySchedule } from './opening-hours';
import type { Address } from './address';
import type { TableOrderingSettings } from './table-ordering';
import type { RestaurantDietaryStatement } from './dietary-label';
import type { DietaryStrike } from './dietary-removal';

/**
 * What an operator's assignment can have made of a restaurant.
 *
 * A missing value means `unclaimed`: the fields are optional so every document
 * written before issue #1074 stays valid.
 *
 * `revoked` is kept apart from `unclaimed` because "it was taken away" and
 * "nobody ever held it" are different answers, and only the first one is a
 * decision somebody made.
 *
 * `pending` and `disputed` were removed with the review queue in issue #1077.
 * They existed only for the self-service claim flow of #1076, which is closed
 * as not planned: an operator assigns a restaurant directly, so nothing queues
 * and two accounts cannot both be waiting on one restaurant.
 */
export type RestaurantClaimStatus = 'unclaimed' | 'claimed' | 'revoked';

/**
 * What a restaurant says about its premises (GitHub issue #1830).
 *
 * Every field has three states: `true` is yes, `false` is no, and an absent
 * field means the restaurant has not said. Absent is never read as no - a
 * guest deciding where they can go to the toilet without being challenged is
 * owed the difference between "they told us no" and "nobody asked".
 *
 * Only the account holding the restaurant states these. A facility a guest
 * could flag would be unverifiable, and a flag like this one could be used to
 * target a venue.
 */
export interface RestaurantFacilities {
  genderNeutralRestroom?: boolean;
}

/**
 * The kind of venue a restaurant is, as the restaurant states it (GitHub issue
 * #2131). Not its cuisine: Italian or Thai stays derived from the tags on its
 * Bites. The list is fixed and recorded on the Restaurant domain page, and the
 * order here is the order the business app offers them in. `food-truck` joined
 * it with the mobile flag (GitHub issue #2341).
 */
export const RESTAURANT_CATEGORIES = [
  'restaurant',
  'fine-dining',
  'cafe',
  'bar',
  'pub',
  'bakery',
  'dessert',
  'street-food',
  'food-truck',
  'fast-food',
  'food-hall',
] as const;

export type RestaurantCategory = (typeof RESTAURANT_CATEGORIES)[number];

/** A hybrid such as a café that is also a bakery states both, and no more. */
export const MAX_RESTAURANT_CATEGORIES = 2;

export const isRestaurantCategory = (
  value: unknown,
): value is RestaurantCategory =>
  (RESTAURANT_CATEGORIES as readonly unknown[]).includes(value);

/**
 * The categories a restaurant states, as every reader should see them: known
 * values only, no repeats, at most `MAX_RESTAURANT_CATEGORIES`. An absent or
 * empty field is a restaurant that has not said, and reads as an empty list.
 */
export const restaurantCategoriesOf = (
  restaurant: Pick<Restaurant, 'categories'> | undefined,
): RestaurantCategory[] =>
  [
    ...new Set((restaurant?.categories ?? []).filter(isRestaurantCategory)),
  ].slice(0, MAX_RESTAURANT_CATEGORIES);

/**
 * How a mobile vendor's current position was set (GitHub issue #2341): by hand
 * in the business app, or tracked from the owner's phone.
 */
export type CurrentPositionMode = 'manual' | 'tracked';

/** A tracked position is stale this long after the device last reported. */
export const TRACKED_POSITION_STALE_AFTER_MS = 15 * 60 * 1000;

/**
 * No current position lives longer than this after it was set; the Firestore
 * rules refuse a `staleAtTimestamp` further out (GitHub issue #2341).
 */
export const MAX_CURRENT_POSITION_LIFETIME_MS = 24 * 60 * 60 * 1000;

/**
 * Where a mobile vendor is right now, on top of its fixed `position` (GitHub
 * issue #2341). Only an account holding the restaurant writes it.
 *
 * The writer computes `staleAtTimestamp`, which is what puts "end of the day"
 * in the owner's own time zone. Past it the position means "location unknown
 * right now"; read it through `currentPositionOf`, which says so.
 */
export interface RestaurantCurrentPosition {
  latitude: number;
  longitude: number;
  mode: CurrentPositionMode;
  setAtTimestamp: number;
  staleAtTimestamp: number;
}

/**
 * When a position set by hand at `setAt` goes stale: the end of that day in the
 * time zone of the device that sets it, which is the owner's.
 */
export const manualPositionStaleAt = (setAt: Date): number =>
  new Date(
    setAt.getFullYear(),
    setAt.getMonth(),
    setAt.getDate() + 1,
  ).getTime();

/** When a position tracked at `setAtTimestamp` goes stale. */
export const trackedPositionStaleAt = (setAtTimestamp: number): number =>
  setAtTimestamp + TRACKED_POSITION_STALE_AFTER_MS;

/**
 * A current position as it was written at `setAt`, with its stale time
 * computed for its `mode`.
 */
export const currentPositionAt = (
  position: { latitude: number; longitude: number },
  mode: CurrentPositionMode,
  setAt: Date,
): RestaurantCurrentPosition => ({
  latitude: position.latitude,
  longitude: position.longitude,
  mode,
  setAtTimestamp: setAt.getTime(),
  staleAtTimestamp:
    mode === 'manual'
      ? manualPositionStaleAt(setAt)
      : trackedPositionStaleAt(setAt.getTime()),
});

const isCoordinate = (value: unknown, limit: number): value is number =>
  typeof value === 'number' &&
  Number.isFinite(value) &&
  Math.abs(value) <= limit;

/**
 * Where a mobile vendor is right now, as every reader should see it, or
 * `undefined` for "location unknown right now" (GitHub issue #2341): the
 * restaurant is not mobile, has no usable current position, or the position is
 * past its `staleAtTimestamp`. A stale time beyond the 24-hour bound the rules
 * set is held to that bound.
 */
export const currentPositionOf = (
  restaurant: Pick<Restaurant, 'mobile' | 'currentPosition'> | undefined,
  now: number = Date.now(),
): RestaurantCurrentPosition | undefined => {
  const current = restaurant?.mobile ? restaurant.currentPosition : undefined;

  if (
    !current ||
    !isCoordinate(current.latitude, 90) ||
    !isCoordinate(current.longitude, 180) ||
    (current.mode !== 'manual' && current.mode !== 'tracked') ||
    !Number.isFinite(current.setAtTimestamp) ||
    !Number.isFinite(current.staleAtTimestamp)
  ) {
    return undefined;
  }

  const staleAt = Math.min(
    current.staleAtTimestamp,
    current.setAtTimestamp + MAX_CURRENT_POSITION_LIFETIME_MS,
  );

  return now < staleAt ? current : undefined;
};

export interface Restaurant {
  id: string;
  name: string;
  distance?: string;
  image?: string;
  imagePath?: string;
  /**
   * Where a photo being uploaded has got to (GitHub issues #2126 and #2141),
   * the way `Bite.imageStatus` and `PublicUser.photoStatus` work. `imagePath`
   * keeps the previous photo until the image check passes the new one, and
   * keeps it when the check refuses it. Only `setRestaurantImagePathOnUpload`
   * writes `uploaded` and `refused`. Absent on a restaurant whose photo came
   * from candidate verification, and absent reads as settled.
   */
  imageStatus?: 'pending' | 'uploaded' | 'failed' | 'refused';
  /**
   * Why the image check refused the latest photo, present only while
   * `imageStatus` is `refused` (GitHub issue #2141).
   */
  imageRefusalCategory?: string;
  imageUploadStartedAtTimestamp?: number;
  /**
   * When the backend checks the photo again, in milliseconds since the epoch,
   * while its last image check could not run (GitHub issue #2142). Present
   * only while the photo waits; the client reads it as a photo still being
   * checked rather than an upload that stalled. Written by the backend alone.
   */
  imageCheckNextAt?: number;
  position: Geopoint;
  /**
   * The geohash of `position`, kept in step by the `keepRestaurantGeohash`
   * trigger, so Create Bite can find restaurants near a guest by range
   * (GitHub issue #2308). Never written by the apps.
   */
  geohash?: string;
  address?: Address;

  /**
   * A venue that moves, such as a food truck or a bicycle vendor (GitHub issue
   * #2341). It keeps its fixed `position` and `address`, and says where it is
   * now in {@link currentPosition}. Absent reads as not mobile. Written only by
   * an account holding the restaurant.
   */
  mobile?: boolean;
  /**
   * Where a mobile vendor is right now (GitHub issue #2341). Read it through
   * `currentPositionOf`, which reads a stale one as unknown. Written only by an
   * account holding the restaurant.
   */
  currentPosition?: RestaurantCurrentPosition;
  /**
   * The geohash of {@link currentPosition}, kept by the `keepRestaurantGeohash`
   * trigger beside `geohash` so nearby reads find a vendor where it is now
   * (GitHub issue #2341). Present only while the restaurant is mobile with a
   * usable current position; a reader still checks `currentPositionOf`, since
   * the geohash outlives the position going stale. Never written by the apps.
   */
  currentGeohash?: string;

  menuId?: string;
  /**
   * When an account holding the restaurant last saved its menu in the
   * business app (GitHub issue #2126). A menu verified from Bite evidence is a
   * draft - one item per dish at the average reported price - and this is what
   * says somebody who runs the restaurant has gone through it. Written only by
   * the business menu editor, never by an operator's save.
   */
  menuReviewedAt?: string;
  menuReviewedAtTimestamp?: number;

  unsaved?: boolean;
  restaurantCandidateId?: string;
  biteIds?: string[];
  bites?: Bite[];

  /**
   * Every account holding the restaurant, up to ten, absent while it is
   * unowned (epic #1614). Written only by `assignRestaurantOwner` and
   * `revokeRestaurantOwner`; the Firestore rules lock it against clients.
   */
  ownerUserIds?: string[];
  claimStatus?: RestaurantClaimStatus;
  /** When the current assignment was granted; deleted when it is revoked. */
  claimedAt?: string;
  claimedAtTimestamp?: number;

  socialMediaLinks?: Link[];
  description?: string;
  openingHours?: DaySchedule[];

  /**
   * How the restaurant offers ordering from the table (GitHub issue #1100).
   *
   * Absent on every restaurant that has never been asked, and absent reads as
   * off, so a scanned QR code at a restaurant which never opted in is refused
   * rather than starting an order nobody is watching for.
   *
   * A nested object rather than three fields, because the three are written
   * together by one surface and read together by one caller, and because
   * `openingHours` above has no time zone of its own - the zone belongs to
   * whoever has to evaluate the schedule, which is this.
   */
  tableOrdering?: TableOrderingSettings;

  /**
   * The restaurant's facilities, as the restaurant states them (GitHub issue
   * #1830). A nested object so that the next facility is a new field here
   * rather than a new top-level key - the reasoning `tableOrdering` gives.
   */
  facilities?: RestaurantFacilities;

  /**
   * What kind of venue this is, as the restaurant states it (GitHub issue
   * #2131): one or two of `RESTAURANT_CATEGORIES`. Absent is a restaurant that
   * has not said, and is never shown as a category. Read it through
   * `restaurantCategoriesOf`, which drops anything the list does not know.
   */
  categories?: RestaurantCategory[];

  /**
   * What the restaurant says about its whole kitchen (GitHub issue #2194):
   * any of `RESTAURANT_DIETARY_STATEMENTS`. Absent is a restaurant that has
   * not said. Read it through `restaurantDietaryStatementsOf`.
   *
   * Written only by the `saveRestaurantDietaryStatements` callable, together
   * with {@link crossContaminationNote}, so the note is checked before another
   * account can read it (`RD-UR-11`); the rules refuse a client write of both.
   */
  dietaryStatements?: RestaurantDietaryStatement[];

  /**
   * The restaurant's own words on cross-contamination - a shared fryer, nuts
   * in the kitchen (GitHub issue #2194). Free text, so it goes through the
   * content check; absent when the restaurant has written none.
   */
  crossContaminationNote?: string;

  /**
   * How many guests follow the restaurant (GitHub issue #2132). Kept by the
   * backend alone; the rules refuse it from every client.
   */
  followersCount?: number;

  /**
   * Each of the restaurant's labels removed after diner reports (GitHub issue
   * #2198). Kept by the backend alone. At `DIETARY_STRIKE_LIMIT` within
   * `DIETARY_STRIKE_PERIOD_DAYS` the restaurant's new labels wait for an
   * operator (`R-8`).
   */
  dietaryStrikes?: DietaryStrike[];
  createdAt?: string;
  createdAtTimestamp?: number;
  updatedAt?: string;
  updatedAtTimestamp?: number;
}
