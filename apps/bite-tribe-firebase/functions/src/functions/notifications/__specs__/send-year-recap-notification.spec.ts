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
import { yearRecapDates } from '../../shared/utils/year-recap';
import { sendYearRecapNotification } from '../send-year-recap-notification';

const PUSH_TIME = '2026-12-29T18:00:00+01:00';

const runAt = async (iso: string): Promise<void> => {
  jest.setSystemTime(new Date(iso));
  await (sendYearRecapNotification as unknown as () => Promise<void>)();
};

const seedRecap = (year: number): void =>
  db.seed('meta/yearRecap', { year, ...yearRecapDates(year) });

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

  it('sends nothing on 30 December after a 29th that was no Monday', async () => {
    await runAt('2026-12-30T18:00:00+01:00');

    expect(sendLocalizedNotification).not.toHaveBeenCalled();
  });

  // 29 December 2031 is a Monday.
  it('waits a day when the 29th has the weekly summary', async () => {
    seedRecap(2031);
    seedBite('ana-3', 'ana', '2031-05-01T12:00:00+02:00');

    await runAt('2031-12-29T18:00:00+01:00');
    expect(sendLocalizedNotification).not.toHaveBeenCalled();

    await runAt('2031-12-30T18:00:00+01:00');
    expect(request().data['year']).toBe('2031');
  });

  it('sends nothing while no recap is open', async () => {
    // Last year's document: this year's totals were never written.
    seedRecap(2025);
    await runAt(PUSH_TIME);

    await db.doc('meta/yearRecap').delete();
    await runAt(PUSH_TIME);

    expect(sendLocalizedNotification).not.toHaveBeenCalled();
    expect(db.exists('yearRecapPushes/2026')).toBe(false);
  });
});
