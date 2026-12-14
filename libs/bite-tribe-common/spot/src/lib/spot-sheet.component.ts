import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { IonButton, IonIcon, IonText } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import type { Spot } from 'model';
import { DistanceComponent } from 'common/distance';

/**
 * A spot on a plan, opened from its list (issue #2503) or its trip's map (#2504): where it is, and the
 * three things to do with it - get there, post the Bite there, or drop it.
 */
@Component({
  selector: 'bt-spot-sheet',
  template: `
    @let current = spot();
    @if (current) {
      <section class="spot-sheet" data-testid="spot-sheet">
        <h2 data-testid="spot-sheet-name">{{ current.name }}</h2>
        <ion-text color="medium">
          <p>{{ current.address }}</p>
        </ion-text>
        @if (distance()) {
          <bt-distance [distance]="distance()" />
        }
        <ion-button
          expand="block"
          data-testid="spot-create-bite"
          (click)="createBite.emit(current)"
        >
          <ion-icon slot="start" name="camera-outline" aria-hidden="true" />
          {{ 'spot-create-bite' | transloco }}
        </ion-button>
        <ion-button
          expand="block"
          fill="outline"
          data-testid="spot-navigate"
          (click)="navigate.emit(current)"
        >
          <ion-icon slot="start" name="navigate-outline" aria-hidden="true" />
          {{ 'spot-navigate' | transloco }}
        </ion-button>
        <ion-button
          expand="block"
          fill="clear"
          color="danger"
          data-testid="spot-remove"
          (click)="remove.emit(current)"
        >
          <ion-icon slot="start" name="trash-outline" aria-hidden="true" />
          {{ 'spot-remove' | transloco }}
        </ion-button>
      </section>
    }
  `,
  styles: `
    .spot-sheet {
      padding: 24px 16px 16px;
    }

    h2 {
      margin: 0 0 4px;
    }

    p {
      margin: 0 0 8px;
    }

    bt-distance {
      display: block;
      margin-bottom: 16px;
    }
  `,
  imports: [DistanceComponent, IonButton, IonIcon, IonText, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpotSheetComponent {
  readonly spot = input<Spot>();
  /** Kilometres from the device, as `bt-distance` reads it. */
  readonly distance = input<string>();

  readonly navigate = output<Spot>();
  readonly createBite = output<Spot>();
  readonly remove = output<Spot>();
}
