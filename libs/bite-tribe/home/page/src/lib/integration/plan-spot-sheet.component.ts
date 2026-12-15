import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
} from '@angular/core';
import { IonContent, IonModal, NavController } from '@ionic/angular';
import {
  PlanDataAccessService,
  type PlanSpotItem,
} from 'bite-tribe/home-data-access';
import { PATH, PlaceNavigationService } from 'utils';
import { SpotSheetComponent } from '../components/spot-sheet/spot-sheet.component';

/**
 * The spot sheet of a plan (issue #2503), for a trip's Plan tab and the Bucket
 * List page. "Create Bite here" opens Create Bite on the spot's place; the
 * page that provides {@link PlanDataAccessService} reads the Bites again when
 * it is back, so the spot then shows tried.
 */
@Component({
  selector: 'bt-plan-spot-sheet',
  template: `
    <ion-modal
      [isOpen]="!!item()"
      [initialBreakpoint]="0.5"
      [breakpoints]="[0, 0.5, 0.75]"
      (didDismiss)="closed.emit()"
    >
      <ng-template>
        <ion-content>
          <bt-spot-sheet
            [item]="item()"
            (navigate)="navigate($event)"
            (createBite)="createBite($event)"
            (remove)="remove($event)"
          />
        </ion-content>
      </ng-template>
    </ion-modal>
  `,
  imports: [IonContent, IonModal, SpotSheetComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlanSpotSheetComponent {
  private readonly plan = inject(PlanDataAccessService);
  private readonly placeNavigation = inject(PlaceNavigationService);
  private readonly navController = inject(NavController);

  readonly item = input<PlanSpotItem>();

  readonly closed = output<void>();

  protected navigate({ spot }: PlanSpotItem): void {
    void this.placeNavigation.open(spot);
  }

  protected createBite({ spot }: PlanSpotItem): void {
    this.plan.prepareBiteAt(spot);
    this.closed.emit();
    void this.navController.navigateForward([PATH.NEW_BITE]);
  }

  protected remove({ spot }: PlanSpotItem): void {
    this.plan.removeSpot(spot);
    this.closed.emit();
  }
}
