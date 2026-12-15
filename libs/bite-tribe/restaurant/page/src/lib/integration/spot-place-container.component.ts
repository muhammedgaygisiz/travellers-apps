import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  resource,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { NavController } from '@ionic/angular';
import { PlanDataAccessService } from 'bite-tribe/home-data-access';
import { BiteTribeStoreService } from 'bite-tribe/store';
import type { Bite } from 'model';
import { PATH, resourceValue } from 'utils';
import { BitePlaceComponent } from '../components/page/bite-place/bite-place.component';
import { RestaurantService } from './restaurant.service';

/**
 * A plan's spot as the place it most likely is (issue #2506): the page of a
 * not-verified restaurant, filled from the spot and the Bites recorded at it,
 * with the spot's actions. Reached as `my-bucketlists/:id/spot/:placeId` from
 * the spot's card in a list and from its pin on a map.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [PlanDataAccessService],
  template: `
    <bite-place
      class="ion-page"
      [spot]="spot()"
      [spotDistance]="distance()"
      [spotListName]="list()?.name"
      [spotTriedWith]="triedWith()"
      [bites]="bites()"
      [userId]="restaurant.userId()"
      [bitesLoading]="bitesLoading()"
      [notFound]="notFound()"
      (backClick)="navController.back()"
      (showBitesClick)="restaurant.navigateToPlaceBites($event)"
      (createBiteClick)="createBite()"
      (navigateClick)="navigate()"
      (removeSpotClick)="removeSpot()"
    />
  `,
  imports: [BitePlaceComponent],
})
export class SpotPlaceContainer {
  protected readonly restaurant = inject(RestaurantService);
  protected readonly navController = inject(NavController);
  private readonly planData = inject(PlanDataAccessService);
  private readonly store = inject(BiteTribeStoreService);
  private readonly params = inject(ActivatedRoute).snapshot.paramMap;

  protected readonly list = computed(() =>
    this.store
      .bucketlists()
      .find(({ id }) => id === this.params.get('bucketlistId')),
  );

  protected readonly spot = computed(() =>
    this.list()?.spots?.find(
      ({ placeId }) => placeId === this.params.get('placeId'),
    ),
  );

  /** The owner's Bite that tried the spot, by the rule the plan uses. */
  protected readonly triedWith = computed(() => {
    const placeId = this.spot()?.placeId;
    const item = this.planData
      .spotItems()
      .find(
        (spotItem) =>
          spotItem.kind === 'spot' && spotItem.spot.placeId === placeId,
      );

    return item?.tried ? item.bite?.name : undefined;
  });

  /** The list is known and holds no such spot, or no longer does. */
  protected readonly notFound = computed(
    () => this.store.bucketlistsLoaded() && !this.spot(),
  );

  protected readonly distance = computed(() => {
    const spot = this.spot();
    return spot ? this.planData.distanceTo(spot) : undefined;
  });

  /** The Bites at the spot, by the rule a spot shares with a restaurant. */
  private readonly bitesResource = resource<Bite[], string | undefined>({
    params: () => this.spot()?.placeId,
    loader: () => {
      const spot = this.spot();
      return spot ? this.planData.bitesAt(spot) : Promise.resolve([]);
    },
    defaultValue: [],
  });

  protected readonly bites = resourceValue(this.bitesResource, []);
  protected readonly bitesLoading = computed(
    () => !this.notFound() && this.bitesResource.isLoading(),
  );

  constructor() {
    // Only the spot's distance is read from the plan, not its Bites.
    this.planData.withBites.set(false);
    effect(() => this.planData.list.set(this.list()));
  }

  protected createBite(): void {
    const spot = this.spot();

    if (spot) {
      this.planData.prepareBiteAt(spot);
      void this.navController.navigateForward([PATH.NEW_BITE]);
    }
  }

  protected navigate(): void {
    const spot = this.spot();

    if (spot) {
      this.planData.navigateTo(spot);
    }
  }

  protected removeSpot(): void {
    const spot = this.spot();

    if (spot) {
      this.planData.removeSpot(spot);
      void this.navController.back();
    }
  }

  ionViewDidEnter(): void {
    void FirebaseAnalytics.setCurrentScreen({ screenName: 'Spot' });
  }
}
