import type { Bite } from './bite';
import { isListableBite } from './bite-listability';
import { biteCreatedAtMs } from './tribe-slot';

/**
 * What the year-end recap says, without a screen (GitHub issue #2537, epic
 * #2536): the member's own figures, the foodie type and the dates on which the
 * recap is open. `UC - Look Back On A Year In Bites` specifies it.
 *
 * Everything here is calculated on the device from the member's own Bites each
 * time the recap opens, and nothing of it is stored.
 */

/**
 * `/meta/yearRecap`: the tribe's totals of one year and when its recap is
 * open. Written by `updateYearRecap` alone; it holds counts, never a name or
 * an id.
 */
export interface YearRecapTotals {
  year: number;
  opensAtTimestamp: number;
  /** The first moment the recap is closed again. */
  closesAtTimestamp: number;
  biteCount: number;
  countryCount: number;
  cityCount: number;
  updatedAtTimestamp: number;
}

export const isYearRecapOpen = (
  totals: Pick<YearRecapTotals, 'opensAtTimestamp' | 'closesAtTimestamp'>,
  now: number,
): boolean => now >= totals.opensAtTimestamp && now < totals.closesAtTimestamp;

/** In the order the rules are tried: the first one that fits decides. */
export const FOODIE_TYPES = [
  'globetrotter',
  'loyalRegular',
  'explorer',
  'foodLover',
] as const;

export type FoodieType = (typeof FOODIE_TYPES)[number];

export interface YearRecapTag {
  /** The tag as the member last typed it, without a leading `#`. */
  tag: string;
  biteCount: number;
}

export interface YearRecapPlace {
  name: string;
  city?: string;
  biteCount: number;
  /** The newest Bite there with a photo that may be shown. */
  photoBite?: Bite;
}

export interface YearRecapPerson {
  userId: string;
  biteCount: number;
}

/**
 * One slide and all it needs. A slide the member's Bites do not support is not
 * in the list at all, so whoever draws one never checks for an empty one.
 */
export type YearRecapSlide =
  | {
      kind: 'year';
      biteCount: number;
      countryCount: number;
      cityCount: number;
      /** The newest Bite of the year, which a recap of one Bite names. */
      newestBite: Bite;
      /** Bites with a photo that may be shown, newest first. */
      photoBites: Bite[];
    }
  | { kind: 'bestDish'; bite: Bite }
  | { kind: 'taste'; tags: YearRecapTag[]; place?: YearRecapPlace }
  | {
      kind: 'foodieType';
      foodieType: FoodieType;
      countryCount: number;
      cityCount: number;
    }
  | { kind: 'crowdFavourite'; bite: Bite; reactionCount: number }
  | { kind: 'table'; people: YearRecapPerson[] }
  | { kind: 'tribe' };

/** The home page's card: the member's year, or the tribe's without a Bite. */
export interface YearRecapCard {
  year: number;
  hasBites: boolean;
  /** Up to three Bites with a photo that may be shown, newest first. */
  photoBites: Bite[];
}

/** The photos the year slide shows. */
export const YEAR_RECAP_PHOTOS = 9;
export const YEAR_RECAP_CARD_PHOTOS = 3;
export const YEAR_RECAP_TAGS = 3;
export const YEAR_RECAP_PEOPLE = 3;

const FOODIE_TYPE_MIN_BITES = 3;
const GLOBETROTTER_MIN_COUNTRIES = 3;
const LOYAL_REGULAR_MIN_BITES = 3;
/** A tag or a place counts as a habit from the second Bite on. */
const TASTE_MIN_BITES = 2;

/** On 1 January, `Europe/Zurich` is always one hour ahead of UTC. */
const ZURICH_NEW_YEAR_OFFSET_MS = 60 * 60 * 1000;

const startOfYear = (year: number): number =>
  Date.UTC(year, 0, 1) - ZURICH_NEW_YEAR_OFFSET_MS;

const createdAt = (bite: Bite): number => biteCreatedAtMs(bite) ?? 0;

