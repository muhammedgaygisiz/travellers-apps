import { applicationConfig, Meta, StoryObj } from '@storybook/angular-vite';
import { BiteTribeHomeComponent } from '../home.component';
import { provideIonicAngular } from '@ionic/angular';
import { addNecessaryIcons, APP_TITLE, getIonicConfig } from 'utils';
import type { Bite, TribeSlotBite } from 'model';

addNecessaryIcons();

export default {
  title: 'Pages/Home',
  component: BiteTribeHomeComponent,
  decorators: [
    applicationConfig({
      providers: [
        provideIonicAngular(getIonicConfig()),
        { provide: APP_TITLE, useValue: 'Bite Tribe' },
      ],
    }),
  ],
} as Meta<BiteTribeHomeComponent>;

type Story = StoryObj<BiteTribeHomeComponent>;
export const Empty: Story = {
  args: {
    isAuthenticated: true,
    allTags: ['alkoholfrei', 'non-alcohol', 'bern', 'drink', 'halal'],
  },
};

export const WithBites: Story = {
  args: {
    ...Empty.args,
    bites: [
      {
        id: 'bite1',
        name: 'Botanic Breeze',
        imagePath: 'assets/demo/bite-demo.png',
        place: 'Einstein au Jardin',
        distance: '0.6',
        rating: 3,
        thumbup: 1,
      } as Bite,
    ],
  },
};

/**
 * The feed at desktop widths: two columns from 1024px and three from 1280px,
 * inside a content column that widens past the phone column. Narrow the
 * viewport below 1024px and the same feed falls back to the single column it
 * has always had — the layout is driven by media queries, not by state.
 *
 * Enough Bites to fill more than one row, with titles of different lengths so
 * the row alignment is visible. See GitHub issue #1250.
 */
export const DesktopFeed: Story = {
  args: {
    ...Empty.args,
    bites: [
      'Botanic Breeze',
      'Beef Krapao with a runny fried egg',
      'Boiled beef',
      'Som tam',
      'Mango sticky rice with coconut cream',
      'Massaman curry',
    ].map(
      (name, index) =>
        ({
          id: `bite${index + 1}`,
          name,
          imagePath: 'assets/demo/bite-demo.png',
          place: 'Einstein au Jardin',
          distance: `${index + 1}.4`,
          rating: (index % 5) + 1,
          thumbup: index % 3,
        }) as Bite,
    ),
  },
};

export const Loading: Story = {
  args: {
    ...Empty.args,
    showSpinner: true,
    isBitesLoading: true,
  },
};

/** The account still has to verify its email, so the resend offer is idle. */
export const EmailVerificationPrompt: Story = {
  args: {
    ...Empty.args,
    showEmailVerificationPrompt: true,
  },
};

/** The resend callable is in flight: progress is shown and the tap is blocked. */
export const EmailVerificationResendRunning: Story = {
  args: {
    ...Empty.args,
    showEmailVerificationPrompt: true,
    emailVerificationResendRunning: true,
  },
};

/** A new account that follows nobody yet gets people to follow above the feed (issue #1708). */
export const WithFollowSuggestions: Story = {
  args: {
    ...WithBites.args,
    followSuggestions: [
      { userId: 'ana', displayName: 'Ana', biteCount: 12, reason: 'nearby' },
      { userId: 'ben', displayName: 'Ben', biteCount: 4, reason: 'curated' },
      {
        userId: 'chloe',
        displayName: 'Chloé',
        biteCount: 31,
        reason: 'active',
      },
    ],
  },
};

/**
 * A member with dietary choices: their chip takes a second row of the pinned
 * header, and the tribe slot starts below it instead of under it.
 */
export const WithDietaryFilter: Story = {
  args: {
    ...WithBites.args,
    showFilters: false,
    showSearchChip: true,
    sorting: 'createdAt',
    dietaryLabels: ['vegan'],
    tribeSlot: {
      state: 'nearby',
      count: 3,
      authors: [{ userId: 'ana' }, { userId: 'ben' }],
    },
  },
};

const HOUR_MS = 60 * 60 * 1000;

const railBite = (
  id: string,
  name: string,
  author: string,
  hours: number,
  city: string,
): TribeSlotBite => ({
  bite: {
    id,
    name,
    image: '',
    imagePath: 'assets/demo/bite-demo.png',
    city,
  } as Bite,
  author: { userId: author.toLowerCase(), displayName: author },
  ageMs: hours * HOUR_MS,
  isNew: hours < 2,
  timeLeft: 1 - hours / 24,
});

const recapPhoto = (id: string): Bite =>
  ({ id, image: '', imagePath: 'assets/demo/bite-demo.png' }) as Bite;

/**
 * While the year-end recap is open, its card is the first thing below the
 * pinned header, above the tribe's news (issue #2545). Here with the rail and
 * the dietary chip's second header row.
 */
export const WithRecapCardAndTribeRail: Story = {
  args: {
    ...WithDietaryFilter.args,
    yearRecapCard: {
      year: 2026,
      hasBites: true,
      photoBites: [recapPhoto('a'), recapPhoto('b'), recapPhoto('c')],
    },
    tribeSlot: {
      state: 'rail',
      newCount: 3,
      bites: [
        railBite('nata', 'Pastel de nata', 'Ana', 0.5, 'Lisbon'),
        railBite('pho', 'Pho Bo', 'Ben', 5, 'Hanoi'),
        railBite('burger', 'Smash Burger', 'Chloé', 14, 'Berlin'),
      ],
    },
  },
};

/** The recap card above the tribe's one line, with the dietary chip. */
export const WithRecapCardAndTribeLine: Story = {
  args: {
    ...WithDietaryFilter.args,
    yearRecapCard: WithRecapCardAndTribeRail.args?.yearRecapCard,
  },
};
