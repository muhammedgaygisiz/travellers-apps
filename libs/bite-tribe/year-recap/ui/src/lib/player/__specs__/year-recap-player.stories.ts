import { applicationConfig, Meta, StoryObj } from '@storybook/angular-vite';
import { provideIonicAngular } from '@ionic/angular';
import type { FoodieType as FoodieTypeId, PublicUser } from 'model';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import {
  bite,
  LONG_NAME,
  LONG_WORD,
  slides,
  totals,
} from '../../__specs__/year-recap.fixtures';
import { YearRecapPlayerComponent } from '../year-recap-player.component';

addNecessaryIcons();

const person = (userId: string, displayName: string): PublicUser => ({
  userId,
  displayName,
  email: '',
  photoUrl: '',
});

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

const foodieType = (type: FoodieTypeId): Story => ({
  args: {
    slides: [
      { kind: 'foodieType', foodieType: type, countryCount: 2, cityCount: 4 },
      { kind: 'tribe' },
    ],
  },
});

/** The slides moving on by themselves: to look at, not to compare. */
export const Playing: Story = {
  args: { active: true },
  parameters: { loki: { skip: true } },
};

export const YourYear: Story = {};
export const BestDish: Story = { args: { startAt: 1 } };
export const YourTaste: Story = { args: { startAt: 2 } };
/** A Globetrotter. Each type has its own character (GitHub issue #2541). */
export const FoodieType: Story = { args: { startAt: 3 } };
export const LoyalRegular: Story = foodieType('loyalRegular');
export const Explorer: Story = foodieType('explorer');
export const FoodLover: Story = foodieType('foodLover');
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
