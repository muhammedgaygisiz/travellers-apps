import type { FakeFirestore } from '../../users/__specs__/fake-firestore';
import { createFakeFirestore } from '../../users/__specs__/fake-firestore';
import {
  CLOSES_2026,
  seedBitesOf2026,
  TOTALS_OF_2026,
} from './year-recap-fixtures';

let db: FakeFirestore;

// The functions read `getFirestore()` once at import, so they are handed a
// reference that reaches whichever fake the current test seeded.
jest.mock('firebase-admin/firestore', () => ({
  getFirestore: (): unknown => ({
    collection: (name: string) => db.collection(name),
    runTransaction: (run: never) => db.runTransaction(run),
  }),
}));

jest.mock('firebase-functions', () => ({ logger: { info: jest.fn() } }));

jest.mock('firebase-functions/scheduler', () => ({
  onSchedule: jest.fn((_options: unknown, handler: unknown) => handler),
}));

import { updateYearRecap } from '../update-year-recap';

const run = updateYearRecap as unknown as () => Promise<void>;

const runAt = async (iso: string): Promise<unknown> => {
  jest.setSystemTime(new Date(iso));
  await run();

  return db.read('meta/yearRecap');
};

describe('updateYearRecap', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    db = createFakeFirestore();
    seedBitesOf2026(db);
  });

  afterEach(() => jest.useRealTimers());

  const expected = {
    year: 2026,
    closesAtTimestamp: CLOSES_2026,
    ...TOTALS_OF_2026,
  };

  it('writes the totals of the year, and never opens the recap', async () => {
    const now = '2026-12-27T04:00:00+01:00';

    expect(await runAt(now)).toEqual({
      ...expected,
      updatedAtTimestamp: Date.parse(now),
    });
    // Without an operator the recap stays closed, on the 28th and after.
    expect(await runAt('2026-12-28T04:00:00+01:00')).not.toHaveProperty(
      'opensAtTimestamp',
    );
    expect(await runAt('2027-01-01T04:00:00+01:00')).not.toHaveProperty(
      'opensAtTimestamp',
    );
  });

  it('keeps the opening of the year, and updates the totals', async () => {
    const opensAtTimestamp = Date.parse('2026-12-29T09:00:00+01:00');

    db.seed('meta/yearRecap', {
      year: 2026,
      opensAtTimestamp,
      closesAtTimestamp: CLOSES_2026,
      biteCount: 1,
      countryCount: 1,
      cityCount: 1,
    });

    expect(await runAt('2026-12-30T04:00:00+01:00')).toMatchObject({
      ...expected,
      opensAtTimestamp,
    });
  });

  it('does not open the recap of a year with the opening of the year before', async () => {
    db.seed('meta/yearRecap', {
      year: 2026,
      opensAtTimestamp: Date.parse('2026-12-29T09:00:00+01:00'),
      closesAtTimestamp: CLOSES_2026,
    });

    expect(await runAt('2027-12-27T04:00:00+01:00')).toEqual(
      expect.not.objectContaining({ opensAtTimestamp: expect.anything() }),
    );
    expect(db.read('meta/yearRecap')).toMatchObject({ year: 2027 });
  });

  it('writes the same totals again on a second run', async () => {
    const now = '2026-12-30T04:00:00+01:00';

    expect(await runAt(now)).toEqual(await runAt(now));
  });

  it('still counts the old year on 1 January', async () => {
    expect(await runAt('2027-01-01T04:00:00+01:00')).toMatchObject(expected);
  });

  it.each([
    '2026-12-01T04:00:00+01:00',
    '2026-12-26T04:00:00+01:00',
    '2027-01-27T04:00:00+01:00',
    '2027-01-31T04:00:00+01:00',
  ])('writes nothing on %s', async (iso) => {
    expect(await runAt(iso)).toBeUndefined();
  });
});
