import { applicationConfig, Meta, StoryObj } from '@storybook/angular';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { VendorSharingCard } from '../vendor-sharing-card';

addNecessaryIcons();

export default {
  title: 'Pages/Profile/Vendor Sharing Card',
  component: VendorSharingCard,
  decorators: [
    applicationConfig({
      providers: [provideIonicAngular(getIonicConfig())],
    }),
  ],
  args: {
    vendorName: 'Bánh Mì Cô Ba',
  },
} as Meta<VendorSharingCard>;

type Story = StoryObj<VendorSharingCard>;

export const Off: Story = {};

export const On: Story = {
  args: { sharing: true },
};

// Asking for access and finding the first position.
export const Starting: Story = {
  args: { starting: true },
};

export const PermissionRefused: Story = {
  args: { problem: 'permission-denied' },
};

// Sharing, but no position reached guests for 2 minutes (GitHub issue #2483).
export const Stalled: Story = {
  args: { sharing: true, stalled: true },
};
