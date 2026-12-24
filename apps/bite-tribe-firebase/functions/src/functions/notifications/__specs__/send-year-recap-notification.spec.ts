import type { FakeFirestore } from '../../users/__specs__/fake-firestore';
import { createFakeFirestore } from '../../users/__specs__/fake-firestore';

let db: FakeFirestore;

const sendLocalizedNotification = jest.fn();

type Ref = Parameters<FakeFirestore['getAll']>[number];

// The function reads `getFirestore()` once at import, so it is handed a
// reference that reaches whichever fake the current test seeded.
jest.mock('firebase-admin/firestore', () => ({
  getFirestore: (): unknown => ({
    collection: (name: string) => db.collection(name),
    // The last argument is the field mask.
    getAll: (...args: unknown[]) => db.getAll(...(args.slice(0, -1) as Ref[])),
    runTransaction: (run: never) => db.runTransaction(run),
  }),
}));

jest.mock('firebase-functions', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

jest.mock('firebase-functions/scheduler', () => ({
  onSchedule: jest.fn((_options: unknown, handler: unknown) => handler),
}));

jest.mock('../../shared/utils/send-localized-notification', () => ({
  sendLocalizedNotification: (...args: unknown[]): unknown =>
    sendLocalizedNotification(...args),
}));

import { SUPPORTED_LANGUAGES } from '../../shared/i18n/supported-languages';
import { createTranslate } from '../../shared/i18n/translate';
import type { LocalizedNotificationRequest } from '../../shared/utils/send-localized-notification';
import { yearRecapClosesAt } from '../../shared/utils/year-recap';
import { sendYearRecapNotification } from '../send-year-recap-notification';

// Opened on Monday 28 December: the first run after it that is not on a
// Monday is on Tuesday the 29th.
const OPENED_AT = '2026-12-28T10:00:00+01:00';
const PUSH_TIME = '2026-12-29T11:00:00+01:00';

const runAt = async (iso: string): Promise<void> => {
  jest.setSystemTime(new Date(iso));
  await (sendYearRecapNotification as unknown as () => Promise<void>)();
};

/** The document as the operator left it, opened at `openedAt`. */
const seedRecap = (year: number, openedAt: string | null = OPENED_AT): void =>
  db.seed('meta/yearRecap', {
    year,
    ...(openedAt ? { opensAtTimestamp: Date.parse(openedAt) } : {}),
    closesAtTimestamp: yearRecapClosesAt(year),
  });

const seedBite = (id: string, userId: string, createdAt: string): void =>
  db.seed(`bites/${id}`, {
    userId,
    createdAtTimestamp: Date.parse(createdAt),
  });

const request = (): LocalizedNotificationRequest =>
  sendLocalizedNotification.mock.calls[0][0];

describe('sendYearRecapNotification', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    db = createFakeFirestore();
    sendLocalizedNotification.mockReset().mockResolvedValue(1);

    seedRecap(2026);
    db.seed('users/ana', { appBuildNumber: '106' });
    seedBite('ana-1', 'ana', '2026-01-01T00:00:00+01:00');
    seedBite('ana-2', 'ana', '2026-12-28T12:00:00+01:00');
  });

  afterEach(() => jest.useRealTimers());

  it('tells a member once, however many Bites they have', async () => {
    await runAt(PUSH_TIME);

    expect(request().uids).toEqual(['ana']);
    expect(request().data).toEqual({ type: 'YEAR_RECAP_READY', year: '2026' });
  });

  it('sends nothing when it runs a second time', async () => {
    await runAt(PUSH_TIME);
    await runAt(PUSH_TIME);

    expect(sendLocalizedNotification).toHaveBeenCalledTimes(1);
  });

  it('sends nothing again after a send that failed', async () => {
    sendLocalizedNotification.mockRejectedValueOnce(new Error('unavailable'));

    await expect(runAt(PUSH_TIME)).rejects.toThrow('unavailable');
    await runAt(PUSH_TIME);

    expect(sendLocalizedNotification).toHaveBeenCalledTimes(1);
    expect(db.read('yearRecapPushes/2026')).toEqual({
      year: 2026,
      recipientCount: 1,
      sentAtTimestamp: Date.parse(PUSH_TIME),
    });
  });

  it('leaves out members without a Bite in the year', async () => {
    db.seed('users/none', { appBuildNumber: '106' });
    db.seed('users/before', { appBuildNumber: '106' });
    seedBite('before-1', 'before', '2025-12-31T23:59:59+01:00');

    await runAt(PUSH_TIME);

    expect(request().uids).toEqual(['ana']);
  });

  it('leaves out apps without the recap, and compares builds as numbers', async () => {
    const builds: Record<string, string | undefined> = {
      old: '105',
      older: '99',
      unknown: undefined,
      newer: '1000',
    };

    for (const [uid, appBuildNumber] of Object.entries(builds)) {
      db.seed(`users/${uid}`, appBuildNumber ? { appBuildNumber } : {});
      seedBite(`${uid}-1`, uid, '2026-06-01T12:00:00+02:00');
    }

    // A Bite whose creator has no user document any more.
    seedBite('gone-1', 'gone', '2026-06-01T12:00:00+02:00');

    await runAt(PUSH_TIME);

    expect(request().uids).toEqual(['ana', 'newer']);
  });

  it('does not use up the year when there is nobody to tell', async () => {
    db.seed('users/ana', { appBuildNumber: '105' });

    await runAt(PUSH_TIME);

    expect(sendLocalizedNotification).not.toHaveBeenCalled();
    expect(db.exists('yearRecapPushes/2026')).toBe(false);
  });

  it('names the year in every language', async () => {
    await runAt(PUSH_TIME);

    const messages = SUPPORTED_LANGUAGES.map((language) =>
      request().buildMessage(createTranslate(language), language),
    );

    for (const { title, body } of messages) {
      expect(title).toContain('2026');
      expect(body).not.toBe('');
    }

    expect(request().buildMessage(createTranslate('en'), 'en')).toEqual({
      title: 'Your 2026 in Bites is ready',
      body: 'See what you ate, and where',
    });
  });

  // As in production: opened on Thursday 24 December 2026 at 07:43.
  it('sends at the first run after the opening, the same day', async () => {
    seedRecap(2026, '2026-12-24T07:43:00+01:00');

    await runAt('2026-12-24T11:00:00+01:00');

    expect(sendLocalizedNotification).toHaveBeenCalledTimes(1);
  });

  it('waits for the run after an opening later in the day', async () => {
    seedRecap(2026, '2026-12-29T12:00:00+01:00');

    await runAt('2026-12-29T11:00:00+01:00');
    expect(sendLocalizedNotification).not.toHaveBeenCalled();

    await runAt('2026-12-30T11:00:00+01:00');
    expect(sendLocalizedNotification).toHaveBeenCalledTimes(1);
  });

  it('skips a Monday, the day of the weekly summary', async () => {
    // Opened on Monday 4 January, before that day's run.
    seedRecap(2026, '2027-01-04T08:00:00+01:00');

    await runAt('2027-01-04T11:00:00+01:00');
    expect(sendLocalizedNotification).not.toHaveBeenCalled();

    await runAt('2027-01-05T11:00:00+01:00');
    expect(request().data['year']).toBe('2026');
  });

  it('sends nothing on the runs after the push', async () => {
    await runAt(PUSH_TIME);
    await runAt('2026-12-30T11:00:00+01:00');
    await runAt('2027-01-12T11:00:00+01:00');

    expect(sendLocalizedNotification).toHaveBeenCalledTimes(1);
  });

  it('sends nothing before an operator opened the recap', async () => {
    // Written by `updateYearRecap`, which never opens it.
    seedRecap(2026, null);

    await runAt(PUSH_TIME);
    await runAt('2027-01-12T11:00:00+01:00');

    expect(sendLocalizedNotification).not.toHaveBeenCalled();
    expect(db.exists('yearRecapPushes/2026')).toBe(false);
  });

  it('sends nothing once the recap has closed', async () => {
    await runAt('2027-02-01T11:00:00+01:00');

    expect(sendLocalizedNotification).not.toHaveBeenCalled();
  });

  it('sends nothing while no recap is open', async () => {
    // Last year's document: this year's totals were never written.
    seedRecap(2025, '2025-12-28T10:00:00+01:00');
    await runAt(PUSH_TIME);

    await db.doc('meta/yearRecap').delete();
    await runAt(PUSH_TIME);

    expect(sendLocalizedNotification).not.toHaveBeenCalled();
    expect(db.exists('yearRecapPushes/2026')).toBe(false);
  });
});
