import { applicationConfig, Meta, StoryObj } from '@storybook/angular-vite';
import { provideIonicAngular } from '@ionic/angular';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import type { Bite, Bucketlist, Spot } from 'model';
import { planItemsOf } from 'bite-tribe/home-data-access';
import { TripPlanComponent } from '../trip-plan.component';
import { SpotSheetComponent } from 'bite-tribe-common/spot';
import { PlanListComponent } from '../../plan-list/plan-list.component';
import { BucketlistPickerComponent } from '../bucketlist-picker.component';
import { TripTabsComponent } from '../trip-tabs.component';

addNecessaryIcons();

const list = (id: string, name: string, bites: number): Bucketlist =>
  ({
    id,
    userId: 'owner',
    name,
    biteIds: Array.from({ length: bites }, (_, index) => `${id}-${index}`),
  }) as Bucketlist;

const providers = [
  applicationConfig({ providers: [provideIonicAngular(getIonicConfig())] }),
];

/** A trip's Plan tab (issue #2501, canvas screens 1a and 1b). */
export default {
  title: 'Trips/Plan',
  component: TripPlanComponent,
  decorators: providers,
} as Meta<TripPlanComponent>;

type Story = StoryObj<TripPlanComponent>;

/** No plan yet: create one named after the trip, or use a Bucket List. */
export const EmptyPlan: Story = {
  args: { plan: null },
};

/** Flat-coloured stand-ins for Bite photos, so Loki compares them steadily. */
const photo = (colour: string): string =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="${colour}"/></svg>`,
  )}`;

const here = { latitude: 13.7563, longitude: 100.5018 };

const spot = (
  placeId: string,
  name: string,
  address: string,
  latitude: number,
  longitude: number,
  addedAtTimestamp: number,
): Spot => ({
  placeId,
  name,
  address,
  position: { latitude, longitude },
  addedAt: new Date(addedAtTimestamp).toISOString(),
  addedAtTimestamp,
});

const jayFai = spot(
  'jay-fai',
  'Jay Fai',
  'Maha Chai Rd, Bangkok',
  13.7527,
  100.5047,
  3,
);
const thipSamai = spot(
  'thip-samai',
  'Thip Samai',
  'Maha Chai Rd, Bangkok',
  13.7528,
  100.5049,
  2,
);
const maeManee = spot(
  'mae-manee',
  'Khao Soi Mae Manee',
  'Chang Phueak, Chiang Mai',
  18.8074,
  98.9836,
  1,
);

const listBite = (
  id: string,
  name: string,
  place: string,
  colour: string,
  latitude: number,
  longitude: number,
): Bite =>
  ({
    id,
    name,
    place,
    image: '',
    imagePath: photo(colour),
    position: { latitude, longitude },
  }) as Bite;

const thai = {
  ...list('thai', 'Thailand street food', 0),
  biteIds: ['mango', 'boat-noodles'],
  triedOutBites: [{ biteId: 'boat-noodles' }],
  spots: [jayFai, thipSamai, maeManee],
} as Bucketlist;

/** The owner's Bite at Thip Samai, which marks that spot tried. */
const ownPadThai = {
  id: 'own-pad-thai',
  name: 'Pad thai',
  place: 'Thip Samai',
  position: thipSamai.position,
} as Bite;

const items = planItemsOf(
  thai,
  [
    listBite(
      'mango',
      'Mango sticky rice',
      'Mae Varee',
      '#f2c14e',
      13.7441,
      100.5486,
    ),
    listBite(
      'boat-noodles',
      'Boat noodles',
      'Doy Kuay Teow Reua',
      '#8c5a3c',
      13.7649,
      100.5383,
    ),
  ],
  [ownPadThai],
  here,
);

/**
 * A linked plan as one list (#2503): open spots and Bites nearest first, then
 * what was tried - a spot tried by the owner's Bite and a Bite swiped tried.
 */
export const LinkedPlan: Story = {
  args: { plan: thai, items, triedSpots: 1 },
};

/** The lists are still being read. */
export const LoadingPlan: Story = {
  args: { plan: undefined },
};

/** The sheet that links one of the user's Bucket Lists. */
export const BucketListPicker: StoryObj<BucketlistPickerComponent> = {
  render: (args) => ({
    props: args,
    template: `<bt-bucketlist-picker [bucketlists]="bucketlists" [selectedId]="selectedId" />`,
    moduleMetadata: { imports: [BucketlistPickerComponent] },
  }),
  args: {
    bucketlists: [
      list('cologne', 'Cologne', 1),
      list('thai', 'Thailand street food', 2),
      list('turkey', 'Turkey', 7),
    ],
    selectedId: 'thai',
  },
};

/** The picker for a user who has no Bucket List yet. */
export const BucketListPickerEmpty: StoryObj<BucketlistPickerComponent> = {
  ...BucketListPicker,
  args: { bucketlists: [], selectedId: undefined },
};

/** The tabs, Plan selected; Eaten carries the trip's Bite count. */
export const TabsPlan: StoryObj<TripTabsComponent> = {
  render: (args) => ({
    props: args,
    template: `<bt-trip-tabs [tab]="tab" [eatenCount]="eatenCount" />`,
    moduleMetadata: { imports: [TripTabsComponent] },
  }),
  args: { tab: 'plan', eatenCount: 4 },
};

/** The tabs, Eaten selected. */
export const TabsEaten: StoryObj<TripTabsComponent> = {
  ...TabsPlan,
  args: { tab: 'eaten', eatenCount: 4 },
};

/** A spot opened from the plan: Create Bite here, Navigate, Remove. */
export const SpotSheet: StoryObj<SpotSheetComponent> = {
  render: (args) => ({
    props: args,
    template: `<bt-spot-sheet [spot]="spot" [distance]="distance" />`,
    moduleMetadata: { imports: [SpotSheetComponent] },
  }),
  args: {
    spot: jayFai,
    distance: items.find(({ key }) => key === 'spot:jay-fai')?.distance,
  },
};

/** The Bucket List page's spots: one still to try, one tried with its Bite. */
export const TriedSpot: StoryObj<PlanListComponent> = {
  render: (args) => ({
    props: args,
    template: `<bt-plan-list [items]="items" />`,
    moduleMetadata: { imports: [PlanListComponent] },
  }),
  args: {
    items: items.filter(
      ({ key }) => key === 'spot:jay-fai' || key === 'spot:thip-samai',
    ),
  },
};
