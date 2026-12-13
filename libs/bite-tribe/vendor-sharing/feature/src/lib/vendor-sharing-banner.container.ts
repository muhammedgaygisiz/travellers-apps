import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  effect,
  inject,
  ViewEncapsulation,
} from '@angular/core';
import { VendorSharingService } from 'bite-tribe/vendor-sharing-data-access';
import { VendorSharingBannerComponent } from './vendor-sharing-banner.component';

/** Set on `<body>` while the banner shows, to make room for it. */
export const VENDOR_SHARING_BODY_CLASS = 'bt-vendor-sharing';

/**
 * The app-wide "Sharing <vendor>'s location" banner (GitHub issue #2345),
 * placed once beside the router outlet.
 *
 * It sits in the status-bar area, above every page, and pushes the pages down
 * rather than covering their headers: while it shows, the outlet starts below
 * it and its pages see no top safe area, since the banner already clears it.
 */
@Component({
  selector: 'bt-vendor-sharing-banner',
  host: { '[class.bt-vendor-sharing-banner--stalled]': 'service.stalled()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [VendorSharingBannerComponent],
  template: `
    @if (service.sharing(); as shared) {
      <bt-vendor-sharing-banner-view
        [vendorName]="shared.name"
        [stalled]="service.stalled()"
        (stopClick)="stop()"
      />
    }
  `,
  styles: `
    bt-vendor-sharing-banner {
      --bt-vendor-sharing-bar-height: 2.75rem;
      position: fixed;
      top: 0;
      right: 0;
      left: 0;
      z-index: 20;
      padding-top: var(--ion-safe-area-top, env(safe-area-inset-top, 0px));
      background: var(--ion-color-success);
    }

    bt-vendor-sharing-banner.bt-vendor-sharing-banner--stalled {
      background: var(--ion-color-warning);
    }

    bt-vendor-sharing-banner:empty {
      display: none;
    }

    body.${VENDOR_SHARING_BODY_CLASS} ion-app > ion-router-outlet {
      top: calc(
        var(--ion-safe-area-top, env(safe-area-inset-top, 0px)) + 2.75rem
      );
      --ion-safe-area-top: 0px;
    }
  `,
})
export class VendorSharingBannerContainer {
  readonly service = inject(VendorSharingService);
  private readonly document = inject(DOCUMENT);

  constructor() {
    effect(() => {
      this.document.body.classList.toggle(
        VENDOR_SHARING_BODY_CLASS,
        !!this.service.sharing(),
      );
    });
  }

  stop(): void {
    void this.service.stop();
  }
}
