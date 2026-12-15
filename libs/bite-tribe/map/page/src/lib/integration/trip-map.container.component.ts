import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { NavController } from '@ionic/angular';
import { PlanDataAccessService } from 'bite-tribe/home-data-access';
import { TripDetailService } from 'bite-tribe/store';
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
 * trip. A tap shows the spot's card in the map's side panel, and the card
 * opens its place page (issues #2504, #2506). The plan's
 * saved dishes still to try show as blue pins; a tap opens the Bite in the
 * map's side panel, like a stop on the route.
 */
@Component({
  selector: 'trip-map-container',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MapPageComponent],
  providers: [TripDetailService, PlanDataAccessService],
  template: `
    <map-page
      class="ion-page"
      [bites]="detail.stops()"
      [markerLabels]="detail.stopNumbers()"
      [showRoute]="true"
      [clusterMarkers]="false"
      [spots]="openSpots()"
      [spotDistances]="spotDistances()"
      [dishes]="openDishes()"
      [isAuthenticated]="service.isAuthenticated()"
      [userId]="service.userId()"
      (logoutClick)="service.logout()"
      (likeButtonClick)="service.likeButtonClicked($event)"
      (biteClick)="service.biteClicked($event)"
      (spotClick)="openSpotById($event)"
    />
  `,
})
export class TripMapContainerComponent {
  protected readonly service = inject(MapService);
  protected readonly detail = inject(TripDetailService);
  protected readonly planData = inject(PlanDataAccessService);
  private readonly route = inject(ActivatedRoute);
  private readonly navController = inject(NavController);

  /** The plan's spots still to try, by `placeId`. */
  protected readonly openSpots = computed(() =>
    this.planData
      .spotItems()
      .flatMap((item) =>
        item.kind === 'spot' && !item.tried ? [item.spot] : [],
      ),
  );

  /** How far each open spot is, by `placeId`, for its card in the panel. */
  protected readonly spotDistances = computed(() =>
    Object.fromEntries(
      this.planData
        .spotItems()
        .flatMap((item) =>
          item.kind === 'spot' ? [[item.spot.placeId, item.distance]] : [],
        ),
    ),
  );

  /** The plan's saved dishes still to try, with a position (issue #2506). */
  protected readonly openDishes = computed(() =>
    this.planData
      .items()
      .flatMap((item) =>
        item.kind === 'bite' && !item.tried && item.bite.position
          ? [item.bite]
          : [],
      ),
  );

  constructor() {
    effect(() => this.planData.list.set(this.detail.plan()));
  }

  /** A spot's card in the map's panel opens its place page (issue #2506). */
  protected openSpotById(placeId: string): void {
    const spot = this.openSpots().find((open) => open.placeId === placeId);
    const path = spot && this.planData.spotPagePath(spot);

    if (path) {
      void this.navController.navigateForward(path);
    }
  }

  ionViewWillEnter(): void {
    this.detail.enter(this.route.snapshot.paramMap.get('tripId') ?? '');
    this.planData.refresh();
  }

  ionViewDidEnter(): void {
    FirebaseAnalytics.setCurrentScreen({ screenName: 'Trip Map' });
  }
}
