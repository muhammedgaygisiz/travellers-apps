import {
  applicationConfig,
  Meta,
  moduleMetadata,
  StoryObj,
} from '@storybook/angular-vite';
import { IonApp, provideIonicAngular } from '@ionic/angular';
import { TRANSLOCO_LOADER, Translation } from '@jsverse/transloco';
import { Observable, of } from 'rxjs';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { RestaurantSelectorComponent } from '../restaurant-selector.component';

addNecessaryIcons();

export default {
  title: 'Components/Restaurant Selector',
  component: RestaurantSelectorComponent,
  decorators: [
    applicationConfig({
      providers: [provideIonicAngular(getIonicConfig())],
    }),
    moduleMetadata({
      imports: [RestaurantSelectorComponent, IonApp],
    }),
  ],
  args: {
    restaurants: [],
    selectedRestaurant: '',
    googlePlaces: [],
    googlePlacesLoading: false,
    nearbyGooglePlaces: [],
    nearbyGooglePlacesLoading: false,
    userPosition: undefined,
    bitePosition: undefined,
  },
  render: (args) => ({
    props: args,
    template: `
      <ion-app>
        <div style="height: 100vh">
          <lib-restaurant-selector
            [restaurants]="restaurants"
            [selectedRestaurant]="selectedRestaurant"
            [googlePlaces]="googlePlaces"
            [googlePlacesLoading]="googlePlacesLoading"
            [nearbyGooglePlaces]="nearbyGooglePlaces"
            [nearbyGooglePlacesLoading]="nearbyGooglePlacesLoading"
            [userPosition]="userPosition"
            [bitePosition]="bitePosition"
          />
        </div>
      </ion-app>
    `,
  }),
} as Meta<RestaurantSelectorComponent>;

type Story = StoryObj<RestaurantSelectorComponent>;

const googlePlaces = [
  {
    placeId: 'place-1',
    name: 'Sushi Corner',
    address: 'Hauptstraße 12, 10827 Berlin, Germany',
    position: { latitude: 52.49, longitude: 13.35 },
    distance: '0.4',
  },
  {
    placeId: 'place-2',
    name: 'Sushi Palace',
    address: 'Kantstraße 45, 10625 Berlin, Germany',
    position: { latitude: 52.5, longitude: 13.32 },
    distance: '1.8',
  },
];

export const Default: Story = {
  args: {
    restaurants: [
      { name: 'Burger Joint', distance: '2.1' },
      { name: 'Pizza Place', distance: '0.4' },
      { name: 'Sushi Bar', distance: '1.3' },
    ],
    selectedRestaurant: '',
    googlePlaces: [],
    googlePlacesLoading: false,
  },
};

export const WithGooglePlaces: Story = {
  args: {
    restaurants: [],
    selectedRestaurant: '',
    googlePlaces,
    googlePlacesLoading: false,
  },
};

export const GoogleSearchLoading: Story = {
  args: {
    restaurants: [],
    selectedRestaurant: '',
    googlePlaces: [],
    googlePlacesLoading: true,
  },
};

export const NearbyGooglePlaces: Story = {
  args: {
    restaurants: [],
    selectedRestaurant: '',
    googlePlaces: [],
    googlePlacesLoading: false,
    nearbyGooglePlaces: googlePlaces,
    nearbyGooglePlacesLoading: false,
  },
};

export const NearbyGooglePlacesLoading: Story = {
  args: {
    restaurants: [],
    selectedRestaurant: '',
    googlePlaces: [],
    googlePlacesLoading: false,
    nearbyGooglePlaces: [],
    nearbyGooglePlacesLoading: true,
  },
};

/**
 * A name that matches nothing listed, such as a food stand that is not on
 * Google Maps either. The offer to use the typed name sits above the results
 * as an action card, so it is not read as one more search hit. See GitHub
 * issue #2296.
 */
export const AddUnlistedPlace: Story = {
  args: {
    restaurants: [
      { name: 'Burger Joint', distance: '2.1' },
      { name: 'Pizza Place', distance: '0.4' },
    ],
    selectedRestaurant: '',
    googlePlaces: [],
    googlePlacesLoading: false,
  },
  play: async ({ canvasElement }) => {
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
    const searchbar = canvasElement.querySelector('ion-searchbar');
    if (!searchbar) {
      return;
    }
    searchbar.value = 'Food stand';
    searchbar.dispatchEvent(new CustomEvent('ionInput'));
  },
};

