import {
  isReportDue,
  metresBetween,
  MAX_FIX_AGE_MS,
  MIN_REPORT_GAP_MS,
  REPORT_EVERY_MS,
  type TimedPosition,
} from '../report-rule';

const NOW = 1_800_000_000_000;
// About 55 metres north of the origin.
const ORIGIN = { latitude: 10.7769, longitude: 106.7009 };
const MOVED = { latitude: 10.7774, longitude: 106.7009 };
const NUDGED = { latitude: 10.777, longitude: 106.7009 };

const fixAt = (position: typeof ORIGIN, at = NOW): TimedPosition => ({
  ...position,
  at,
});

describe(isReportDue.name, () => {
  it('should report at once when nothing was reported yet', () => {
    expect(isReportDue(undefined, fixAt(ORIGIN), NOW)).toBe(true);
  });

  it('should report 60 seconds after the last report without moving', () => {
    const last = fixAt(ORIGIN, NOW - REPORT_EVERY_MS);

    expect(isReportDue(last, fixAt(ORIGIN), NOW)).toBe(true);
  });

  it('should not report before 60 seconds while the phone stays put', () => {
    const last = fixAt(ORIGIN, NOW - REPORT_EVERY_MS + 1);

    expect(isReportDue(last, fixAt(NUDGED), NOW)).toBe(false);
  });

  it('should report sooner once the phone moved 50 metres', () => {
    const last = fixAt(ORIGIN, NOW - MIN_REPORT_GAP_MS);

    expect(isReportDue(last, fixAt(MOVED), NOW)).toBe(true);
  });

  it('should never report within 15 seconds of the last report', () => {
    const last = fixAt(ORIGIN, NOW - MIN_REPORT_GAP_MS + 1);

    expect(isReportDue(last, fixAt(MOVED), NOW)).toBe(false);
  });

  it('should not report a fix that is too old', () => {
    expect(
      isReportDue(undefined, fixAt(ORIGIN, NOW - MAX_FIX_AGE_MS - 1), NOW),
    ).toBe(false);
  });
});

describe(metresBetween.name, () => {
  it('should measure about 55 metres for 0.0005 degrees of latitude', () => {
    expect(metresBetween(ORIGIN, MOVED)).toBeCloseTo(55.6, 0);
  });

  it('should be zero for the same point', () => {
    expect(metresBetween(ORIGIN, ORIGIN)).toBe(0);
  });
});
