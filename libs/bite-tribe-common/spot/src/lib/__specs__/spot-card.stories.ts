import { applicationConfig, Meta, StoryObj } from '@storybook/angular-vite';
import { provideIonicAngular } from '@ionic/angular';
import type { Bite, Spot } from 'model';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { SpotCardComponent } from '../spot-card.component';

addNecessaryIcons();

const spot = {
  placeId: 'wengihaus',
  name: 'Wengihaus',
  address: 'Gerberngasse 9, 4500 Solothurn, Switzerland',
} as Spot;

/** A plan's spot as a card beside the Bite cards. */
export default {
  title: 'Components/Spot Card',
  component: SpotCardComponent,
  decorators: [
    applicationConfig({ providers: [provideIonicAngular(getIonicConfig())] }),
  ],
  render: (args) => ({
    props: args,
    template: `<div style="max-width: 400px; padding: 1rem">
      <bt-spot-card [spot]="spot" [distance]="distance" [bite]="bite" [tried]="tried" />
    </div>`,
  }),
} as Meta<SpotCardComponent>;

type Story = StoryObj<SpotCardComponent>;

/** Still to try, with how far it is. */
export const Open: Story = {
  args: { spot, distance: '30.12', tried: false },
};

/** Tried: names the Bite eaten there and steps back. */
export const Tried: Story = {
  args: { spot, bite: { name: 'CheesyThing' } as Bite, tried: true },
};
