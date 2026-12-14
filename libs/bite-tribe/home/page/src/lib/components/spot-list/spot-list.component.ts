import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { IonButton, IonIcon, IonItem, IonLabel, IonList } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import type { Spot } from 'model';

/**
 * A Bucket List's spots, newest first, under an "Add spot" button (issue
 * #2502). A spot just added therefore shows at the top. Shared by a trip's
 * Plan tab and the Bucket List page.
 */
@Component({
  selector: 'bt-spot-list',
  template: `
    <ion-button
      expand="block"
      fill="outline"
      data-testid="add-spot"
      (click)="addSpot.emit()"
    >
      {{ 'add-spot-title' | transloco }}
    </ion-button>
    @if (sortedSpots().length > 0) {
      <ion-list lines="full" data-testid="spot-list">
        @for (spot of sortedSpots(); track spot.placeId) {
          <ion-item
            [attr.data-testid]="'spot-' + spot.placeId"
            [detail]="false"
          >
            <ion-icon
              slot="start"
              name="location-outline"
              color="warning"
              aria-hidden="true"
            />
            <ion-label>
              <h2>{{ spot.name }}</h2>
              <p>{{ spot.address }}</p>
            </ion-label>
            <ion-label slot="end" color="medium" class="spot-kind">
              {{ 'spot' | transloco }}
            </ion-label>
          </ion-item>
        }
      </ion-list>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    ion-list {
      margin-top: 8px;
    }

    .spot-kind {
      flex: none;
      font-size: 0.85rem;
    }
  `,
  imports: [IonButton, IonIcon, IonItem, IonLabel, IonList, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpotListComponent {
  readonly spots = input<readonly Spot[] | undefined>([]);

  readonly addSpot = output<void>();

  protected readonly sortedSpots = computed(() =>
    [...(this.spots() ?? [])].sort(
      (a, b) => (b.addedAtTimestamp ?? 0) - (a.addedAtTimestamp ?? 0),
    ),
  );
}
