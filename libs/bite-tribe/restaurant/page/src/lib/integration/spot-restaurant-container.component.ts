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
import { BiteTribeStoreService } from 'bite-tribe/store';
import { PATH } from 'utils';
import { RestaurantComponent } from '../components/page/restaurant/restaurant.component';
import { RestaurantService } from './restaurant.service';

/**
 * A plan's spot that is a known restaurant (issue #2506): the restaurant's
 * own page, with the spot's actions under its rating. Reached as
 * `my-bucketlists/:id/restaurant/:restaurantId` from the spot's card and pin,
 * so the page knows its plan; `restaurant/:restaurantId` stays as it was.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [PlanDataAccessService],
  template: `
    <restaurant
      class="ion-page"
      [bite]="service.bite()"
      [bites]="service.bites()"
      [userId]="service.userId()"
      [restaurant]="service.restaurant()"
      [currentPosition]="service.currentPosition()"
      [bitesLoading]="service.bitesLoading()"
      [notFound]="service.restaurantNotFound()"
      [following]="service.following()"
      [followPending]="service.followPending()"
      [dietaryLabels]="service.dietaryLabels()"
      [dietarySettings]="service.dietarySettings()"
      [dietarySummary]="service.dietarySummary()"
      [spotListName]="spot() ? list()?.name : undefined"
      [spotTriedWith]="triedWith()"
      (dietaryEnabledChange)="service.setDietaryFilterEnabled($event)"
      (dietarySourceChange)="service.setDietaryFilterSource($event)"
      (followClick)="service.toggleFollow()"
      (backClick)="navController.back()"
      (showMenuClick)="service.navigateToMenu($event)"
      (showBitesClick)="service.navigateToRestaurantBites($event)"
      (biteClick)="service.biteClicked($event)"
      (likeButtonClick)="service.likeButtonClicked($event)"
      (spotCreateBiteClick)="createBite()"
      (spotNavigateClick)="navigate()"
      (spotRemoveClick)="removeSpot()"
    />
  `,
  imports: [RestaurantComponent],
})
export class SpotRestaurantContainer {
  protected readonly service = inject(RestaurantService);
  protected readonly navController = inject(NavController);
  private readonly planData = inject(PlanDataAccessService);
  private readonly store = inject(BiteTribeStoreService);
  private readonly params = inject(ActivatedRoute).snapshot.paramMap;

  protected readonly list = computed(() =>
    this.store
      .bucketlists()
      .find(({ id }) => id === this.params.get('bucketlistId')),
  );

  /** The list's spot for this restaurant; gone once it was removed. */
  protected readonly spot = computed(() =>
    this.list()?.spots?.find(
      ({ restaurantId }) => restaurantId === this.params.get('restaurantId'),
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

  constructor() {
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

  ionViewWillEnter(): void {
    this.planData.refresh();
  }

  ionViewDidEnter(): void {
    void FirebaseAnalytics.setCurrentScreen({ screenName: 'Spot Restaurant' });
  }
}
