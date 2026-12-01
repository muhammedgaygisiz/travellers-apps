import { applicationConfig, Meta, StoryObj } from '@storybook/angular';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { addNecessaryIcons, APP_TITLE, getIonicConfig } from 'utils';
import { TripPickerComponent } from '../trip-picker';

addNecessaryIcons();

export default {
  title: 'Creator/Blog Trip Picker',
  component: TripPickerComponent,
  decorators: [
    applicationConfig({
      providers: [
        provideIonicAngular(getIonicConfig()),
        { provide: APP_TITLE, useValue: 'BiteTribe Creator' },
      ],
    }),
  ],
  args: { biteTribeUrl: 'https://bitetribe.app' },
} as Meta<TripPickerComponent>;

type Story = StoryObj<TripPickerComponent>;

/** The creator's trips; the one without Bites is not offered. */
export const Default: Story = {
  args: {
    trips: [
      {
        tripId: 'sea',
        title: 'Southeast Asia 2026',
        startDate: '2026-01-02',
        endDate: '2026-02-14',
        biteCount: 38,
        postCount: 2,
      },
      {
        tripId: 'italy',
        title: 'Italy spring',
        startDate: '2026-04-03',
        endDate: '2026-04-12',
        biteCount: 14,
        postCount: 1,
      },
      {
        tripId: 'kayseri',
        title: 'Kayseri weekend',
        startDate: '2026-10-18',
        biteCount: 1,
        postCount: 0,
      },
      {
        tripId: 'planned',
        title: 'Japan',
        startDate: '2027-03-01',
        biteCount: 0,
        postCount: 0,
      },
    ],
  },
};

/** No trip with Bites: the creator is sent to the BiteTribe app. */
export const WithoutTrips: Story = { args: { trips: [] } };