/**
 * The Bites of one calendar year in `Europe/Zurich`, by creation time, newest
 * first. A Bite that does not say when it was created belongs to no year.
 */
export const bitesOfYear = (bites: readonly Bite[], year: number): Bite[] =>
  bites
    .filter((bite) => {
      const at = biteCreatedAtMs(bite);

      return (
        at !== undefined &&
        at >= startOfYear(year) &&
        at < startOfYear(year + 1)
      );
    })
    .sort((a, b) => createdAt(b) - createdAt(a));

const fold = (value: string | undefined): string =>
  (value ?? '').trim().toLowerCase();

/**
 * Which city a Bite counts for, within its country, or undefined while its
 * address names neither. `year-recap.ts` in the Functions repeats this, and
 * `year-recap-parity.spec.ts` keeps the two in step.
 */
export const yearRecapCityKey = (bite: {
  city?: string;
  countryCode?: string;
}): string | undefined => {
  const city = (bite.city ?? '').trim().toLowerCase();
  const country = (bite.countryCode ?? '').trim().toUpperCase();

  return city && country ? `${country}|${city}` : undefined;
};

const countriesOf = (bites: readonly Bite[]): number =>
  new Set(
    bites
      .map((bite) => (bite.countryCode ?? '').trim().toUpperCase())
      .filter((country) => !!country),
  ).size;

const citiesOf = (bites: readonly Bite[]): number =>
  new Set(bites.map(yearRecapCityKey).filter((key) => key !== undefined)).size;

/** The linked restaurant, or else the place's name in its city. */
const placeKey = (bite: Bite): string | undefined => {
  if (bite.restaurantId) {
    return `restaurant|${bite.restaurantId}`;
  }

  const place = fold(bite.place);

  return place ? `place|${place}|${fold(bite.city)}` : undefined;
};

/**
 * Groups by key, keeping the Bites' order. A `Map` iterates by first
 * insertion, so with the newest Bite first the groups are ordered by their
 * newest Bite, which is what settles every tie below.
 */
const groupBites = (
  bites: readonly Bite[],
  keysOf: (bite: Bite) => Iterable<string>,
): [string, Bite[]][] => {
  const groups = new Map<string, Bite[]>();

  for (const bite of bites) {
    for (const key of new Set(keysOf(bite))) {
      groups.set(key, [...(groups.get(key) ?? []), bite]);
    }
  }

  // Array sort is stable, so equal counts stay newest first.
  return [...groups].sort(([, a], [, b]) => b.length - a.length);
};

const byPlace = (bites: readonly Bite[]): [string, Bite[]][] =>
  groupBites(bites, (bite) => {
    const key = placeKey(bite);

    return key ? [key] : [];
  });

