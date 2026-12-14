import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { NavController } from '@ionic/angular';
import { PlanDataAccessService } from 'bite-tribe/home-data-access';
import { TripDetailService } from 'bite-tribe/store';
import { SpotSheetModalComponent } from 'bite-tribe-common/spot';
import type { Geopoint, Spot } from 'model';
import { PATH } from 'utils';
import { MapPageComponent } from '../components/map-page/map-page.component';
import { MapService } from './map.service';

/**
 * A trip's Bites on a map as its route: numbered from 1 for the oldest and
 * joined in that order by straight lines. Bites without a position stay in
 * the list only. Clustering is off, or a cluster would hide stops the line
 * runs through (issue #2355).
 *
 * The plan's spots still to try show beside the route as pins of their own; a
 * tried spot drops off, since its Bite is on the route when it falls in the
 * trip. A tap opens the spot sheet (issue #2504).
 */
@Component({
  selector: 'trip-map-container',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MapPageComponent, SpotSheetModalComponent],
  providers: [TripDetailService, PlanDataAccessService],
  template: `
    <map-page
      class="ion-page"
      [bites]="detail.stops()"
      [markerLabels]="detail.stopNumbers()"
      [showRoute]="true"
      [clusterMarkers]="false"
      [spots]="spotPins()"
      [isAuthenticated]="service.isAuthenticated()"
      [userId]="service.userId()"
      (logoutClick)="service.logout()"
      (likeButtonClick)="service.likeButtonClicked($event)"
      (biteClick)="service.biteClicked($event)"
      (spotClick)="openSpotById($event)"
    />
    <bt-spot-sheet-modal
      [spot]="openSpot()"
      [distance]="openSpotDistance()"
      (navigate)="planData.navigateTo($event)"
      (createBite)="createBiteAt($event)"
      (remove)="removeSpot($event)"
      (closed)="openSpot.set(undefined)"
    />
  `,
})
export class TripMapContainerComponent {
  protected readonly service = inject(MapService);
  protected readonly detail = inject(TripDetailService);
  protected readonly planData = inject(PlanDataAccessService);
  private readonly route = inject(ActivatedRoute);
  private readonly navController = inject(NavController);

  protected readonly openSpot = signal<Spot | undefined>(undefined);
  protected readonly openSpotDistance = computed(() => {
    const spot = this.openSpot();
    return spot ? this.planData.distanceTo(spot) : undefined;
  });

  /** The plan's spots still to try, by `placeId`. */
  private readonly openSpots = computed(() =>
    this.planData
      .spotItems()
      .flatMap((item) =>
        item.kind === 'spot' && !item.tried ? [item.spot] : [],
      ),
  );

  protected readonly spotPins = computed((): Geopoint[] =>
    this.openSpots().map(({ placeId, position }) => ({
      id: placeId,
      latitude: position.latitude,
      longitude: position.longitude,
    })),
  );

  constructor() {
    // The map shows spots only; the list's Bites are not read here.
    this.planData.withBites.set(false);
    effect(() => this.planData.list.set(this.detail.plan()));
  }

  protected openSpotById(placeId: string): void {
    this.openSpot.set(
      this.openSpots().find((spot) => spot.placeId === placeId),
    );
  }

  /** Create Bite on the spot's place (issue #2503). */
  protected createBiteAt(spot: Spot): void {
    this.planData.prepareBiteAt(spot);
    this.openSpot.set(undefined);
    void this.navController.navigateForward([PATH.NEW_BITE]);
  }

  protected removeSpot(spot: Spot): void {
    this.planData.removeSpot(spot);
    this.openSpot.set(undefined);
  }

  ionViewWillEnter(): void {
    this.detail.enter(this.route.snapshot.paramMap.get('tripId') ?? '');
    this.planData.refresh();
  }

  ionViewDidEnter(): void {
    FirebaseAnalytics.setCurrentScreen({ screenName: 'Trip Map' });
  }
}
