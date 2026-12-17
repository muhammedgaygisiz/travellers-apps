import { applicationConfig, Meta, StoryObj } from '@storybook/angular-vite';
import { provideIonicAngular } from '@ionic/angular';
import type { Bite, PublicUser, YearRecapSlide, YearRecapTotals } from 'model';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { YearRecapPlayerComponent } from '../year-recap-player.component';

addNecessaryIcons();

/** Photos come from the local demo asset, so no reference needs the network. */
const bite = (id: string, fields: Partial<Bite> = {}): Bite =>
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

const person = (userId: string, displayName: string): PublicUser => ({
  userId,
  displayName,
  email: '',
  photoUrl: '',
});

const LONG_WORD = 'Rindfleischetikettierungsüberwachungsaufgabenübertragung';
const LONG_NAME = `${LONG_WORD} with caramelised onions, pickled red cabbage and a very long story behind it`;

const totals: YearRecapTotals = {
  year: 2026,
  opensAtTimestamp: 0,
  closesAtTimestamp: 1,
  biteCount: 1940,
  countryCount: 41,
  cityCount: 212,
  updatedAtTimestamp: 0,
};

const slides: YearRecapSlide[] = [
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

/**
 * The year-end recap, one story per slide. All but `Playing` are stopped, so
 * the bars stand still and a reference never catches the next slide.
 */
const meta: Meta<YearRecapPlayerComponent> = {
  title: 'Pages/Year Recap',
  component: YearRecapPlayerComponent,
  decorators: [
    applicationConfig({ providers: [provideIonicAngular(getIonicConfig())] }),
  ],
  render: (args) => ({
    props: args,
    template: `
      <div style="height: 100vh">
        <bt-year-recap-player
          [slides]="slides"
          [totals]="totals"
          [people]="people"
          [startAt]="startAt"
          [active]="active"
        />
      </div>
    `,
  }),
  args: {
    slides,
    totals,
    people: [
      person('ana', 'Ana'),
      person('ben', 'Ben'),
      person('chloe', 'Chloé'),
    ],
    startAt: 0,
    active: false,
  },
};

export default meta;

type Story = StoryObj<YearRecapPlayerComponent>;

/** The slides moving on by themselves: to look at, not to compare. */
export const Playing: Story = {
  args: { active: true },
  parameters: { loki: { skip: true } },
};

export const YourYear: Story = {};
export const BestDish: Story = { args: { startAt: 1 } };
export const YourTaste: Story = { args: { startAt: 2 } };
export const FoodieType: Story = { args: { startAt: 3 } };
export const CrowdFavourite: Story = { args: { startAt: 4 } };
/** Never shared, and says so. */
export const YourTable: Story = { args: { startAt: 5 } };
export const TheTribesYear: Story = { args: { startAt: 6 } };

/** One Bite without rating, tags or reactions: two slides and two bars. */
export const OneBite: Story = {
  args: {
    slides: [
      {
        kind: 'year',
        biteCount: 1,
        countryCount: 1,
        cityCount: 1,
        newestBite: bite('zopf', { name: 'Zopf', city: 'Bern' }),
        photoBites: [bite('zopf')],
      },
      { kind: 'tribe' },
    ],
  },
};

/** Without a Bite in the year, the tribe's slide is the whole recap. */
export const WithoutABite: Story = { args: { slides: [{ kind: 'tribe' }] } };

/** The longest names still end inside the slide. */
export const LongDishName: Story = {
  args: {
    slides: [
      {
        kind: 'bestDish',
        bite: bite('long', { name: LONG_NAME, place: LONG_NAME, rating: 4 }),
      },
      { kind: 'tribe' },
    ],
  },
};

export const LongTagsAndPlace: Story = {
  args: {
    slides: [
      {
        kind: 'taste',
        tags: [
          { tag: LONG_WORD, biteCount: 9 },
          { tag: LONG_WORD + '2', biteCount: 6 },
          { tag: LONG_WORD + '3', biteCount: 4 },
        ],
        place: {
          name: LONG_NAME,
          city: LONG_WORD,
          biteCount: 5,
          photoBite: bite('spot'),
        },
      },
      { kind: 'tribe' },
    ],
  },
};
