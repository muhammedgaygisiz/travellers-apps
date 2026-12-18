import { applicationConfig, Meta, StoryObj } from '@storybook/angular-vite';
import { provideIonicAngular } from '@ionic/angular';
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

/** Switched off: only the leaf, struck through, rather than the choices. */
export const Off: Story = {
  args: {
    ...On.args,
    settings: { enabled: false, source: 'reported' },
  },
};