/**
 * Two branches of a chain known in one city, typed by name. Both are listed,
 * each with its own distance, and the Google search is still offered below
 * them for a third branch nobody has posted at yet. Before GitHub issue #2498
 * one known branch hid the Google search and stood in for every other.
 */
export const KnownPlaceStillOffersGoogle: Story = {
  args: {
    restaurants: [
      {
        name: "McDonald's",
        distance: '0.4',
        position: { latitude: 53.553, longitude: 10.006 },
      },
      {
        name: "McDonald's",
        distance: '5.2',
        position: { latitude: 53.551, longitude: 9.935 },
      },
      { name: 'Pizza Place', distance: '0.7' },
    ],
    selectedRestaurant: '',
    googlePlaces: [],
    googlePlacesLoading: false,
  },
  play: async ({ canvasElement }) => {
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
    const searchbar = canvasElement.querySelector('ion-searchbar');
    if (!searchbar) {
      return;
    }
    searchbar.value = 'mcdonalds';
    searchbar.dispatchEvent(new CustomEvent('ionInput'));
  },
};

/**
 * The `Posting later` case from GitHub issue #1269: the device is in Bern and
 * the Bite carries a position in Ronda, so every candidate is ~1539 km away and
 * only the distance from the Bite separates them. Both origins are named, and
 * the list is ordered by the Bite rather than by the device.
 */
export const DistanceFromBiteAndUser: Story = {
  args: {
    restaurants: [],
    selectedRestaurant: '',
    googlePlaces: [],
    googlePlacesLoading: false,
    userPosition: { latitude: 46.948, longitude: 7.4474 },
    bitePosition: { latitude: 36.7423, longitude: -5.166 },
    nearbyGooglePlaces: [
      {
        placeId: 'toro-tapas-ronda',
        name: 'Toro Tapas Ronda',
        address: 'Calle Virgen de la Paz 22, 29400 Ronda, Spain',
        position: { latitude: 36.7429, longitude: -5.1668 },
        distance: '1538.8',
      },
      {
        placeId: 'toro-tapas-rmcr',
        name: 'TORO TAPAS RMCR',
        address: 'Plaza de España 1, 29400 Ronda, Spain',
        position: { latitude: 36.7409, longitude: -5.1651 },
        distance: '1539.0',
      },
    ],
    nearbyGooglePlacesLoading: false,
  },
};

// German writes the longest cancel label the app ships and French the longest
// title. No single locale pairs them, so the worst case is stated here instead
// of being reachable through the locale toolbar.
const LONGEST_SHIPPED_LABELS: Translation = {
  'restaurant-selector-cancel': 'Abbrechen',
  'restaurant-selector-title': 'Sélectionner un restaurant',
  'restaurant-selector-search-placeholder': 'Restaurants suchen...',
  'restaurant-selector-start-typing': 'Tippe, um Restaurants zu suchen',
};

/**
 * Replaces the http loader rather than the service, so the real Transloco
 * pipeline still renders the labels and the capture stays offline.
 */
const longestLabelsLoader = {
  getTranslation: (): Observable<Translation> => of(LONGEST_SHIPPED_LABELS),
};

/**
 * The widest header the shipped translations can produce. At the narrow Loki
 * device this is the combination that used to render as
 * `AbbrecheRestaurant auswähl...`, with the cancel action and the title on top
 * of each other and both of them clipped. See GitHub issue #1267.
 */
export const LongestHeaderLabels: Story = {
  decorators: [
    applicationConfig({
      providers: [{ provide: TRANSLOCO_LOADER, useValue: longestLabelsLoader }],
    }),
  ],
  args: {
    restaurants: [
      { name: 'Burger Joint', distance: '2.1' },
      { name: 'Pizza Place', distance: '0.4' },
    ],
    selectedRestaurant: '',
    googlePlaces: [],
    googlePlacesLoading: false,
  },
};
