import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { onSchedule } from 'firebase-functions/scheduler';
import { ZURICH_TZ } from '../shared/utils/week-bounds';
import {
  yearRecapClosesAt,
  yearRecapDueOn,
  yearRecapOpenedAt,
} from '../shared/utils/year-recap';
import { readYearRecapTotals, yearRecapRef } from './year-recap-totals';

const db = getFirestore();

/**
 * Writes the tribe's totals of the year to `/meta/yearRecap` (GitHub issue
 * #2537, epic #2536).
 *
 * Every morning from 27 December to 1 January, so that the last run counts New
 * Year's Eve. The dates follow from the year, so the next edition needs no
 * change. The cron expression also fires on 27 to 31 January and on
 * 1 December, which `yearRecapDueOn` skips.
 *
 * It never opens the recap: an operator does, with `openYearRecap`, once the
 * build that shows it is in both stores (GitHub issue #2551). A run keeps the
 * opening of the same year and leaves `opensAtTimestamp` out while there is
 * none, which the app reads as no recap.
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

    const totals = await readYearRecapTotals(year);

    // In a transaction, so that an operator opening the recap at the same
    // moment is never overwritten by a document without the opening.
    const opensAtTimestamp = await db.runTransaction(async (transaction) => {
      const ref = yearRecapRef();
      const opened = yearRecapOpenedAt(
        (await transaction.get(ref)).data(),
        year,
      );

      transaction.set(ref, {
        year,
        ...(opened === undefined ? {} : { opensAtTimestamp: opened }),
        closesAtTimestamp: yearRecapClosesAt(year),
        ...totals,
        updatedAtTimestamp: now.getTime(),
      });

      return opened;
    });

    logger.info('updateYearRecap: totals written', {
      year,
      isOpen: opensAtTimestamp !== undefined,
      ...totals,
    });
  },
);
