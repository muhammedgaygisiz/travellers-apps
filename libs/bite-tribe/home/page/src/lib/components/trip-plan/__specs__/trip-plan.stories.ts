import { applicationConfig, Meta, StoryObj } from '@storybook/angular-vite';
import { provideIonicAngular } from '@ionic/angular';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import type { Bucketlist } from 'model';
import { TripPlanComponent } from '../trip-plan.component';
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

/** A linked plan, one of four tried, with its spot (#2502). Bites follow in #2503. */
export const LinkedPlan: Story = {
  args: {
    plan: {
      ...list('thai', 'Thailand street food', 3),
      triedOutBites: [{ biteId: 'thai-0' }],
      spots: [
        {
          placeId: 'jay-fai',
          name: 'Jay Fai',
          address: 'Maha Chai Rd, Bangkok',
          position: { latitude: 13.75, longitude: 100.5 },
          addedAt: '2026-12-14T10:00:00.000Z',
          addedAtTimestamp: 1797242400000,
        },
      ],
    } as Bucketlist,
  },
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
