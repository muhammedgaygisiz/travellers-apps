import { addNecessaryIcons, APP_TITLE, getIonicConfig } from 'utils';
import type { SearchResult } from 'model';
import { SearchPage } from '../search.page';
import { applicationConfig, Meta, StoryObj } from '@storybook/angular';
import { provideIonicAngular } from '@ionic/angular/standalone';

addNecessaryIcons();

const biteResults: SearchResult[] = [
  {
    category: 'bite',
    value: {
      id: 'bite-1',
      name: 'Butter Chicken',
      place: 'Tandoori House',
      position: { latitude: 46.948, longitude: 7.447 },
    },
  },
  {
    category: 'bite',
    value: {
      id: 'bite-2',
      name: 'Risotto alla Milanese',
      place: 'Ristorante Milano',
      position: { latitude: 47.3769, longitude: 8.5417 },
    },
  },
  {
    category: 'bite',
    value: {
      id: 'bite-3',
      name: 'Croque Monsieur',
      place: 'Le Petit Bistro',
      position: { latitude: 46.2044, longitude: 6.1432 },
    },
  },
];

const countryResults: SearchResult[] = [
  {
    category: 'country',
    value: {
      id: 'bite-1',
      name: 'Fondue Moitié-Moitié',
      place: 'Bern',
      imagePath: 'assets/demo/bite-demo.png',
      position: { latitude: 46.948, longitude: 7.447 },
      rating: 5,
    },
  },
  {
    category: 'country',
    value: {
      id: 'bite-2',
      name: 'Zürcher Geschnetzeltes',
      place: 'Zurich',
      imagePath: 'assets/demo/bite-demo.png',
      position: { latitude: 47.3769, longitude: 8.5417 },
      rating: 4,
    },
  },
  {
    category: 'country',
    value: {
      id: 'bite-3',
      name: 'Not rated yet',
      place: 'Geneva',
      imagePath: 'assets/demo/bite-demo.png',
      position: { latitude: 46.2044, longitude: 6.1432 },
    },
  },
];

export default {
  title: 'Pages/Search',
  component: SearchPage,
  decorators: [
    applicationConfig({
      providers: [
        provideIonicAngular(getIonicConfig()),
        { provide: APP_TITLE, useValue: 'Bite Tribe' },
      ],
    }),
  ],
} as Meta<SearchPage>;

type Story = StoryObj<SearchPage>;
export const Default: Story = {};

export const WithResults: Story = {
  args: {
    selectedCategory: 'bite',
    results: biteResults,
    hasSearched: true,
  },
};

export const EmptyResults: Story = {
  args: {
    selectedCategory: 'bite',
    results: [],
    hasSearched: true,
  },
};

/** Country search before a pick: the searchbar is replaced by the picker. */
export const CountryNotPicked: Story = {
  args: {
    selectedCategory: 'country',
    selectedCountryCode: '',
    results: [],
  },
};

/**
 * After a pick, the field carries the flag and the localized country name. At
 * desktop widths the Bites render as the home feed's cards (GitHub issue
 * #1791).
 */
export const CountryPicked: Story = {
  args: {
    selectedCategory: 'country',
    selectedCountryCode: 'CH',
    results: countryResults,
    hasSearched: true,
  },
};

/**
 * Map view: the page drops its 720px desktop cap so the map runs full width,
 * and rated Bites carry their rating in the marker as they do on every other
 * map. The third Bite is unrated and keeps the plain pin.
 */
export const CountryMapView: Story = {
  args: {
    ...CountryPicked.args,
  },
  play: async ({ canvasElement }) => {
    const toggle = canvasElement.querySelector('ion-toggle');
    toggle?.dispatchEvent(
      new CustomEvent('ionChange', { detail: { checked: true } }),
    );
  },
};

/** Bite results under a member's dietary filter (GitHub issue #2200). */
export const WithDietaryFilter: Story = {
  args: {
    ...WithResults.args,
    selectedCategory: 'bite',
    dietaryLabels: ['vegan', 'halal'],
  },
};
