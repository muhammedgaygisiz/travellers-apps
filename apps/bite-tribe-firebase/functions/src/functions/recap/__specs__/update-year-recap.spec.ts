const ZURICH_NEW_YEAR_2026 = Date.parse('2026-01-01T00:00:00+01:00');
const ZURICH_NEW_YEAR_2027 = Date.parse('2027-01-01T00:00:00+01:00');

const bites: Record<string, unknown>[] = [
  {
    createdAtTimestamp: ZURICH_NEW_YEAR_2026,
    imageStatus: 'uploaded',
    countryCode: 'CH',
    city: 'Bern',
    userId: 'ana',
  },
  {
    createdAtTimestamp: ZURICH_NEW_YEAR_2027 - 1,
    imageStatus: 'uploaded',
    countryCode: 'ch',
    city: 'bern ',
  },
  {
    createdAtTimestamp: ZURICH_NEW_YEAR_2026 + 1,
    imageStatus: 'uploaded',
    countryCode: 'US',
    city: 'Bern',
  },
  // No address yet: a Bite, but no country and no city.
  { createdAtTimestamp: ZURICH_NEW_YEAR_2026 + 2, imageStatus: 'uploaded' },
  // Nobody else may see it.
  {
    createdAtTimestamp: ZURICH_NEW_YEAR_2026 + 3,
    imageStatus: 'refused',
    countryCode: 'TR',
    city: 'Istanbul',
  },
  // The years on both sides.
  { createdAtTimestamp: ZURICH_NEW_YEAR_2026 - 1, imageStatus: 'uploaded' },
  { createdAtTimestamp: ZURICH_NEW_YEAR_2027, imageStatus: 'uploaded' },
];

const set = jest.fn(async (_path: string, _data: unknown) => undefined);

type Query = {
  where: (field: string, op: string, value: number) => Query;
  select: (...fields: string[]) => Query;
  get: () => Promise<{ docs: { data: () => Record<string, unknown> }[] }>;
};

const query = (rows: Record<string, unknown>[]): Query => ({
  where: (field, op, value): Query =>
    query(
      rows.filter((row) => {
        const held = row[field] as number;

        return op === '>=' ? held >= value : held < value;
      }),
    ),
  select: (...fields): Query =>
    query(
      rows.map((row) =>
        Object.fromEntries(
          fields.filter((field) => field in row).map((f) => [f, row[f]]),
        ),
      ),
    ),
  get: async () => ({ docs: rows.map((row) => ({ data: () => row })) }),
});

jest.mock('firebase-admin/firestore', () => ({
  getFirestore: jest.fn(() => ({
    collection: (name: string): unknown =>
      name === 'bites'
        ? query(bites)
        : {
            doc: (id: string) => ({
              set: (data: unknown) => set(`${name}/${id}`, data),
            }),
          },
  })),
}));

jest.mock('firebase-functions', () => ({ logger: { info: jest.fn() } }));

jest.mock('firebase-functions/scheduler', () => ({
  onSchedule: jest.fn((_options: unknown, handler: unknown) => handler),
}));

import { updateYearRecap } from '../update-year-recap';

const run = updateYearRecap as unknown as () => Promise<void>;

const runAt = async (iso: string): Promise<unknown> => {
  jest.setSystemTime(new Date(iso));
  set.mockClear();
  await run();

  return set.mock.calls[0]?.[1];
};

describe('updateYearRecap', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const expected = {
    year: 2026,
    opensAtTimestamp: Date.parse('2026-12-28T00:00:00+01:00'),
    closesAtTimestamp: Date.parse('2027-02-01T00:00:00+01:00'),
    biteCount: 4,
    countryCount: 2,
    cityCount: 2,
  };

  it('writes the totals and dates of the year, and nothing else', async () => {
    const now = '2026-12-27T04:00:00+01:00';

    expect(await runAt(now)).toEqual({
      ...expected,
      updatedAtTimestamp: Date.parse(now),
    });
    expect(set).toHaveBeenCalledTimes(1);
    expect(set.mock.calls[0][0]).toBe('meta/yearRecap');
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
