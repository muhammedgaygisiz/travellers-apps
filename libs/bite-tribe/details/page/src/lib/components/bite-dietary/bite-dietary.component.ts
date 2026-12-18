import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  DietaryDisputeBadgeComponent,
  DietaryDisputeLinkComponent,
} from 'bite-tribe/dietary-vote';
import {
  creatorDietaryLabelsOf,
  dietaryLabelClass,
  dietaryLabelsOf,
  impliedDietaryLabelsOf,
  needsConfirmWithRestaurantNotice,
  strongestDietaryLabelsOf,
  type DietaryLabel,
  type DietaryLabelTallies,
} from 'model';

/**
 * The dietary labels on a Bite's detail page (GitHub issue #2195), one group
 * per source, and each group names it: what the creator says, and what the
 * restaurant declares for the linked dish. Neither replaces the other - a
 * label both claim is shown in both - because the reader judges a claim by
 * who makes it (`RD-DC-1`).
 *
 * A high-risk label whose only source is the creator carries the fixed
 * notice to confirm with the restaurant (`R-4`, `RD-DC-5`). The restaurant's
 * own declaration does not.
 *
 * Diners only dispute the creator's labels (GitHub issue #2414, `RD-DC-9`):
 * each chip carries a warning sign and how many diners disagree, and a label
 * diners' disputes have marked stays the creator's, struck through. A viewer
 * who may dispute taps a chip, or `Disagree?` below them, to open the sheet.
 *
 * Renders nothing when neither source has a label (`Absent Field Contract`).
 */
@Component({
  selector: 'bt-bite-dietary',
  templateUrl: './bite-dietary.component.html',
  styleUrl: './bite-dietary.component.scss',
  imports: [
    DietaryDisputeBadgeComponent,
    DietaryDisputeLinkComponent,
    NgTemplateOutlet,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BiteDietaryComponent {
  /** The Bite's own `dietaryLabels`, as stored. */
  creatorLabels = input<unknown>();

  /** The Bite's `disputedDietaryLabels`, as the backend stored them. */
  disputedLabels = input<unknown>();

  /** What the restaurant declares for the linked dish. */
  restaurantLabels = input<readonly DietaryLabel[]>([]);

  restaurantOptions = input<readonly DietaryLabel[]>([]);

  /** How many diners disputed each of the creator's labels (issue #2414). */
  tallies = input<DietaryLabelTallies>({});

  /** Whether the viewer may open the dispute sheet. */
  canDispute = input(false);

  /**
   * The viewer opened the dispute sheet: from a chip, with its label, or from
   * `Disagree?`, with none.
   */
  readonly disputeClick = output<DietaryLabel | undefined>();

  /** The restaurant's labels, `vegan` without the `vegetarian` it includes (#2557). */
  protected readonly restaurant = computed(() =>
    strongestDietaryLabelsOf(dietaryLabelsOf(this.restaurantLabels())),
  );

  private readonly creatorDietary = computed(() =>
    creatorDietaryLabelsOf({
      dietaryLabels: this.creatorLabels(),
      disputedDietaryLabels: this.disputedLabels(),
    }),
  );

  /**
   * The creator's labels, marked ones included (`R-15`), without one a
   * stronger label includes (#2557) - unless diners disputed it, which the
   * reader should still see.
   */
  protected readonly creator = computed(() => {
    const { labels, disputed } = this.creatorDietary();

    return strongestDietaryLabelsOf(
      labels,
      labels.filter(
        (label) => disputed.includes(label) || this.disputesOf(label) > 0,
      ),
    );
  });

  protected readonly options = computed(() => {
    const fits = impliedDietaryLabelsOf(this.restaurant());

    return strongestDietaryLabelsOf(
      dietaryLabelsOf(this.restaurantOptions()).filter(
        (option) => !fits.includes(option),
      ),
    );
  });

  protected readonly hasRestaurant = computed(
    () => this.restaurant().length > 0 || this.options().length > 0,
  );

  /**
   * The creator's high-risk labels the restaurant does not also declare: for
   * those the creator is the only source, so they get the notice.
   */
  protected readonly showsNotice = computed(() =>
    needsConfirmWithRestaurantNotice(
      this.creator().filter((label) => !this.restaurant().includes(label)),
    ),
  );

  protected disputesOf(label: DietaryLabel): number {
    return this.tallies()[label]?.dispute ?? 0;
  }

  protected isDisputed(label: DietaryLabel): boolean {
    return this.creatorDietary().disputed.includes(label);
  }

  protected isHighRisk(label: DietaryLabel): boolean {
    return dietaryLabelClass(label) === 'high-risk';
  }
}