const bareTag = (tag: string): string => tag.trim().replace(/^#+/, '').trim();

/**
 * The highest value, and the newest Bite on a tie: `bites` is newest first and
 * only a strictly higher value takes over. Nothing when no Bite has any.
 */
const highest = (
  bites: readonly Bite[],
  valueOf: (bite: Bite) => number,
): Bite | undefined =>
  bites.reduce<Bite | undefined>(
    (best, bite) => (valueOf(bite) > (best ? valueOf(best) : 0) ? bite : best),
    undefined,
  );

const reactionsOf = (bite: Bite): number =>
  (bite.thumbup ?? 0) + (bite.drooling ?? 0) + (bite.mindblown ?? 0);

const tasteOf = (
  bites: readonly Bite[],
): { tags: YearRecapTag[]; place?: YearRecapPlace } => {
  const tags = groupBites(bites, (bite) =>
    (bite.tags ?? []).map((tag) => fold(bareTag(tag))).filter((tag) => !!tag),
  )
    .filter(([, tagged]) => tagged.length >= TASTE_MIN_BITES)
    .slice(0, YEAR_RECAP_TAGS)
    .map(([key, tagged]) => ({
      tag: tagged[0].tags?.map(bareTag).find((tag) => fold(tag) === key) ?? key,
      biteCount: tagged.length,
    }));

  const [favourite] = byPlace(bites);

  if (!favourite || favourite[1].length < TASTE_MIN_BITES) {
    return { tags };
  }

  const there = favourite[1];
  const photoBite = there.find(isListableBite);

  return {
    tags,
    place: {
      name: there[0].place,
      ...(there[0].city ? { city: there[0].city } : {}),
      biteCount: there.length,
      ...(photoBite ? { photoBite } : {}),
    },
  };
};

/**
 * The member's foodie type, or undefined under three Bites. It reads countries
 * and places only: tags are free text in any language, and dietary labels can
 * reveal religion or health.
 */
export const foodieTypeOf = (
  bites: readonly Bite[],
): FoodieType | undefined => {
  if (bites.length < FOODIE_TYPE_MIN_BITES) {
    return undefined;
  }

  if (countriesOf(bites) >= GLOBETROTTER_MIN_COUNTRIES) {
    return 'globetrotter';
  }

  const places = byPlace(bites);

  if (places.length && places[0][1].length >= LOYAL_REGULAR_MIN_BITES) {
    return 'loyalRegular';
  }

  // As many places as Bites: none twice, and none that names no place.
  return places.length === bites.length ? 'explorer' : 'foodLover';
};

/**
 * Everybody the member tagged in the year's Bites, most often first. The
 * caller finds out whom of them the member may still see and passes those to
 * {@link yearRecapSlides}.
 */
export const yearRecapPeople = (
  bites: readonly Bite[],
  year: number,
): YearRecapPerson[] =>
  groupBites(bitesOfYear(bites, year), (bite) => bite.taggedUserIds ?? []).map(
    ([userId, together]) => ({ userId, biteCount: together.length }),
  );

/**
 * The slides of a member's recap, in their order. `ownBites` are all the
 * member's own Bites, and `visibleUserIds` the tagged people the member may
 * still see. Without a Bite in the year, only the tribe's slide is left.
 */
export const yearRecapSlides = (
  ownBites: readonly Bite[],
  year: number,
  visibleUserIds: ReadonlySet<string>,
): YearRecapSlide[] => {
  const bites = bitesOfYear(ownBites, year);

  if (!bites.length) {
    return [{ kind: 'tribe' }];
  }

  const countryCount = countriesOf(bites);
  const cityCount = citiesOf(bites);
  const slides: YearRecapSlide[] = [
    {
      kind: 'year',
      biteCount: bites.length,
      countryCount,
      cityCount,
      newestBite: bites[0],
      photoBites: bites.filter(isListableBite).slice(0, YEAR_RECAP_PHOTOS),
    },
  ];

  const bestDish = highest(bites, (bite) => bite.rating ?? 0);

  if (bestDish) {
    slides.push({ kind: 'bestDish', bite: bestDish });
  }

  const taste = tasteOf(bites);

  if (taste.tags.length || taste.place) {
    slides.push({ kind: 'taste', ...taste });
  }

  const foodieType = foodieTypeOf(bites);

  if (foodieType) {
    slides.push({ kind: 'foodieType', foodieType, countryCount, cityCount });
  }

  const favourite = highest(bites, reactionsOf);

  if (favourite) {
    slides.push({
      kind: 'crowdFavourite',
      bite: favourite,
      reactionCount: reactionsOf(favourite),
    });
  }

  const people = yearRecapPeople(bites, year)
    .filter(({ userId }) => visibleUserIds.has(userId))
    .slice(0, YEAR_RECAP_PEOPLE);

  if (people.length) {
    slides.push({ kind: 'table', people });
  }

  return [...slides, { kind: 'tribe' }];
};

/** What the home page's card shows about a member's Bites of the year. */
export const yearRecapCard = (
  ownBites: readonly Bite[],
  year: number,
): YearRecapCard => {
  const bites = bitesOfYear(ownBites, year);

  return {
    year,
    hasBites: bites.length > 0,
    photoBites: bites.filter(isListableBite).slice(0, YEAR_RECAP_CARD_PHOTOS),
  };
};
