import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { IonIcon } from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { warningOutline } from 'ionicons/icons';

/**
 * How many diners disagree with a label (GitHub issue #2414), inside the
 * label's own chip: a warning sign and the number, in the warning colour, or
 * in the danger colour once the disputes marked the label. Screen readers
 * hear it in words, since the sign and a struck-through chip say nothing to
 * them. Renders nothing while nobody disagrees.
 */
@Component({
  selector: 'bt-dietary-dispute-badge',
  imports: [IonIcon, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (count() > 0) {
      <span
        class="badge"
        [class.badge-marked]="marked()"
        data-testid="dietary-dispute-badge"
      >
        <ion-icon name="warning-outline" aria-hidden="true" />
        <span aria-hidden="true">{{ count() }}</span>
        <span class="sr-only">
          {{ summaryKey() | transloco: { count: count() } }}
          @if (marked()) {
            {{ 'dietary-disputed-by-diners' | transloco }}
          }
        </span>
      </span>
    }
  `,
  styles: `
    /* A box of its own, not display: contents, whose 0,0 box would pull a
    screenshot's crop up to the page top; none at all while nobody disagrees,
    so an empty badge takes no gap in the chip. */
    :host {
      display: inline-flex;
    }

    :host(:empty) {
      display: none;
    }

    .badge {
      display: inline-flex;
      align-items: center;
      gap: 0.1rem;
      color: var(--ion-color-warning-shade);
      font-weight: 600;
    }

    .badge-marked {
      color: var(--ion-color-danger);
    }

    /* In step with the chip's own type, compact on a menu or not. */
    ion-icon {
      font-size: 1.05em;
    }

    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
    }
  `,
})
export class DietaryDisputeBadgeComponent {
  /** How many diners disputed the label. */
  count = input(0);

  /** Whether the disputes reached the threshold and marked the label. */
  marked = input(false);

  protected readonly summaryKey = computed(() =>
    this.count() === 1
      ? 'dietary-dispute-summary-one'
      : 'dietary-dispute-summary-other',
  );

  constructor() {
    addIcons({ warningOutline });
  }
}
