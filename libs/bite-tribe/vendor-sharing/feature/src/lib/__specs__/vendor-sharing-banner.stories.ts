import { applicationConfig, Meta, StoryObj } from '@storybook/angular';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { VendorSharingBannerComponent } from '../vendor-sharing-banner.component';

addNecessaryIcons();

export default {
  title: 'Shared/Vendor Sharing Banner',
  component: VendorSharingBannerComponent,
  decorators: [
    applicationConfig({
      providers: [provideIonicAngular(getIonicConfig())],
    }),
  ],
} as Meta<VendorSharingBannerComponent>;

type Story = StoryObj<VendorSharingBannerComponent>;

export const Sharing: Story = {
  args: { vendorName: 'Bánh Mì Cô Ba' },
};

// A long name gives way to Stop, which always stays in reach.
export const LongVendorName: Story = {
  args: { vendorName: 'The Original Saigon Night Market Bánh Mì Bicycle' },
};

// No position reached guests for 2 minutes (GitHub issue #2483).
export const Stalled: Story = {
  args: { vendorName: 'Bánh Mì Cô Ba', stalled: true },
};
