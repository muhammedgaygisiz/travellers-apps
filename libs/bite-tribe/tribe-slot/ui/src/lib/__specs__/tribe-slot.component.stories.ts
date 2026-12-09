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

const HOUR_MS = 60 * 60 * 1000;

/**
 * A rail Bite posted `hours` ago: within 10 km when `place` is a distance in
 * metres, otherwise eaten in the city `place` names (issue #2470).
 */
const railBite = (
  id: string,
  name: string,
  author: string,
  hours: number,
  place: number | string,
): TribeSlotBite => ({
  bite: {
    id,
    name,
    image: '',
    imagePath: 'assets/demo/bite-demo.png',
    createdAt: new Date(Date.now() - hours * HOUR_MS).toISOString(),
    ...(typeof place === 'string' ? { city: place } : {}),
  } as Bite,
  author: { userId: author.toLowerCase(), displayName: author },
  ...(typeof place === 'number' ? { distanceInM: place } : {}),
  ageMs: hours * HOUR_MS,
  isNew: hours < 2,
  timeLeft: Math.max(0, 1 - hours / 24),
});

const rail: TribeSlotBite[] = [
  railBite('nata', 'Pastel de nata', 'Ana', 0.5, 'Lisbon'),
  railBite('pho', 'Pho Bo', 'Ben', 5, 1240),
  railBite('burger', 'Smash Burger', 'Chloé', 14, 'Berlin'),
  railBite('dumplings', 'Xiao Long Bao', 'Dev', 23, 350),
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

/**
 * 1. Unopened Bites of the last 24 hours, from anywhere, newest first: a
 * distance within 10 km, the city beyond, `New` under 2 hours, and a ring
 * that shrinks to nothing at 24 hours (issue #2470).
 */
export const Rail: Story = {
  args: { slot: { state: 'rail', newCount: 4, bites: rail } },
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

/**
 * 2. Every recent Bite opened or past 24 hours, tribe nearby: one line with
 * the count and a few faces, which opens Your tribe from anywhere on it.
 */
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
 * skips the nearby line, so even a Bite next door is named in a line once
 * nothing is recent. This one has no place either, and its author's profile
 * is private.
 */
export const WithoutPosition: Story = {
  args: {
    slot: {
      state: 'far',
      bite: { id: 'tacos', name: 'Tacos', createdAt: daysAgo(2) } as Bite,
      author: { userId: 'private' },
    },
  },
};

/** 4. No timeline Bite: the follow suggestions card, exactly as before. */
export const Empty: Story = {
  args: { slot: { state: 'empty' }, suggestions },
};
