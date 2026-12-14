import { applicationConfig, Meta, StoryObj } from '@storybook/angular-vite';
import { IonApp, provideIonicAngular } from '@ionic/angular';
import type { GooglePlace, Restaurant, Spot } from 'model';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { AddSpotComponent } from '../add-spot.component';
import { SpotListComponent } from '../../spot-list/spot-list.component';

addNecessaryIcons();

const googlePlaces: GooglePlace[] = [
  {
    placeId: 'khao-soi-khun-yai',
    name: 'Khao Soi Khun Yai',
    address: 'Sri Poom 8 Alley, Chiang Mai',
    position: { latitude: 18.7953, longitude: 98.9846 },
  },
  {
    placeId: 'khao-soi-islam',
    name: 'Khao Soi Islam',
    address: 'Charoen Prathet Rd, Chiang Mai',
    position: { latitude: 18.7861, longitude: 99.0011 },
  },
];

const knownRestaurants = [
  {
    id: 'mae-manee',
    name: 'Khao Soi Mae Manee',
    position: { latitude: 18.8073, longitude: 98.9835 },
    address: { street: 'Chang Phueak', city: 'Chiang Mai' },
  },
] as Restaurant[];

/** Waits for Ionic to render, as a play function otherwise finds nothing. */
const frames = (): Promise<void> =>
  new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );

/** "Add spot" on a trip's plan (issue #2502, canvas screens 1d and 1e). */
export default {
  title: 'Trips/Add Spot',
  component: AddSpotComponent,
  decorators: [
    applicationConfig({ providers: [provideIonicAngular(getIonicConfig())] }),
  ],
  render: (args) => ({
    props: args,
    template: `
      <ion-app>
        <div style="height: 100vh">
          <bt-add-spot
            [googlePlaces]="googlePlaces"
            [knownRestaurants]="knownRestaurants"
            [initialView]="initialView"
          />
        </div>
      </ion-app>
    `,
    moduleMetadata: { imports: [AddSpotComponent, IonApp] },
  }),
  args: { googlePlaces: [], knownRestaurants: [], initialView: 'list' },
} as Meta<AddSpotComponent>;

type Story = StoryObj<AddSpotComponent>;

/** Before typing: no "add as new place" row, since a spot needs a real place. */
export const Empty: Story = {};

/**
 * "khao soi" searched on Google from home: the known BiteTribe restaurant
 * above the Google results, and the Google search still on offer.
 */
export const ListOfResults: Story = {
  args: { googlePlaces, knownRestaurants },
  play: async ({ canvasElement }) => {
    await frames();
    const searchbar = canvasElement.querySelector('ion-searchbar');

    if (!searchbar) {
      return;
    }

    searchbar.value = 'khao soi';
    searchbar.dispatchEvent(new CustomEvent('ionInput'));
    await frames();
    canvasElement
      .querySelector<HTMLElement>(
        'ion-item[button] ion-icon[name="logo-google"]',
      )
      ?.closest<HTMLElement>('ion-item')
      ?.click();
  },
};

/**
 * The same results on the map. Leaflet markers never paint in Loki's Chrome,
 * so the map is not captured there.
 */
export const MapOfResults: Story = {
  args: { googlePlaces, knownRestaurants, initialView: 'map' },
  parameters: { loki: { skip: true } },
};

const spot = (
  placeId: string,
  name: string,
  address: string,
  at: number,
): Spot => ({
  placeId,
  name,
  address,
  position: { latitude: 18.8, longitude: 98.98 },
  addedAt: new Date(at).toISOString(),
  addedAtTimestamp: at,
});

/** A list's spots, newest first, under "Add spot". */
export const SpotList: StoryObj<SpotListComponent> = {
  render: (args) => ({
    props: args,
    template: `<bt-spot-list [spots]="spots" />`,
    moduleMetadata: { imports: [SpotListComponent] },
  }),
  args: {
    spots: [
      spot('jay-fai', 'Jay Fai', 'Maha Chai Rd, Bangkok', 1),
      spot('mae-manee', 'Khao Soi Mae Manee', 'Chang Phueak, Chiang Mai', 2),
    ],
  },
};
