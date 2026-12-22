import { HttpsError } from 'firebase-functions/https';
import { getFirestore } from 'firebase-admin/firestore';
import { onAppCheck } from '../shared/callable-options';
import { logOperatorAction } from '../shared/operator-log';
import { requireAdmin } from '../shared/roles';
import {
  yearRecapClosesAt,
  yearRecapOpenedAt,
  yearRecapToOpen,
} from '../shared/utils/year-recap';
import { readYearRecapTotals, yearRecapRef } from './year-recap-totals';

const db = getFirestore();

export interface OpenYearRecapResult {
  year: number;
  opensAtTimestamp: number;
  closesAtTimestamp: number;
  /** True when the recap was open already and nothing was written. */
  alreadyOpen: boolean;
}

/**
 * Opens the year-end recap for web, iOS and Android at once (GitHub issue
 * #2551, epic #2536).
 *
 * The trigger is manual for the reason `sendNewVersionNotification` gives:
 * nothing tells the backend when the stores serve the build that shows the
 * recap, so the operator opens it once both do. In December it opens the
 * running year, in January the year before; in any other month it refuses and
 * writes nothing. A second call changes nothing and says since when the recap
 * is open. The push follows the opening (`sendYearRecapNotification`).
 *
 * Operator-only: it shows a card on every member's home page.
 */
export const openYearRecap = onAppCheck<unknown>(
  async (request): Promise<OpenYearRecapResult> => {
    requireAdmin(request);
    const now = new Date();
    const year = yearRecapToOpen(now);

    if (year === undefined) {
      throw new HttpsError(
        'failed-precondition',
        'The year-end recap opens in December or January only.',
      );
    }

    logOperatorAction(request, {
      action: 'openYearRecap',
      targetType: 'yearRecap',
      targetId: `${year}`,
      outcome: 'started',
    });

    const closesAtTimestamp = yearRecapClosesAt(year);
    // Counted before the transaction, which re-reads the opening: a query of a
    // year of Bites does not belong inside one.
    const totals = await readYearRecapTotals(year);

    const result = await db.runTransaction(
      async (transaction): Promise<OpenYearRecapResult> => {
        const ref = yearRecapRef();
        const opened = yearRecapOpenedAt(
          (await transaction.get(ref)).data(),
          year,
        );

        if (opened !== undefined) {
          return {
            year,
            opensAtTimestamp: opened,
            closesAtTimestamp,
            alreadyOpen: true,
          };
        }

        const opensAtTimestamp = now.getTime();

        transaction.set(ref, {
          year,
          opensAtTimestamp,
          closesAtTimestamp,
          ...totals,
          updatedAtTimestamp: opensAtTimestamp,
        });

        return {
          year,
          opensAtTimestamp,
          closesAtTimestamp,
          alreadyOpen: false,
        };
      },
    );

    logOperatorAction(request, {
      action: 'openYearRecap',
      targetType: 'yearRecap',
      targetId: `${year}`,
      outcome: 'succeeded',
      // The totals only when this call wrote them.
      details: result.alreadyOpen ? { ...result } : { ...result, ...totals },
    });

    return result;
  },
);
