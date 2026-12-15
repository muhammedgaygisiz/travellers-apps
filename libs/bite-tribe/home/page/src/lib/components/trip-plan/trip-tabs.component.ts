import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import {
  IonBadge,
  IonLabel,
  IonSegment,
  IonSegmentButton,
} from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

export type TripTab = 'plan' | 'eaten';

/**
 * The trip page's Plan and Eaten tabs (issue #2501). Eaten carries the count
 * of the trip's Bites, the badge the title used to carry.
 */
@Component({
  selector: 'bt-trip-tabs',
  template: `
    <ion-segment
      [value]="tab()"
      [attr.aria-label]="'trip-tabs' | transloco"
      data-testid="trip-tabs"
      (ionChange)="tabChange.emit($any($event.detail.value))"
    >
      <ion-segment-button value="plan" data-testid="trip-tab-plan">
        <ion-label>{{ 'trip-tab-plan' | transloco }}</ion-label>
      </ion-segment-button>
      <ion-segment-button value="eaten" data-testid="trip-tab-eaten">
        <ion-label>
          {{ 'trip-tab-eaten' | transloco }}
          @if (eatenCount() !== undefined) {
            <ion-badge color="primary" data-testid="trip-eaten-count">{{
              eatenCount()
            }}</ion-badge>
          }
        </ion-label>
      </ion-segment-button>
    </ion-segment>
  `,
  styles: `
    :host {
      display: block;
      margin-bottom: 16px;
    }

    ion-badge {
      margin-inline-start: 6px;
      padding: 3px 7px;
      border-radius: 999px;
      vertical-align: text-bottom;
    }
  `,
  imports: [IonBadge, IonLabel, IonSegment, IonSegmentButton, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TripTabsComponent {
  readonly tab = input<TripTab>('plan');
  readonly eatenCount = input<number>();

  readonly tabChange = output<TripTab>();
}
