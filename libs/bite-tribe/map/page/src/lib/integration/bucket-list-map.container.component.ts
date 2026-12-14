import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
} from '@angular/core';
import { NavController } from '@ionic/angular';
import { PlanDataAccessService } from 'bite-tribe/home-data-access';
import { MapPageComponent } from '../components/map-page/map-page.component';
import { MapService } from './map.service';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';

/**
 * A Bucket List's Bites on a map, with its spots still to try as pins of
 * their own, as on a trip's map (issue #2504). A tap on a spot shows its card in
 * the side panel, and the card opens its place page (issue #2506).
 */
@Component({
  selector: 'bucketlist-map-container',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MapPageComponent],
  providers: [PlanDataAccessService],
  template: `
    <map-page
      class="ion-page"
      [bites]="service.bitesBySelectedBucketlist()"
      [spots]="openSpots()"
      [spotDistances]="spotDistances()"
      [isAuthenticated]="service.isAuthenticated()"
      [userId]="service.userId()"
      (logoutClick)="service.logout()"
      (likeButtonClick)="service.likeButtonClicked($event)"
      (biteClick)="service.biteClicked($event)"
      (spotClick)="openSpotById($event)"
    />
  `,
})
export class BucketListMapContainerComponent {
  readonly service = inject(MapService);
  protected readonly planData = inject(PlanDataAccessService);
  private readonly navController = inject(NavController);

  /** The list's spots still to try. */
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

  constructor() {
    // The page shows the list's Bites itself; the plan only adds its spots.
    this.planData.withBites.set(false);
    effect(() => this.planData.list.set(this.service.selectedBucketlist()));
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
    this.planData.refresh();
  }

  ionViewDidEnter(): void {
    FirebaseAnalytics.setCurrentScreen({
      screenName: 'Bucketlist Map',
    });
  }
}
