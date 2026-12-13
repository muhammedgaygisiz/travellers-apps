/** A report is due this long after the last one, wherever the phone is. */
export const REPORT_EVERY_MS = 60 * 1000;

/** A report is due once the phone moved this far from the last one. */
export const REPORT_AFTER_METRES = 50;

/** Never two reports closer together than this, however far the phone moved. */
export const MIN_REPORT_GAP_MS = 15 * 1000;

/**
 * A fix older than this is not reported. The sharing timer re-reports the
 * latest fix while the phone stands still, and a watch that went quiet - no
 * GPS indoors, say - must not keep a lost position looking current.
 */
export const MAX_FIX_AGE_MS = 2 * 60 * 1000;

const EARTH_RADIUS_M = 6_371_000;

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;

/**
 * The great-circle distance in metres. Local rather than `geofire-common`'s,
 * because the banner puts this file in the app's start-up bundle, where that
 * CommonJS package would not fit the budget.
 */
export const metresBetween = (
  from: { latitude: number; longitude: number },
  to: { latitude: number; longitude: number },
): number => {
  const dLat = toRadians(to.latitude - from.latitude);
  const dLon = toRadians(to.longitude - from.longitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(from.latitude)) *
      Math.cos(toRadians(to.latitude)) *
      Math.sin(dLon / 2) ** 2;

  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a));
};

/** A position at a moment: a fix from the phone, or a report written. */
export interface TimedPosition {
  latitude: number;
  longitude: number;
  at: number;
}

/**
 * Whether the phone should report `fix` at `now`, given the last report
 * written (GitHub issue #2345): at once when nothing was written yet, then
 * when 60 seconds have passed or the phone moved 50 metres, and never sooner
 * than 15 seconds after the last report.
 */
export const isReportDue = (
  lastReport: TimedPosition | undefined,
  fix: TimedPosition,
  now: number,
): boolean => {
  if (now - fix.at > MAX_FIX_AGE_MS) {
    return false;
  }

  if (!lastReport) {
    return true;
  }

  const elapsed = now - lastReport.at;

  if (elapsed < MIN_REPORT_GAP_MS) {
    return false;
  }

  if (elapsed >= REPORT_EVERY_MS) {
    return true;
  }

  return metresBetween(lastReport, fix) >= REPORT_AFTER_METRES;
};
