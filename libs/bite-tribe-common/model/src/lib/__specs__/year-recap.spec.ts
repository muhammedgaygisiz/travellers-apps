import type { Bite } from '../bite';
import {
  bitesOfYear,
  foodieTypeOf,
  isYearRecapOpen,
  yearRecapCard,
  yearRecapPeople,
  yearRecapSlides,
  type YearRecapSlide,
} from '../year-recap';

const YEAR = 2026;
const NOBODY: ReadonlySet<string> = new Set();

let next = 0;

/** A Bite of 2026 with nothing optional; later calls are newer. */
const bite = (fields: Partial<Bite> = {}): Bite => {
  next++;

  return {
    id: `bite-${next}`,
    name: `Dish ${next}`,
    image: '',
    place: `Place ${next}`,
    price: 10,
    position: { latitude: 0, longitude: 0 },
    createdAtTimestamp: Date.UTC(YEAR, 5, 1) + next * 60_000,
    ...fields,
  };
};

const slideOf = <K extends YearRecapSlide['kind']>(
  slides: YearRecapSlide[],
  kind: K,
): Extract<YearRecapSlide, { kind: K }> | undefined =>
  slides.find(
    (slide): slide is Extract<YearRecapSlide, { kind: K }> =>
      slide.kind === kind,
  );

const kindsOf = (bites: Bite[], visible = NOBODY): string[] =>
  yearRecapSlides(bites, YEAR, visible).map(({ kind }) => kind);

describe('bitesOfYear', () => {
  const at = (iso: string): Bite =>
    bite({ createdAtTimestamp: Date.parse(iso) });

  it('cuts the year in Zurich time', () => {
    const lastMinutes = at('2026-12-31T23:30:00+01:00');
    const nextYear = at('2027-01-01T00:10:00+01:00');
    const firstMinutes = at('2026-01-01T00:10:00+01:00');
    const yearBefore = at('2025-12-31T23:30:00+01:00');
    const all = [firstMinutes, nextYear, lastMinutes, yearBefore];

    expect(bitesOfYear(all, 2026)).toEqual([lastMinutes, firstMinutes]);
    expect(bitesOfYear(all, 2027)).toEqual([nextYear]);
  });

  it('reads the ISO date of an old Bite and drops one without a date', () => {
    const old = bite({
      createdAtTimestamp: undefined,
      createdAt: '2026-03-01T12:00:00Z',
    });
    const undated = bite({ createdAtTimestamp: undefined });

    expect(bitesOfYear([old, undated], YEAR)).toEqual([old]);
  });
});

describe('yearRecapSlides', () => {
  it('gives one bare Bite two slides', () => {
    expect(kindsOf([bite()])).toEqual(['year', 'tribe']);
  });

  it('gives a member without a Bite in the year the tribe alone', () => {
    const before = bite({ createdAtTimestamp: Date.UTC(2025, 5, 1) });

    expect(kindsOf([])).toEqual(['tribe']);
    expect(kindsOf([before])).toEqual(['tribe']);
  });

  it('keeps the order of the slides', () => {
    const full = { rating: 4, tags: ['ramen'], thumbup: 1 };
    const bites = [
      bite({ ...full, taggedUserIds: ['ana'] }),
      bite(full),
      bite(full),
    ];

    expect(kindsOf(bites, new Set(['ana']))).toEqual([
      'year',
      'bestDish',
      'taste',
      'foodieType',
      'crowdFavourite',
      'table',
      'tribe',
    ]);
  });

  it('counts countries and cities, and leaves out a pending address', () => {
    const slides = yearRecapSlides(
      [
        bite({ countryCode: 'CH', city: 'Bern' }),
        bite({ countryCode: 'ch', city: ' bern ' }),
        bite({ countryCode: 'US', city: 'Bern' }),
        bite({ addressStatus: 'pending' }),
      ],
      YEAR,
      NOBODY,
    );

    expect(slideOf(slides, 'year')).toMatchObject({
      biteCount: 4,
      countryCount: 2,
      cityCount: 2,
    });
  });

  it('shows only accepted photos, the nine newest', () => {
    const accepted = Array.from({ length: 10 }, () =>
      bite({ imageStatus: 'uploaded' }),
    );
    const refused = bite({ imageStatus: 'refused' });
    const year = slideOf(
      yearRecapSlides([...accepted, refused], YEAR, NOBODY),
      'year',
    );

    expect(year?.newestBite).toBe(refused);
    expect(year?.photoBites).toEqual(accepted.slice(1).reverse());
  });

  it('takes the newer of two equally rated dishes', () => {
    const older = bite({ rating: 5 });
    const newer = bite({ rating: 5 });
    const lower = bite({ rating: 3 });

    for (const order of [
      [older, newer, lower],
      [lower, newer, older],
    ]) {
      expect(
        slideOf(yearRecapSlides(order, YEAR, NOBODY), 'bestDish')?.bite,
      ).toBe(newer);
    }
  });

  it('sums the three reactions for the crowd favourite', () => {
    const one = bite({ thumbup: 3 });
    const sum = bite({ thumbup: 1, drooling: 2, mindblown: 1 });

    expect(
      slideOf(yearRecapSlides([one, sum], YEAR, NOBODY), 'crowdFavourite'),
    ).toEqual({ kind: 'crowdFavourite', bite: sum, reactionCount: 4 });
  });

  it('counts a tag once per Bite, whatever its case, as last typed', () => {
    const slides = yearRecapSlides(
      [bite({ tags: ['ramen', '#Ramen', 'once'] }), bite({ tags: ['#Ramen'] })],
      YEAR,
      NOBODY,
    );

    expect(slideOf(slides, 'taste')).toEqual({
      kind: 'taste',
      tags: [{ tag: 'Ramen', biteCount: 2 }],
    });
  });

  it('keeps the three most used tags', () => {
    const tags = ['a', 'b', 'c', 'd'];
    const bites = [bite({ tags }), bite({ tags }), bite({ tags: ['d'] })];
    const taste = slideOf(yearRecapSlides(bites, YEAR, NOBODY), 'taste');

    expect(taste?.tags).toHaveLength(3);
    expect(taste?.tags[0]).toEqual({ tag: 'd', biteCount: 3 });
  });

  it('finds the most visited place by restaurant, or by name and city', () => {
    const linked = { restaurantId: 'r1', place: 'Zum Löffel', city: 'Cologne' };
    const photographed = bite({ ...linked, imageStatus: 'uploaded' });
    const slides = yearRecapSlides(
      [
        photographed,
        bite({ ...linked, place: 'Löffel' }),
        bite({ ...linked }),
        bite({ place: 'Corner', city: 'Bern' }),
        bite({ place: ' corner ', city: 'bern' }),
        bite({ place: 'Corner', city: 'Basel' }),
      ],
      YEAR,
      NOBODY,
    );

    expect(slideOf(slides, 'taste')?.place).toEqual({
      name: 'Zum Löffel',
      city: 'Cologne',
      biteCount: 3,
      photoBite: photographed,
    });
  });

  it('shows the three people tagged most often whom the member may see', () => {
    const bites = [
      bite({ taggedUserIds: ['hidden', 'ana', 'ben'] }),
      bite({ taggedUserIds: ['hidden', 'ana', 'cleo'] }),
      bite({ taggedUserIds: ['hidden', 'dan'] }),
    ];
    const visible = new Set(['ana', 'ben', 'cleo', 'dan']);

    expect(yearRecapPeople(bites, YEAR)[0]).toEqual({
      userId: 'hidden',
      biteCount: 3,
    });
    expect(
      slideOf(yearRecapSlides(bites, YEAR, visible), 'table')?.people,
    ).toEqual([
      { userId: 'ana', biteCount: 2 },
      { userId: 'dan', biteCount: 1 },
      { userId: 'cleo', biteCount: 1 },
    ]);
    expect(kindsOf(bites)).not.toContain('table');
  });
});

