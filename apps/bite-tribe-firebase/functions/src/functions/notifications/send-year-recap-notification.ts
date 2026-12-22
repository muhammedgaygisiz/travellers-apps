import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { onSchedule } from 'firebase-functions/scheduler';
import { buildChunks } from '../shared/utils/build-chunks';
import { sendLocalizedNotification } from '../shared/utils/send-localized-notification';
import { ZURICH_TZ } from '../shared/utils/week-bounds';
import {
  isYearRecapPushDue,
  YEAR_RECAP_DOC,
  yearBounds,
  yearRecapOpenedAt,
} from '../shared/utils/year-recap';

const db = getFirestore();

/**
 * One document per year whose push went out. Written here alone; the rules
 * refuse every client.
 */
export const YEAR_RECAP_PUSHES_COLLECTION = 'yearRecapPushes';

/**
 * The first build that has the recap and opens it from this push. An older one
 * would leave the member who taps it on the home page.
 */
export const FIRST_YEAR_RECAP_BUILD = 106;

const USERS_PER_READ = 300;

/**
 * The recap that is open now, by the document the app reads: its year and when
 * the operator opened it. A document without an opening is no recap.
 */
const readOpenRecap = async (
  now: number,
): Promise<{ year: number; opensAtTimestamp: number } | undefined> => {
  const recap = (await db.collection('meta').doc(YEAR_RECAP_DOC).get()).data();
  const year = recap?.['year'];
  const opensAtTimestamp =
    typeof year === 'number' ? yearRecapOpenedAt(recap, year) : undefined;

  return opensAtTimestamp !== undefined &&
    now >= opensAtTimestamp &&
    now < recap?.['closesAtTimestamp']
    ? { year: year as number, opensAtTimestamp }
    : undefined;
};

/**
 * Everybody with a Bite in the year. Whatever the state of its photo, because
 * the member's own recap counts it too.
 */
const readCreators = async (year: number): Promise<string[]> => {
  const { start, end } = yearBounds(year);
  const bites = await db
    .collection('bites')
    .where('createdAtTimestamp', '>=', start)
    .where('createdAtTimestamp', '<', end)
    .select('userId')
    .get();

  return [
    ...new Set(
      bites.docs
        .map((bite) => bite.data()['userId'])
        .filter(
          (uid): uid is string => typeof uid === 'string' && uid.length > 0,
        ),
    ),
  ];
};

/** Those whose app was new enough to open the recap when last used. */
const withRecapInTheirApp = async (uids: string[]): Promise<string[]> => {
  const supported: string[] = [];

  for (const chunk of buildChunks(uids, USERS_PER_READ)) {
    const users = await db.getAll(
      ...chunk.map((uid) => db.collection('users').doc(uid)),
      { fieldMask: ['appBuildNumber'] },
    );

    supported.push(
      ...users
        .filter(
          (user) =>
            Number(user.data()?.['appBuildNumber']) >= FIRST_YEAR_RECAP_BUILD,
        )
        .map((user) => user.id),
    );
  }

  return supported;
};

/** Claims the year's push, or reports that it went out already. */
const claimYear = async (
  year: number,
  now: number,
  recipientCount: number,
): Promise<boolean> => {
  const ref = db.collection(YEAR_RECAP_PUSHES_COLLECTION).doc(`${year}`);

  return db.runTransaction(async (transaction) => {
    if ((await transaction.get(ref)).exists) {
      return false;
    }

    transaction.set(ref, { year, recipientCount, sentAtTimestamp: now });

    return true;
  });
};

/**
 * Tells members once that their year in Bites is ready (GitHub issues #2540
 * and #2551, epic #2536).
 *
 * It follows the opening rather than a fixed day: every day at 18:00 in
 * December and January, it sends at the first run that is at least 24 hours
 * after an operator opened the recap and not on a Monday, because
 * `sendWeeklyBiteNotification` goes out then. While the recap is closed it
 * sends nothing.
 *
 * The year is claimed before the send, so a second run never tells anybody
 * twice. A send that fails halfway therefore leaves the rest without a push;
 * they still have the card on the home page.
 */
export const sendYearRecapNotification = onSchedule(
  {
    schedule: '0 18 * 1,12 *',
    timeZone: ZURICH_TZ,
  },
  async (): Promise<void> => {
    const now = new Date();
    const recap = await readOpenRecap(now.getTime());

    if (recap === undefined) {
      logger.info('sendYearRecapNotification: no recap is open');
      return;
    }

    const { year, opensAtTimestamp } = recap;

    if (!isYearRecapPushDue(now, opensAtTimestamp)) {
      logger.info('sendYearRecapNotification: not yet', {
        year,
        opensAtTimestamp,
      });
      return;
    }

    // Asked before the Bites of a year are read, because every run after the
    // push lands here until the recap closes.
    if (
      (await db.collection(YEAR_RECAP_PUSHES_COLLECTION).doc(`${year}`).get())
        .exists
    ) {
      logger.info('sendYearRecapNotification: already sent', { year });
      return;
    }

    const uids = await withRecapInTheirApp(await readCreators(year));

    if (uids.length === 0) {
      logger.warn('sendYearRecapNotification: nobody to tell', { year });
      return;
    }

    if (!(await claimYear(year, now.getTime(), uids.length))) {
      logger.info('sendYearRecapNotification: already sent', { year });
      return;
    }

    const tokenCount = await sendLocalizedNotification({
      uids,
      data: { type: 'YEAR_RECAP_READY', year: `${year}` },
      buildMessage: (translate) => ({
        title: translate('yearRecap.title', { year }),
        body: translate('yearRecap.body'),
      }),
    });

    logger.info('sendYearRecapNotification: sent', {
      year,
      memberCount: uids.length,
      tokenCount,
    });
  },
);
