import type { FakeFirestore } from '../../users/__specs__/fake-firestore';
import { createFakeFirestore } from '../../users/__specs__/fake-firestore';
import type { OpenYearRecapResult } from '../open-year-recap';
import {
  CLOSES_2026,
  seedBitesOf2026,
  TOTALS_OF_2026,
} from './year-recap-fixtures';

let db: FakeFirestore;

const info = jest.fn();

jest.mock('firebase-admin/firestore', () => ({
  getFirestore: (): unknown => ({
    collection: (name: string) => db.collection(name),
    runTransaction: (run: never) => db.runTransaction(run),
  }),
}));

jest.mock('firebase-functions', () => ({
  logger: { info: (...args: unknown[]): unknown => info(...args) },
}));

jest.mock('firebase-functions/https', () => ({
  HttpsError: class HttpsError extends Error {
    constructor(
      public code: string,
      message: string,
    ) {
      super(message);
    }
  },
}));

jest.mock('../../shared/callable-options', () => ({
  onAppCheck: jest.fn((handler) => handler),
}));

import { openYearRecap } from '../open-year-recap';

interface CallableRequestLike {
  auth?: { uid: string; token?: { roles?: unknown } };
  data?: unknown;
}

const anOperator = { uid: 'operator-1', token: { roles: ['admin'] } };

const openAt = (
  iso: string,
  auth: CallableRequestLike['auth'] | null = anOperator,
): Promise<OpenYearRecapResult> => {
  jest.setSystemTime(new Date(iso));

  return (
    openYearRecap as unknown as (
      request: CallableRequestLike,
    ) => Promise<OpenYearRecapResult>
  )({ auth: auth ?? undefined, data: {} });
};

describe('openYearRecap', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    db = createFakeFirestore();
    seedBitesOf2026(db);
    info.mockReset();
  });

  afterEach(() => jest.useRealTimers());

  it.each(['2026-12-30T11:00:00+01:00', '2027-01-05T11:00:00+01:00'])(
    'opens the recap of 2026 on %s, until the end of January 2027',
    async (iso) => {
      const result = await openAt(iso);

      expect(result).toEqual({
        year: 2026,
        opensAtTimestamp: Date.parse(iso),
        closesAtTimestamp: CLOSES_2026,
        alreadyOpen: false,
      });
      expect(db.read('meta/yearRecap')).toEqual({
        year: 2026,
        opensAtTimestamp: Date.parse(iso),
        closesAtTimestamp: CLOSES_2026,
        ...TOTALS_OF_2026,
        updatedAtTimestamp: Date.parse(iso),
      });
    },
  );

  it('keeps the first opening when it is opened again', async () => {
    const first = '2026-12-30T11:00:00+01:00';

    await openAt(first);
    const again = await openAt('2026-12-31T09:00:00+01:00');

    expect(again).toMatchObject({
      opensAtTimestamp: Date.parse(first),
      alreadyOpen: true,
    });
    expect(db.read('meta/yearRecap')).toMatchObject({
      opensAtTimestamp: Date.parse(first),
      updatedAtTimestamp: Date.parse(first),
    });
  });

  it('opens over the totals that the daily run wrote', async () => {
    db.seed('meta/yearRecap', {
      year: 2026,
      closesAtTimestamp: CLOSES_2026,
      biteCount: 1,
      countryCount: 1,
      cityCount: 1,
    });

    await openAt('2026-12-28T09:00:00+01:00');

    expect(db.read('meta/yearRecap')).toMatchObject({
      opensAtTimestamp: Date.parse('2026-12-28T09:00:00+01:00'),
      ...TOTALS_OF_2026,
    });
  });

  it('opens a new year over the opening of the year before', async () => {
    db.seed('meta/yearRecap', {
      year: 2025,
      opensAtTimestamp: Date.parse('2025-12-29T09:00:00+01:00'),
      closesAtTimestamp: Date.parse('2026-02-01T00:00:00+01:00'),
    });

    const result = await openAt('2026-12-29T09:00:00+01:00');

    expect(result).toMatchObject({ year: 2026, alreadyOpen: false });
  });

  it.each(['2026-11-30T23:00:00+01:00', '2027-02-01T00:00:00+01:00'])(
    'refuses on %s and writes nothing',
    async (iso) => {
      await expect(openAt(iso)).rejects.toMatchObject({
        code: 'failed-precondition',
      });
      expect(db.exists('meta/yearRecap')).toBe(false);
    },
  );

  it.each([
    ['without a session', null],
    ['without the admin role', { uid: 'member-1', token: { roles: [] } }],
    [
      'with the business role',
      { uid: 'owner-1', token: { roles: ['business'] } },
    ],
  ])('refuses a caller %s', async (_label, auth) => {
    await expect(openAt('2026-12-30T11:00:00+01:00', auth)).rejects.toThrow();
    expect(db.exists('meta/yearRecap')).toBe(false);
  });

  it('leaves the operator and the year in the trail', async () => {
    await openAt('2026-12-30T11:00:00+01:00');

    expect(info).toHaveBeenCalledWith(
      'operator action: openYearRecap succeeded',
      expect.objectContaining({
        operatorAction: 'openYearRecap',
        callerUid: 'operator-1',
        targetType: 'yearRecap',
        targetId: '2026',
      }),
    );
  });
});
