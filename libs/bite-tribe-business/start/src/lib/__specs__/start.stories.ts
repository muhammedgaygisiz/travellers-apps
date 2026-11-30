import { provideRouter } from '@angular/router';
import { applicationConfig, Meta, StoryObj } from '@storybook/angular';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { Start } from '../start';

addNecessaryIcons();

export default {
  title: 'Business/Start',
  component: Start,
  decorators: [
    applicationConfig({
      providers: [provideIonicAngular(getIonicConfig()), provideRouter([])],
    }),
  ],
} as Meta<Start>;

type Story = StoryObj<Start>;

/**
 * The signed-out landing page: Log In only, like the admin app's. The account
 * is made in the BiteTribe app and granted the `business` role afterwards
 * (issue #2330).
 */
export const Default: Story = {};
