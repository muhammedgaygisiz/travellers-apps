/**
 * Values the tribe slot derives rather than authors, formatted by `Intl` per
 * the rule in Architecture - Internationalization: a translation key carries
 * written copy, and plural rules and unit names are CLDR's (issue #1272).
 */

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const WEEK_MS = 7 * DAY_MS;
const MONTH_MS = 30 * DAY_MS;
const YEAR_MS = 365 * DAY_MS;

const UNITS: {
  until: number;
  ms: number;
  unit: Intl.RelativeTimeFormatUnit;
}[] = [
  { until: HOUR_MS, ms: MINUTE_MS, unit: 'minute' },
  { until: DAY_MS, ms: HOUR_MS, unit: 'hour' },
  { until: WEEK_MS, ms: DAY_MS, unit: 'day' },
  { until: MONTH_MS, ms: WEEK_MS, unit: 'week' },
  { until: YEAR_MS, ms: MONTH_MS, unit: 'month' },
  { until: Number.POSITIVE_INFINITY, ms: YEAR_MS, unit: 'year' },
];

/**
 * How long ago `thenMs` was, in words that sit inside a sentence: "3 days
 * ago", "yesterday". Truncated, so it never claims a unit not yet reached.
 */
export const formatRelativeAge = (
  thenMs: number,
  nowMs: number,
  lang: string,
): string => {
  const formatter = new Intl.RelativeTimeFormat(lang, {
    numeric: 'auto',
    style: 'long',
  });
  const deltaMs = Math.min(thenMs - nowMs, 0);
  const distanceMs = Math.abs(deltaMs);

  if (distanceMs < MINUTE_MS) {
    return formatter.format(0, 'second');
  }

  const { ms, unit } =
    UNITS.find(({ until }) => distanceMs < until) ?? UNITS[UNITS.length - 1];

  return formatter.format(Math.trunc(deltaMs / ms), unit);
};

/** A distance as "350 m" under a kilometre, "2.4 km" from there on. */
export const formatDistance = (meters: number, lang: string): string => {
  if (meters < 1000) {
    return new Intl.NumberFormat(lang, {
      style: 'unit',
      unit: 'meter',
      maximumFractionDigits: 0,
    }).format(Math.max(10, Math.round(meters / 10) * 10));
  }

  return new Intl.NumberFormat(lang, {
    style: 'unit',
    unit: 'kilometer',
    maximumFractionDigits: meters < 10000 ? 1 : 0,
  }).format(meters / 1000);
};
