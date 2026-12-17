import type { Bite, YearRecapSlide, YearRecapTotals } from 'model';

/** Photos come from the local demo asset, so no reference needs the network. */
export const bite = (id: string, fields: Partial<Bite> = {}): Bite =>
  ({
    id,
    name: 'Künefe',
    place: 'Tatlıcı Selim',
    city: 'Istanbul',
    image: '',
    imagePath: 'assets/demo/bite-demo.png',
    imageStatus: 'uploaded',
    ...fields,
  }) as Bite;

export const LONG_WORD =
  'Rindfleischetikettierungsüberwachungsaufgabenübertragung';
export const LONG_NAME = `${LONG_WORD} with caramelised onions, pickled red cabbage and a very long story behind it`;

export const totals: YearRecapTotals = {
  year: 2026,
  opensAtTimestamp: 0,
  closesAtTimestamp: 1,
  biteCount: 1940,
  countryCount: 41,
  cityCount: 212,
  updatedAtTimestamp: 0,
};

export const slides: YearRecapSlide[] = [
  {
    kind: 'year',
    biteCount: 24,
    countryCount: 3,
    cityCount: 7,
    newestBite: bite('0'),
    photoBites: Array.from({ length: 9 }, (_, index) => bite(`${index}`)),
  },
  { kind: 'bestDish', bite: bite('best', { rating: 5 }) },
  {
    kind: 'taste',
    tags: [
      { tag: 'streetfood', biteCount: 9 },
      { tag: 'cheese', biteCount: 6 },
      { tag: 'dessert', biteCount: 4 },
    ],
    place: {
      name: 'Zum Löffel',
      city: 'Cologne',
      biteCount: 5,
      photoBite: bite('spot'),
    },
  },
  {
    kind: 'foodieType',
    foodieType: 'globetrotter',
    countryCount: 3,
    cityCount: 7,
  },
  {
    kind: 'crowdFavourite',
    bite: bite('crowd', {
      name: 'Lahmacun',
      place: 'Usta Cem',
      thumbup: 9,
      drooling: 7,
      mindblown: 2,
    }),
    reactionCount: 18,
  },
  {
    kind: 'table',
    people: [
      { userId: 'ana', biteCount: 6 },
      { userId: 'ben', biteCount: 4 },
      { userId: 'chloe', biteCount: 1 },
    ],
  },
  { kind: 'tribe' },
];
