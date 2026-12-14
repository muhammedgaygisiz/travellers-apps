import { applicationConfig, Meta, StoryObj } from '@storybook/angular-vite';
import { provideIonicAngular } from '@ionic/angular';
import { BitePlaceComponent } from '../bite-place.component';
import { Bite, Like, Spot } from 'model';
import { addNecessaryIcons, APP_TITLE, getIonicConfig } from 'utils';

addNecessaryIcons();

export default {
  title: 'Pages/Restaurant/Unverified Restaurant',
  component: BitePlaceComponent,
  decorators: [
    applicationConfig({
      providers: [
        provideIonicAngular(getIonicConfig()),
        { provide: APP_TITLE, useValue: 'Bite Tribe' },
      ],
    }),
  ],
} as Meta<BitePlaceComponent>;

type Story = StoryObj<BitePlaceComponent>;

const baseBite: Bite = {
  place: 'Einstein au Jardin',
  distance: '0.6',
  position: {
    longitude: 7.452407777309418,
    latitude: 46.94654339581695,
  },
} as Bite;

export const WithRatedBites: Story = {
  args: {
    bite: baseBite,
    bites: [
      {
        imagePath: 'assets/demo/bite-demo.png',
        name: 'Botanic Breeze',
        place: 'Einstein au Jardin',
        rating: 3,
        likes: [{ likeType: 'thumbup' } as Like],
        distance: '0.6',
        price: '9',
        currency: 'CHF',
      } as unknown as Bite,
      {
        imagePath: 'assets/demo/bite-demo.png',
        name: 'Aperol Spritz',
        place: 'Einstein au Jardin',
        rating: 4,
        distance: '0.6',
        price: '11',
        currency: 'CHF',
      } as unknown as Bite,
    ],
  },
};

export const WithoutRatedBites: Story = {
  args: {
    bite: baseBite,
    bites: [
      {
        name: 'Botanic Breeze',
        place: 'Einstein au Jardin',
        rating: 0,
        distance: '0.6',
        price: '9',
        currency: 'CHF',
      } as unknown as Bite,
      {
        name: 'Aperol Spritz',
        place: 'Einstein au Jardin',
        distance: '0.6',
        price: '11',
        currency: 'CHF',
      } as unknown as Bite,
    ],
  },
};

/**
 * The place's Bites have not arrived. The page holds a skeleton instead of the
 * "not verified" banner next to an empty name and rating. See GitHub issue
 * #2125.
 */
export const Loading: Story = {
  args: {
    bite: undefined,
    bites: [],
    bitesLoading: true,
  },
};

/**
 * The Bite this place was opened from is gone, so the place has nothing to
 * show. The page says so and offers a way back. See GitHub issue #2125.
 */
export const NotFound: Story = {
  args: {
    bite: undefined,
    bites: [],
    notFound: true,
  },
};

/** A plan's spot opened as its place, with the spot's actions (#2506). */
export const FromSpot: Story = {
  args: {
    spot: {
      placeId: 'g-1',
      name: 'Wengihaus',
      address: 'Gerberngasse 9, 4500 Solothurn, Switzerland',
      position: { latitude: 47.2069, longitude: 7.5376 },
    } as Spot,
    spotDistance: '30.12',
    bites: [],
  },
};
