import { applicationConfig, Meta, StoryObj } from '@storybook/angular';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { DietaryFilterComponent } from '../dietary-filter.component';

addNecessaryIcons();

/** The dietary filter's chip (GitHub issue #2200). */
export default {
  title: 'Components/Dietary Filter',
  component: DietaryFilterComponent,
  decorators: [
    applicationConfig({
      providers: [provideIonicAngular(getIonicConfig())],
    }),
  ],
} as Meta<DietaryFilterComponent>;

type Story = StoryObj<DietaryFilterComponent>;

/** On, naming the member's choices. */
export const On: Story = {
  args: {
    labels: ['vegan', 'gluten-free'],
    settings: { enabled: true, source: 'reported' },
  },
};

/** Switched off: the chip says so rather than naming the choices. */
export const Off: Story = {
  args: {
    ...On.args,
    settings: { enabled: false, source: 'reported' },
  },
};
