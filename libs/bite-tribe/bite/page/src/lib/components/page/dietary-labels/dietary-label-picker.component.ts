import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { IonNote } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { ChipComponent } from 'common/ui/chip';
import {
  DIETARY_LABELS,
  dietaryLabelIncludedBy,
  dietaryLabelsOf,
  includedDietaryLabelsOf,
  needsConfirmWithRestaurantNotice,
  strongestDietaryLabelsOf,
  type DietaryLabel,
} from 'model';

/**
 * The dietary labels field of the Bite form (GitHub issue #2195): one chip per
 * label of the fixed vocabulary, tapped on and off. Separate from the
 * free-text tags, which stay as typed.
 *
 * Optional and local: it needs nothing from the network and validates
 * nothing, so it never stands between the creator and Post, offline
 * included (`RD-QG-1`). What the creator picks is shown as their claim, which
 * the hint says before they pick.
 *
 * A label a picked one includes (GitHub issue #2557) - `vegetarian` and
 * `pescatarian` under `vegan` - shows ticked but muted, and is no button:
 * the stronger label already says it, so only that one is stored, and the
 * filters read the rest in.
 */
@Component({
  selector: 'bt-dietary-label-picker',
  templateUrl: './dietary-label-picker.component.html',
  styleUrl: './dietary-label-picker.component.scss',
  imports: [IonNote, TranslocoPipe, ChipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DietaryLabelPickerComponent {
  selected = input<readonly DietaryLabel[]>([]);

  selectedChange = output<DietaryLabel[]>();

  readonly labels = DIETARY_LABELS;

  private readonly known = computed(() => dietaryLabelsOf(this.selected()));

  /** The notice is shown while a high-risk label is picked (`R-4`). */
  readonly showsNotice = computed(() =>
    needsConfirmWithRestaurantNotice(this.known()),
  );

  /** Whether any picked label includes another, which the hint explains. */
  readonly showsIncludedHint = computed(() =>
    this.labels.some((label) => !!this.includedBy(label)),
  );

  /** The picked label that includes this one, which makes it no button. */
  includedBy(label: DietaryLabel): DietaryLabel | undefined {
    return dietaryLabelIncludedBy(label, this.known());
  }

  isSelected(label: DietaryLabel): boolean {
    return this.known().includes(label) || !!this.includedBy(label);
  }

  toggle(label: DietaryLabel): void {
    if (this.includedBy(label)) {
      return;
    }

    const current = this.known();
    // Unpicking a label releases what it included, a stored one too.
    const released = [label, ...includedDietaryLabelsOf(label)];

    // Through `dietaryLabelsOf` so the stored list keeps vocabulary order,
    // and only the strongest of a chain is stored (#2557).
    this.selectedChange.emit(
      strongestDietaryLabelsOf(
        dietaryLabelsOf(
          current.includes(label)
            ? current.filter((picked) => !released.includes(picked))
            : [...current, label],
        ),
      ),
    );
  }
}
