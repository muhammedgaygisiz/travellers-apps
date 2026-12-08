import { applicationConfig, Meta, StoryObj } from '@storybook/angular';
import { provideIonicAngular } from '@ionic/angular/standalone';
import type { Bite, FollowSuggestion, TribeSlotBite } from 'model';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { TribeSlotComponent } from '../tribe-slot.component';

addNecessaryIcons();

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Photos come from the local demo asset and through `imagePath`, as a Bite
 * uploaded since the Storage migration carries them, so the reference does
 * not depend on the network. Ages are relative to now, so the rendered
 * "3 days ago" stays the same from run to run.
 */
const daysAgo = (days: number): string =>
  new Date(Date.now() - days * DAY_MS).toISOString();

const railBite = (
  id: string,
  name: string,
  author: string,
  distanceInM: number,
  isNew: boolean,
): TribeSlotBite => ({
  bite: {
    id,
    name,
    image: '',
    imagePath: 'assets/demo/bite-demo.png',
    createdAt: daysAgo(1),
  } as Bite,
  author: { userId: author.toLowerCase(), displayName: author },
  distanceInM,
  isNew,
});

const rail: TribeSlotBite[] = [
  railBite('ramen', 'Tonkotsu Ramen', 'Ana', 350, true),
  railBite('pho', 'Pho Bo', 'Ben', 1240, true),
  railBite('burger', 'Smash Burger', 'Chloé', 2600, false),
  railBite('dumplings', 'Xiao Long Bao', 'Dev', 7800, false),
];

const suggestions: FollowSuggestion[] = [
  { userId: 'ana', displayName: 'Ana', biteCount: 12, reason: 'nearby' },
  { userId: 'ben', displayName: 'Ben', biteCount: 4, reason: 'curated' },
  { userId: 'chloe', displayName: 'Chloé', biteCount: 31, reason: 'active' },
];

const meta: Meta<TribeSlotComponent> = {
  title: 'Components/Tribe Slot',
  component: TribeSlotComponent,
  decorators: [
    applicationConfig({
      providers: [provideIonicAngular(getIonicConfig())],
    }),
  ],
  args: {
    suggestions: [],
    suggestionsPending: new Set<string>(),
    suggestionsLoading: false,
    suggestionsDismissible: true,
  },
};

export default meta;

type Story = StoryObj<TribeSlotComponent>;

/** 1. Something new nearby: the rail, nearest first, new ones marked. */
export const Rail: Story = {
  args: { slot: { state: 'rail', newCount: 2, bites: rail } },
};

/** Under three Bites, the rail ends with a card offering people to follow. */
export const RailFewBites: Story = {
  args: { slot: { state: 'rail', newCount: 1, bites: rail.slice(0, 1) } },
};

/** The closing card was tapped: the follow suggestions open under the rail. */
export const RailWithSuggestions: Story = {
  args: {
    slot: { state: 'rail', newCount: 1, bites: rail.slice(0, 1) },
    suggestions,
  },
};

/** 2. Nothing new, tribe nearby: one line with the count and a few faces. */
export const Nearby: Story = {
  args: {
    slot: {
      state: 'nearby',
      count: 7,
      authors: [{ userId: 'ana' }, { userId: 'ben' }, { userId: 'chloe' }],
    },
  },
};

/** 3. Tribe only far away: the most recent Bite's author, city and age. */
export const Far: Story = {
  args: {
    slot: {
      state: 'far',
      bite: {
        id: 'schnitzel',
        name: 'Wiener Schnitzel',
        city: 'Vienna',
        country: 'Austria',
        createdAt: daysAgo(3),
      } as Bite,
      author: { userId: 'tom', displayName: 'Tom' },
    },
  },
};

/**
 * No position - location refused, or the web build before the feed read one -
 * skips the nearby states, so even a Bite next door is named in a line. This
 * one has no place either, and its author's profile is private.
 */
export const WithoutPosition: Story = {
  args: {
    slot: {
      state: 'far',
      bite: { id: 'tacos', name: 'Tacos', createdAt: daysAgo(0.2) } as Bite,
      author: { userId: 'private' },
    },
  },
};

/** 4. No timeline Bite: the follow suggestions card, exactly as before. */
export const Empty: Story = {
  args: { slot: { state: 'empty' }, suggestions },
};
