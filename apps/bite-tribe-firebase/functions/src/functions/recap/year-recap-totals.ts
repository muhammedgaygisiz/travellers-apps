import { DocumentReference, getFirestore } from 'firebase-admin/firestore';
import {
  CountedBite,
  countYearRecapTotals,
  YEAR_RECAP_DOC,
  yearBounds,
} from '../shared/utils/year-recap';

const db = getFirestore();

/** `/meta/yearRecap`, the document the app reads the recap from. */
export const yearRecapRef = (): DocumentReference =>
  db.collection('meta').doc(YEAR_RECAP_DOC);

/**
 * The tribe's totals of the year, counted from the Bites created in it. Read
 * by `updateYearRecap` every morning and by `openYearRecap` when an operator
 * opens the recap, so that the card has totals from its first minute.
 */
export const readYearRecapTotals = async (
  year: number,
): Promise<ReturnType<typeof countYearRecapTotals>> => {
  const { start, end } = yearBounds(year);
  const snapshot = await db
    .collection('bites')
    .where('createdAtTimestamp', '>=', start)
    .where('createdAtTimestamp', '<', end)
    .select('city', 'countryCode', 'imageStatus')
    .get();

  return countYearRecapTotals(
    snapshot.docs.map((doc) => doc.data() as CountedBite),
  );
};
