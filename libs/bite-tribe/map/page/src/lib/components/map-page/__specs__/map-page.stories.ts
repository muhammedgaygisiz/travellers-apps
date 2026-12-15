import { applicationConfig, Meta, StoryObj } from '@storybook/angular-vite';
import { MapPageComponent } from '../map-page.component';
import { provideIonicAngular } from '@ionic/angular';
import { addNecessaryIcons, APP_TITLE, getIonicConfig } from 'utils';
import type { Bite, Like, Restaurant } from 'model';

addNecessaryIcons();

export default {
  title: 'Pages/Bitemap',
  component: MapPageComponent,
  decorators: [
    applicationConfig({
      providers: [
        provideIonicAngular(getIonicConfig()),
        { provide: APP_TITLE, useValue: 'Bite Tribe' },
      ],
    }),
  ],
} as Meta<MapPageComponent>;

type Story = StoryObj<MapPageComponent>;
export const Empty: Story = {
  args: {
    isAuthenticated: true,
    enableZoom: false,
    showMyPositionButton: true,
    gpsPosition: {
      latitude: 46.9422564444011,
      longitude: 7.457160053942448,
    },
  },
};

export const WithBites: Story = {
  args: {
    ...Empty.args,
    bites: [
      {
        id: 'bite1',
        name: 'Botanic Breeze',
        image: '',
        price: 0,
        imagePath: 'assets/demo/bite-demo.png',
        place: 'Einstein au Jardin',
        distance: '0.6',
        rating: 3,
        likes: [{ likeType: 'thumbup' } as Like],
        position: {
          longitude: 7.452407777309418,
          latitude: 46.94654339581695,
        },
      } satisfies Bite,
      {
        position: {
          longitude: 7.459679245948792,
          latitude: 46.947513836933084,
        },
        distance: '0.62',
        place: 'Altes Tramdepot',
        rating: 0,
        imagePath: 'assets/demo/bite-demo.png',
        id: 'VTVuwUoOTFqrN3VRnwOO',
        likes: [],
        name: 'Brausmeisterplatte',
        image: '',
        price: 0,
      } satisfies Bite,
    ],
  },
};

// A selected Bite opens in a side panel on a wide screen (laptop) and in the
// snap drawer on a phone (iphone7). Markers stay blank in Loki's Chrome; the
// panel and the drawer are what these references guard.
export const WithSelectedBite: Story = {
  args: {
    ...WithBites.args,
    selectedBite: WithBites.args?.bites?.[0],
  },
};

const tripStop = (
  id: string,
  name: string,
  latitude: number,
  longitude: number,
): Bite =>
  ({
    id,
    name,
    userId: 'user-1',
    position: { latitude, longitude },
    place: name,
    rating: 0,
    imagePath: 'assets/demo/bite-demo.png',
    likes: [] as Like[],
    image: '',
    price: 0,
  }) as Bite;

// A trip's route: its Bites numbered from 1 for the oldest and joined in that
// order (issue #2355). Loki's Chrome paints neither the markers nor the line,
// so a reference would guard nothing; the story is for looking at.
export const TripRoute: Story = {
  parameters: { loki: { skip: true } },
  args: {
    isAuthenticated: true,
    enableZoom: false,
    bites: [
      tripStop('bangkok', 'Pad Thai', 13.7563, 100.5018),
      tripStop('chiang-mai', 'Khao Soi', 18.7883, 98.9853),
      tripStop('hanoi', 'Pho', 21.0278, 105.8342),
    ],
    markerLabels: { bangkok: '1', 'chiang-mai': '2', hanoi: '3' },
    showRoute: true,
    clusterMarkers: false,
  },
};

// The route with the plan's spots still to try beside it, and the legend that
// tells them apart (issue #2504). Skipped in Loki for the route's reason.
export const TripRouteWithSpots: Story = {
  parameters: { loki: { skip: true } },
  args: {
    ...TripRoute.args,
    spots: [
      { id: 'jay-fai', latitude: 13.7527, longitude: 100.5047 },
      { id: 'mae-manee', latitude: 18.8074, longitude: 98.9836 },
    ],
  },
};

// A trip that has spots and no Bites yet: the map opens on the spots.
export const TripSpotsOnly: Story = {
  parameters: { loki: { skip: true } },
  args: {
    isAuthenticated: true,
    enableZoom: false,
    bites: [],
    showRoute: true,
    clusterMarkers: false,
    spots: [
      { id: 'jay-fai', latitude: 13.7527, longitude: 100.5047 },
      { id: 'thip-samai', latitude: 13.7528, longitude: 100.5049 },
    ],
  },
};

/** The home map under a member's dietary filter (GitHub issue #2200). */
export const WithDietaryFilter: Story = {
  args: {
    ...WithBites.args,
    dietaryLabels: ['vegan'],
  },
};

const vendor = (
  id: string,
  name: string,
  latitude: number,
  longitude: number,
): Restaurant =>
  ({
    id,
    name,
    mobile: true,
    categories: ['food-truck'],
    position: { latitude: 46.95, longitude: 7.44 },
    currentPosition: {
      latitude,
      longitude,
      mode: 'manual',
      // Relative to now, so the vendor reads as standing there whenever the
      // story renders; no time is shown on the map.
      setAtTimestamp: Date.now() - 60 * 60 * 1000,
      staleAtTimestamp: Date.now() + 60 * 60 * 1000,
    },
  }) as Restaurant;

/**
 * The home feed's map view with its "Food trucks" layer off, the default
 * (GitHub issue #2343): the map is as it was, beside the dietary filter.
 */
export const WithFoodTrucksLayerOff: Story = {
  args: {
    ...WithDietaryFilter.args,
    showFoodTrucksLayer: true,
    foodTrucksLayer: false,
    vendors: [],
  },
};

/** The layer on: each mobile vendor at its current position, in its own marker. */
export const WithFoodTrucksLayerOn: Story = {
  args: {
    ...WithFoodTrucksLayerOff.args,
    foodTrucksLayer: true,
    vendors: [
      vendor('taco-rueda', 'Taco Rueda', 46.9445, 7.4555),
      vendor('banh-mi-bike', 'Bánh Mì Bike', 46.9468, 7.4499),
    ],
  },
};