describe('foodieTypeOf', () => {
  const inCountry = (countryCode: string, place?: string): Bite =>
    bite({ countryCode, ...(place ? { place } : {}) });

  it('has no type under three Bites and always one from three', () => {
    expect(foodieTypeOf([bite(), bite()])).toBeUndefined();
    expect(foodieTypeOf([bite(), bite(), bite()])).toBeDefined();
  });

  it('lets the first rule that fits decide', () => {
    const bites = [
      inCountry('CH', 'Same'),
      inCountry('CH', 'Same'),
      inCountry('CH', 'Same'),
      inCountry('DE'),
      inCountry('TR'),
    ];

    expect(foodieTypeOf(bites)).toBe('globetrotter');
    expect(foodieTypeOf(bites.slice(0, 4))).toBe('loyalRegular');
  });

  it('calls a new place every time an explorer, and the rest food lovers', () => {
    const twice = [bite({ place: 'Same' }), bite({ place: 'Same' })];

    expect(foodieTypeOf([bite(), bite(), bite()])).toBe('explorer');
    expect(foodieTypeOf([...twice, bite()])).toBe('foodLover');
    expect(foodieTypeOf([bite({ place: '' }), bite(), bite()])).toBe(
      'foodLover',
    );
  });

  it('never reads tags or dietary labels', () => {
    const bites = [bite(), bite(), bite()];
    const labelled = bites.map((one): Bite => ({
      ...one,
      tags: ['halal', 'streetfood'],
      dietaryLabels: ['vegan'],
    }));

    expect(foodieTypeOf(labelled)).toBe(foodieTypeOf(bites));
  });
});

describe('isYearRecapOpen', () => {
  it('is open from the first moment until the closing one', () => {
    const dates = { opensAtTimestamp: 100, closesAtTimestamp: 200 };

    expect(
      [99, 100, 199, 200].map((now) => isYearRecapOpen(dates, now)),
    ).toEqual([false, true, true, false]);
  });
});

describe('yearRecapCard', () => {
  it('holds the three newest photos that may be shown', () => {
    const photographed = Array.from({ length: 4 }, () =>
      bite({ imageStatus: 'uploaded' }),
    );
    const refused = bite({ imageStatus: 'refused' });

    expect(yearRecapCard([...photographed, refused], YEAR)).toEqual({
      year: YEAR,
      hasBites: true,
      photoBites: photographed.slice(1).reverse(),
    });
  });

  it('says when the year holds no Bite', () => {
    const before = bite({ createdAtTimestamp: Date.UTC(2025, 5, 1) });

    expect(yearRecapCard([before], YEAR)).toEqual({
      year: YEAR,
      hasBites: false,
      photoBites: [],
    });
  });
});
