import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import {
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonSpinner,
} from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';
import { PageComponent } from 'common/ui/page';
import { addIcons } from 'ionicons';
import { mapOutline } from 'ionicons/icons';
import { BlogTripOption } from '../../blog-types';

/**
 * "Which trip is it about?" (issue #2394): the first step of a new post.
 *
 * Each of the creator's trips with its dates, its number of Bites and how many
 * posts it already has. A trip without Bites is not offered, because a post
 * shows the trip's Bites. With no trip to offer, the creator is sent to the
 * BiteTribe app, where trips are made.
 */
@Component({
  selector: 'bt-creator-trip-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PageComponent,
    IonContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardContent,
    IonList,
    IonItem,
    IonLabel,
    IonIcon,
    IonButton,
    IonSpinner,
    DatePipe,
    TranslocoPipe,
  ],
  template: `
    <ta-page
      [chrome]="{
        enableBackButton: true,
        showHeaderMenu: false,
        showFooter: false,
        fullWidth: true,
      }"
    >
      <ion-content class="ion-padding">
        <div class="section-page">
          <ion-card>
            <ion-card-header>
              <ion-card-title>{{
                'blog-pick-trip' | transloco
              }}</ion-card-title>
            </ion-card-header>
            <ion-card-content>
              <p class="hint">{{ 'blog-pick-trip-hint' | transloco }}</p>
              @if (loading()) {
                <div class="empty"><ion-spinner name="crescent" /></div>
              } @else {
                <ion-list lines="full" data-testid="blog-trips">
                  @for (trip of offered(); track trip.tripId) {
                    <ion-item
                      button
                      detail
                      data-testid="blog-trip"
                      (click)="pickTrip.emit(trip.tripId)"
                    >
                      <ion-icon
                        slot="start"
                        name="map-outline"
                        aria-hidden="true"
                      />
                      <ion-label>
                        <h2>{{ trip.title }}</h2>
                        <p>
                          {{ trip.startDate | date: 'd MMM' }} –
                          @if (trip.endDate) {
                            {{ trip.endDate | date: 'd MMM y' }}
                          } @else {
                            {{ 'blog-trip-ongoing' | transloco }}
                          }
                          ·
                          {{
                            (trip.biteCount === 1
                              ? 'blog-trip-one-bite'
                              : 'blog-trip-bites'
                            ) | transloco: { count: trip.biteCount }
                          }}
                          @if (trip.postCount) {
                            ·
                            {{
                              (trip.postCount === 1
                                ? 'blog-trip-one-post'
                                : 'blog-trip-posts'
                              ) | transloco: { count: trip.postCount }
                            }}
                          }
                        </p>
                      </ion-label>
                    </ion-item>
                  }
                </ion-list>
                @if (offered().length === 0) {
                  <div class="empty" data-testid="blog-no-trips">
                    <p>{{ 'blog-no-trips' | transloco }}</p>
                    <ion-button
                      fill="outline"
                      target="_blank"
                      rel="noopener"
                      data-testid="blog-open-bitetribe"
                      [href]="biteTribeUrl()"
                    >
                      {{ 'bite-trail-open-bitetribe' | transloco }}
                    </ion-button>
                  </div>
                } @else {
                  <p class="hint">{{ 'blog-trips-made-in-app' | transloco }}</p>
                }
              }
            </ion-card-content>
          </ion-card>
        </div>
      </ion-content>
    </ta-page>
  `,
  styleUrl: '../section-page.scss',
  styles: `
    .hint {
      color: var(--ion-color-medium);
      font-size: 0.85rem;
      margin: 0 0 0.75rem;
    }
  `,
})
export class TripPickerComponent {
  trips = input<BlogTripOption[]>([]);
  loading = input(false);
  biteTribeUrl = input('');

  readonly pickTrip = output<string>();

  /** Trips with Bites only, newest start first. */
  protected readonly offered = computed(() =>
    this.trips()
      .filter((trip) => trip.biteCount > 0)
      .sort((a, b) => b.startDate.localeCompare(a.startDate)),
  );

  constructor() {
    addIcons({ mapOutline });
  }
}
