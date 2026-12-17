import { toMidnightZurich, ZURICH_TZ } from './week-bounds';
import { isListableBite } from './bite-listability';

/**
 * The rules of the year-end recap the backend needs (GitHub issue #2537).
 * `UC - Look Back On A Year In Bites` specifies them.
 */

/** The document the app reads the tribe's totals and the dates from. */
export const YEAR_RECAP_DOC = 'yearRecap';

const FIRST_RUN_DAY = 27;
const OPENING_DAY = 28;

/**
 * The year whose totals are due on a day, or undefined on every other day: the
 * running year from 27 to 31 December, and on 1 January the year before, so
 * that the last evening counts.
 */
export const yearRecapDueOn = (now: Date): number | undefined => {
  const [year, month, day] = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZURICH_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(now)
    .split('-')
    .map(Number);

  if (month === 12 && day >= FIRST_RUN_DAY) {
    return year;
  }

  return month === 1 && day === 1 ? year - 1 : undefined;
};

/** The year's first moment and the next year's, in `Europe/Zurich`. */
export const yearBounds = (year: number): { start: number; end: number } => ({
  start: toMidnightZurich(year, 1, 1),
  end: toMidnightZurich(year + 1, 1, 1),
});

/** Open from 28 December until the end of January. The end is exclusive. */
export const yearRecapDates = (
  year: number,
): { opensAtTimestamp: number; closesAtTimestamp: number } => ({
  opensAtTimestamp: toMidnightZurich(year, 12, OPENING_DAY),
  closesAtTimestamp: toMidnightZurich(year + 1, 2, 1),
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
