import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { IonIcon } from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';

/**
 * The bar that says a vendor's position is being shared from this phone, with
 * Stop (GitHub issue #2345). It shows on every page while sharing is on, and
 * turns amber while no position reaches guests (GitHub issue #2483).
 */
@Component({
  selector: 'bt-vendor-sharing-banner-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon, TranslocoPipe],
  template: `
    <div
      class="vendor-sharing-banner"
      [class.vendor-sharing-banner--stalled]="stalled()"
      role="status"
    >
      <ion-icon
        class="vendor-sharing-banner__icon"
        [name]="stalled() ? 'warning-outline' : 'navigate-outline'"
        aria-hidden="true"
      />
      <span
        class="vendor-sharing-banner__text"
        data-testid="vendor-sharing-banner-text"
        >{{
          (stalled()
            ? 'vendor-sharing-banner-stalled'
            : 'vendor-sharing-banner'
          ) | transloco: { vendor: vendorName() }
        }}</span
      >
      <button
        type="button"
        class="vendor-sharing-banner__stop"
        data-testid="vendor-sharing-banner-stop"
        (click)="stopClick.emit()"
      >
        {{ 'vendor-sharing-stop' | transloco }}
      </button>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .vendor-sharing-banner {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      box-sizing: border-box;
      height: var(--bt-vendor-sharing-bar-height, 2.75rem);
      padding: 0 0.75rem;
      background: var(--ion-color-success);
      color: var(--ion-color-success-contrast);
      font-size: 0.9rem;
    }

    .vendor-sharing-banner--stalled {
      background: var(--ion-color-warning);
      color: var(--ion-color-warning-contrast);
    }

    .vendor-sharing-banner__icon {
      flex: 0 0 auto;
      font-size: 1.1rem;
    }

    .vendor-sharing-banner__text {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      font-weight: 600;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .vendor-sharing-banner__stop {
      flex: 0 0 auto;
      padding: 0.3rem 0.9rem;
      border: 1px solid currentColor;
      border-radius: 999px;
      background: transparent;
      color: inherit;
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
  `,
})
export class VendorSharingBannerComponent {
  vendorName = input.required<string>();
  /** No position reached guests for 2 minutes while sharing. */
  stalled = input(false);

  readonly stopClick = output<void>();
}
