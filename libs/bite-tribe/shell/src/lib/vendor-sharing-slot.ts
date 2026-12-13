import { ChangeDetectionStrategy, Component } from '@angular/core';
import { VendorSharingBannerContainer } from 'bite-tribe/vendor-sharing';

/**
 * Where the app puts the "Sharing <vendor>'s location" banner (GitHub issue
 * #2345). Deferred so the sharing code stays out of the start-up bundle, which
 * sits at its budget: sharing only starts from the profile, long after the app
 * is idle. The banner is imported here alone, so it gets its own chunk.
 */
@Component({
  selector: 'bt-vendor-sharing-slot',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [VendorSharingBannerContainer],
  template: `
    @defer (on idle) {
      <bt-vendor-sharing-banner />
    }
  `,
})
export class VendorSharingSlot {}
