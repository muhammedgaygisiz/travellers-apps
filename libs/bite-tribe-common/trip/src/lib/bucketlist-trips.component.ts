import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  IonButton,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
} from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { Trip } from 'model';
import { TripDatesPipe } from './trip-dates.pipe';

/**
 * A Bucket List's trips (GitHub issue #2506): "Plan a trip" starts one with the
 * list as its plan, and the trips that already plan from it are listed, each
 * opening the trip. One list may plan several trips.
 */
@Component({
  selector: 'bt-bucketlist-trips',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IonButton,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonListHeader,
    TranslocoPipe,
    TripDatesPipe,
  ],
  template: `
    <ion-button
      expand="block"
      fill="outline"
      data-testid="bucketlist-plan-trip"
      (click)="planTrip.emit()"
    >
      <ion-icon slot="start" name="airplane-outline" aria-hidden="true" />
      {{ 'bucketlist-plan-trip' | transloco }}
    </ion-button>
    @if (trips().length > 0) {
      <ion-list lines="full" data-testid="bucketlist-trips">
        <ion-list-header>
          <ion-label>{{ 'bucketlist-trips' | transloco }}</ion-label>
        </ion-list-header>
        @for (trip of trips(); track trip.id) {
          <ion-item
            button
            [detail]="true"
            data-testid="bucketlist-trip"
            (click)="openTrip.emit(trip.id)"
          >
            <ion-icon slot="start" name="airplane-outline" aria-hidden="true" />
            <ion-label>
              <h2>{{ trip.title }}</h2>
              <p>
                @if (trip.endDate) {
                  {{ trip | tripDates: activeLang() }}
                } @else {
                  {{
                    'trip-since'
                      | transloco: { date: trip | tripDates: activeLang() }
                  }}
                }
              </p>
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
  `,
})
export class BucketlistTripsComponent {
  private readonly transloco = inject(TranslocoService);

  readonly trips = input<readonly Trip[]>([]);

  readonly planTrip = output<void>();
  readonly openTrip = output<string>();

  protected readonly activeLang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
}
