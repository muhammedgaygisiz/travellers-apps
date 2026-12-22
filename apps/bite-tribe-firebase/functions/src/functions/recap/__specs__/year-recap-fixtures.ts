import type { FakeFirestore } from '../../users/__specs__/fake-firestore';

const ZURICH_NEW_YEAR_2026 = Date.parse('2026-01-01T00:00:00+01:00');
const ZURICH_NEW_YEAR_2027 = Date.parse('2027-01-01T00:00:00+01:00');

/** Bites of 2026, and one on each side of it. */
export const seedBitesOf2026 = (db: FakeFirestore): void => {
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

  bites.forEach((bite, index) => db.seed(`bites/bite-${index}`, bite));
};

/** What the Bites of `seedBitesOf2026` add up to. */
export const TOTALS_OF_2026 = { biteCount: 4, countryCount: 2, cityCount: 2 };

/** The end of 31 January 2027, as the first moment of February. */
export const CLOSES_2026 = Date.parse('2027-02-01T00:00:00+01:00');
