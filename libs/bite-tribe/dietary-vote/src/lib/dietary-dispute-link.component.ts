import { ChangeDetectionStrategy, Component, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/**
 * `Disagree?` (GitHub issue #2414): the way into the dispute sheet below a
 * Bite's or a dish's labels, beside a tap on a label itself. The caller decides
 * who sees it; the callable still refuses whoever may not dispute.
 */
@Component({
  selector: 'bt-dietary-dispute-link',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="link"
      data-testid="dietary-dispute-link"
      (click)="disputeClick.emit()"
    >
      {{ 'dietary-dispute-link' | transloco }}
    </button>
  `,
  styles: `
    :host {
      display: block;
    }

    .link {
      padding: 0;
      border: none;
      background: none;
      color: var(--ion-color-medium-shade);
      font: inherit;
      font-size: 0.75rem;
      text-decoration: underline;
      cursor: pointer;
    }
  `,
})
export class DietaryDisputeLinkComponent {
  readonly disputeClick = output<void>();
}
