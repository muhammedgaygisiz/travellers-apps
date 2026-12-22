import type { YearRecapStatus } from 'bite-tribe-admin/migrations-data-access';

/**
 * Whether the year-end recap is open, as far as the operator needs to know
 * before and after opening it (issue #2551).
 *
 * - `unknown` while the document is being read, or could not be.
 * - `closed` while no recap is open: none written yet, or nobody opened it,
 *   or the one opened has closed.
 * - `open` with the year and since when.
 * - `opening` while the call is in flight, `failed` when it was refused.
 */
export interface YearRecapOpeningState {
  status: 'unknown' | 'closed' | 'open' | 'opening' | 'failed';
  year?: number;
  opensAtTimestamp?: number;
}

/** What the stored document means at `now`. */
export const toYearRecapOpeningState = (
  stored: YearRecapStatus | undefined,
  now: number,
): YearRecapOpeningState =>
  stored?.opensAtTimestamp !== undefined &&
  now >= stored.opensAtTimestamp &&
  now < stored.closesAtTimestamp
    ? {
        status: 'open',
        year: stored.year,
        opensAtTimestamp: stored.opensAtTimestamp,
      }
    : { status: 'closed' };
