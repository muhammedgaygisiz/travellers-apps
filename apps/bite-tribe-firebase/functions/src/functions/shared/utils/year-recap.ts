import { toMidnightZurich, ZURICH_TZ } from './week-bounds';
import { isListableBite } from './bite-listability';

/**
 * The rules of the year-end recap the backend needs (GitHub issues #2537 and
 * #2551). `UC - Look Back On A Year In Bites` specifies them.
 */

/** The document the app reads the tribe's totals and the dates from. */
export const YEAR_RECAP_DOC = 'yearRecap';

const FIRST_RUN_DAY = 27;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The calendar date in `Europe/Zurich`: year, month from 1, and day. */
const zurichDate = (now: Date): number[] =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: ZURICH_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(now)
    .split('-')
    .map(Number);

/**
 * The year whose totals are due on a day, or undefined on every other day: the
 * running year from 27 to 31 December, and on 1 January the year before, so
 * that the last evening counts.
 */
export const yearRecapDueOn = (now: Date): number | undefined => {
  const [year, month, day] = zurichDate(now);

  if (month === 12 && day >= FIRST_RUN_DAY) {
    return year;
  }

  return month === 1 && day === 1 ? year - 1 : undefined;
};

/**
 * The year an operator opens the recap of: in December the running year, in
 * January the year before. In any other month none, because the recap of the
 * year before has closed and the running year is not over.
 */
export const yearRecapToOpen = (now: Date): number | undefined => {
  const [year, month] = zurichDate(now);

  if (month === 12) {
    return year;
  }

  return month === 1 ? year - 1 : undefined;
};

/**
 * The end of 31 January after the year, in `Europe/Zurich`, as the first moment
 * of February: the end is exclusive.
 */
export const yearRecapClosesAt = (year: number): number =>
  toMidnightZurich(year + 1, 2, 1);

/**
 * Whether the push that the recap is ready may go out: at least 24 hours after
 * the operator opened it, so that the stores have served the build for a day,
 * and not on a Monday, the day of the weekly summary push.
 */
export const isYearRecapPushDue = (
  now: Date,
  opensAtTimestamp: number,
): boolean => {
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: ZURICH_TZ,
    weekday: 'short',
  }).format(now);

  return now.getTime() - opensAtTimestamp >= DAY_MS && weekday !== 'Mon';
};

/**
 * When the operator opened the recap of the year, by the document as it is
 * stored, or undefined while nobody has. An opening of another year never
 * counts: the date stored for 2026 does not open the recap of 2027.
 */
export const yearRecapOpenedAt = (
  stored: Record<string, unknown> | undefined,
  year: number,
): number | undefined => {
  const opensAtTimestamp = stored?.['opensAtTimestamp'];

  return stored?.['year'] === year &&
    typeof opensAtTimestamp === 'number' &&
    Number.isFinite(opensAtTimestamp)
    ? opensAtTimestamp
    : undefined;
};

/** The year's first moment and the next year's, in `Europe/Zurich`. */
export const yearBounds = (year: number): { start: number; end: number } => ({
  start: toMidnightZurich(year, 1, 1),
  end: toMidnightZurich(year + 1, 1, 1),
});

/**
 * Which city a Bite counts for, within its country. `year-recap.ts` in
 * `libs/bite-tribe-common/model` is the definition; this project cannot import
 * it, so `year-recap-parity.spec.ts` keeps the two in step.
 */
export const yearRecapCityKey = (bite: {
  city?: string;
  countryCode?: string;
}): string | undefined => {
  const city = (bite.city ?? '').trim().toLowerCase();
  const country = (bite.countryCode ?? '').trim().toUpperCase();

  return city && country ? `${country}|${city}` : undefined;
};

export interface CountedBite {
  city?: string;
  countryCode?: string;
  imageStatus?: unknown;
}

/** Counts the Bites everybody may see, and their countries and cities. */
export const countYearRecapTotals = (
  bites: readonly CountedBite[],
): { biteCount: number; countryCount: number; cityCount: number } => {
  const listable = bites.filter(isListableBite);
  const countries = new Set<string>();
  const cities = new Set<string>();

  for (const bite of listable) {
    const country = (bite.countryCode ?? '').trim().toUpperCase();
    const city = yearRecapCityKey(bite);

    if (country) {
      countries.add(country);
    }

    if (city) {
      cities.add(city);
    }
  }

  return {
    biteCount: listable.length,
    countryCount: countries.size,
    cityCount: cities.size,
  };
};
