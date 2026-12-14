import { applicationConfig, Meta, StoryObj } from '@storybook/angular-vite';
import { provideIonicAngular } from '@ionic/angular';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import type { Trip } from 'model';
import { BucketlistTripsComponent } from '../bucketlist-trips.component';

addNecessaryIcons();

/** A Bucket List's trips and "Plan a trip" (GitHub issue #2506). */
export default {
  title: 'Components/Bucket List Trips',
  component: BucketlistTripsComponent,
  decorators: [
    applicationConfig({
      providers: [provideIonicAngular(getIonicConfig())],
    }),
  ],
} as Meta<BucketlistTripsComponent>;

type Story = StoryObj<BucketlistTripsComponent>;

const TRIPS: Trip[] = [
  {
    id: 'bukhara-2025',
    userId: 'user-1',
    title: 'Bukhara',
    startDate: '2025-05-01',
    endDate: '2025-05-09',
  },
  {
    id: 'bukhara-2027',
    userId: 'user-1',
    title: 'Bukhara again',
    startDate: '2027-04-20',
  },
];

/** A list no trip plans from yet: the action alone. */
export const PlanATrip: Story = {
  args: { trips: [] },
};

/** Two journeys to the same city, both planning from the list. */
export const LinkedTrips: Story = {
  args: { trips: TRIPS },
};
