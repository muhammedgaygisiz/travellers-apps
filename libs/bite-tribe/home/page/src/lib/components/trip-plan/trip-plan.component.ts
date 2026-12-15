import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import {
  IonButton,
  IonIcon,
  IonProgressBar,
  IonSkeletonText,
  IonText,
} from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import type { Bucketlist } from 'model';
import { bucketlistProgress } from 'utils';
import type { PlanItem } from 'bite-tribe/home-data-access';
import { PlanListComponent } from '../plan-list/plan-list.component';

/**
 * A trip's Plan tab (issue #2501, canvas screen 1a). Without a plan it offers
 * to create a plan list named after the trip or to use an existing Bucket
 * List; with one, it names the list, shows how much of it was tried, and
 * offers to switch or unlink it, and lists its spots and Bites under "Add
 * spot" (#2502), what is still to try first (#2503).
 *
 * `plan` is `undefined` while the lists are read and `null` without a plan.
 */
@Component({
  selector: 'bt-trip-plan',
  templateUrl: './trip-plan.component.html',
  styleUrl: './trip-plan.component.scss',
  imports: [
    IonButton,
    IonIcon,
    IonProgressBar,
    IonSkeletonText,
    IonText,
    PlanListComponent,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TripPlanComponent {
  readonly plan = input<Bucketlist | null | undefined>();
  /** The plan's spots and Bites, from `PlanDataAccessService`. */
  readonly items = input<readonly PlanItem[]>([]);
  /** How many spots the owner's Bites tried; not stored on the list. */
  readonly triedSpots = input(0);

  readonly createPlan = output<void>();
  readonly choosePlan = output<void>();
  readonly unlinkPlan = output<void>();
  readonly addSpot = output<void>();
  readonly openItem = output<PlanItem>();

  protected readonly progress = computed(() =>
    bucketlistProgress(this.plan(), this.triedSpots()),
  );

  protected readonly tried = computed(
    () =>
      (this.plan()?.triedOutBites?.length ?? 0) +
      Math.min(this.triedSpots(), this.plan()?.spots?.length ?? 0),
  );

  protected readonly total = computed(
    () =>
      (this.plan()?.biteIds?.length ?? 0) + (this.plan()?.spots?.length ?? 0),
  );
}
