import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { IonContent, IonModal } from '@ionic/angular';
import type { Spot } from 'model';
import { SpotSheetComponent } from './spot-sheet.component';

/**
 * The spot sheet as a half-height sheet, open while it has a spot. The page
 * that hosts it does what the buttons ask (issues #2503 and #2504).
 */
@Component({
  selector: 'bt-spot-sheet-modal',
  template: `
    <ion-modal
      [isOpen]="!!spot()"
      [initialBreakpoint]="0.5"
      [breakpoints]="[0, 0.5, 0.75]"
      (didDismiss)="closed.emit()"
    >
      <ng-template>
        <ion-content>
          <bt-spot-sheet
            [spot]="spot()"
            [distance]="distance()"
            (navigate)="navigate.emit($event)"
            (createBite)="createBite.emit($event)"
            (remove)="remove.emit($event)"
          />
        </ion-content>
      </ng-template>
    </ion-modal>
  `,
  imports: [IonContent, IonModal, SpotSheetComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpotSheetModalComponent {
  readonly spot = input<Spot>();
  readonly distance = input<string>();

  readonly navigate = output<Spot>();
  readonly createBite = output<Spot>();
  readonly remove = output<Spot>();
  readonly closed = output<void>();
}
