import { applicationConfig, Meta, StoryObj } from '@storybook/angular-vite';
import { provideIonicAngular } from '@ionic/angular';
import type { Bite } from 'model';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { DishCardComponent } from '../dish-card.component';

addNecessaryIcons();

/** Bundled with the Storybook build, so Loki never waits on a live image. */
const bite: Bite = {
  id: 'cheesy-thing',
  name: 'CheesyThing',
  image: '',
  imagePath: 'assets/demo/bite-demo.png',
  distance: '30.7',
  place: "Sam's",
  price: 0,
  position: { latitude: 47.207, longitude: 7.537 },
  rating: 5,
  thumbup: 1,
  city: 'Solothurn',
  countryCode: 'CH',
};

/** A plan's saved Bite still to try, in the plan and in the map's panel. */
export default {
  title: 'Components/Dish Card',
  component: DishCardComponent,
  decorators: [
    applicationConfig({ providers: [provideIonicAngular(getIonicConfig())] }),
  ],
  render: (args) => ({
    props: args,
    template: `<div style="max-width: 400px; padding: 1rem">
      <bt-dish-card readonly [bite]="bite" />
    </div>`,
  }),
} as Meta<DishCardComponent>;

type Story = StoryObj<DishCardComponent>;

/** Still to try: the dish badge and the dashed blue outline. */
export const Open: Story = { args: { bite } };
