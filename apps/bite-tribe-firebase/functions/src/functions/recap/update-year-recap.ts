import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { onSchedule } from 'firebase-functions/scheduler';
import { ZURICH_TZ } from '../shared/utils/week-bounds';
import {
  CountedBite,
  countYearRecapTotals,
  YEAR_RECAP_DOC,
  yearBounds,
  yearRecapDates,
  yearRecapDueOn,
} from '../shared/utils/year-recap';

const db = getFirestore();

/**
 * Writes the tribe's totals of the year, and when its recap is open, to
 * `/meta/yearRecap` (GitHub issue #2537, epic #2536).
 *
 * Every morning from 27 December to 1 January: the first run is there before
 * the recap opens on the 28th, and the last one counts New Year's Eve. The
 * dates follow from the year, so the next edition needs no change. The cron
 * expression also fires on 27 to 31 January and on 1 December, which
 * `yearRecapDueOn` skips.
 *
 * The document is replaced as a whole and holds counts only, never a name, a
 * user id or a Bite id, because every member may read it.
 */
export const updateYearRecap = onSchedule(
  {
    schedule: '0 4 1,27-31 1,12 *',
    timeZone: ZURICH_TZ,
  },
  async (): Promise<void> => {
    const now = new Date();
    const year = yearRecapDueOn(now);

    if (year === undefined) {
      logger.info('updateYearRecap: no recap is due today');
      return;
    }

    const { start, end } = yearBounds(year);
    const snapshot = await db
      .collection('bites')
      .where('createdAtTimestamp', '>=', start)
      .where('createdAtTimestamp', '<', end)
      .select('city', 'countryCode', 'imageStatus')
      .get();
    const totals = countYearRecapTotals(
      snapshot.docs.map((doc) => doc.data() as CountedBite),
    );

    await db
      .collection('meta')
      .doc(YEAR_RECAP_DOC)
      .set({
        year,
        ...yearRecapDates(year),
        ...totals,
        updatedAtTimestamp: now.getTime(),
      });

    logger.info('updateYearRecap: totals written', { year, ...totals });
  },
);
