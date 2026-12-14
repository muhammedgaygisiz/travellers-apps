import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { CoachMarkComponent } from 'bite-tribe/coach-mark';
import { BiteTribeHomeComponent } from '../components/page/home.component';
import { HomeService } from './home.service';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { IonModal, NavController } from '@ionic/angular';
import { PATH } from 'utils';
import { AddSpotSheetComponent } from './add-spot-sheet.component';
import { PlanListComponent } from '../components/plan-list/plan-list.component';
import { SpotSheetModalComponent } from 'bite-tribe-common/spot';
import {
  PlanDataAccessService,
  type PlanItem,
} from 'bite-tribe/home-data-access';
import type { Spot, TripDraft } from 'model';
import {
  BucketlistTripsComponent,
  TripFormComponent,
} from 'bite-tribe-common/trip';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <bt-home
      class="ion-page"
      [bites]="service.bitesBySelectedBucketlist()"
      [title]="service.selectedBucketlistTitle()"
      [showHeaderMenu]="false"
      [showFooter]="false"
      [enableBackButton]="true"
      [enableTriedOutSwipe]="true"
      [triedOutBiteIds]="service.triedOutBiteIds()"
      [userId]="service.userId()"
      [isAuthenticated]="service.isAuthenticated()"
      [showAddButton]="false"
      [isReloading]="service.isReloading()"
      [hasErrorLoadingGpsPosition]="service.hasErrorLoadingGpsPosition()"
      [locationPermissionState]="service.locationPermissionState()"
      enableImageRetry
      (retryImageUpload)="service.retryBiteImageUpload($event)"
      (logoutClick)="service.logout()"
      (likeButtonClick)="service.likeButtonClicked($event)"
      (biteClick)="service.biteClicked($event)"
      (addButtonClick)="service.onAddButtonClicked()"
      (menuNavigate)="service.onMenuNavigate($event)"
      (gotoEdit)="service.onGotoEditClick($event)"
      (openMapView)="service.openMapView('my-bucketlists')"
      (refresh)="service.refresh()"
      (closeGpsError)="service.closeGpsError()"
      (enableLocation)="service.enableLocation()"
      (triedOutChange)="service.toggleTriedOut($event)"
      (rateNowClick)="service.rateNowClicked($event)"
    >
      <!-- One node per @if: Angular projects only a block's single root into
           a named slot. -->
      @if (service.selectedBucketlist()) {
        <bt-bucketlist-trips
          home-tabs
          class="bucketlist-trips"
          [trips]="planData.linkedTrips()"
          (planTrip)="tripFormOpen.set(true)"
          (openTrip)="openTrip($event)"
        />
      }
      @if (service.selectedBucketlist()) {
        <bt-plan-list
          home-tabs
          class="bucketlist-spots"
          [items]="planData.spotItems()"
          (addSpot)="addSpotOpen.set(true)"
          (openItem)="openItem($event)"
        />
      }
    </bt-home>

    <bt-add-spot-sheet
      [bucketlistId]="service.selectedBucketlist()?.id"
      [open]="addSpotOpen()"
      (closed)="addSpotOpen.set(false)"
    />
    <bt-spot-sheet-modal
      [spot]="openSpot()"
      [distance]="openSpotDistance()"
      (navigate)="planData.navigateTo($event)"
      (createBite)="createBiteAt($event)"
      (remove)="removeSpot($event)"
      (closed)="openSpot.set(undefined)"
    />

    <ion-modal [isOpen]="tripFormOpen()" (didDismiss)="tripFormOpen.set(false)">
      <ng-template>
        <bt-trip-form
          [initialTitle]="service.selectedBucketlistTitle()"
          (save)="planTrip($event)"
          (cancelled)="tripFormOpen.set(false)"
        />
      </ng-template>
    </ion-modal>

    <bt-coach-mark
      surface="bucket-list-swipe"
      titleKey="coach-bucket-list-swipe-title"
      bodyKey="coach-bucket-list-swipe-body"
      anchorTestId="bite-tried-out-swipe"
      [enabled]="hasBites()"
    />
  `,
  styles: `
    .bucketlist-trips,
    .bucketlist-spots {
      margin-bottom: 16px;
    }
  `,
  imports: [
    AddSpotSheetComponent,
    BiteTribeHomeComponent,
    BucketlistTripsComponent,
    CoachMarkComponent,
    IonModal,
    PlanListComponent,
    SpotSheetModalComponent,
    TripFormComponent,
  ],
  providers: [PlanDataAccessService],
})
export class BucketListContainer {
  service = inject(HomeService);
  private readonly navController = inject(NavController);

  /** "Add spot" collects places to try next to the Bites (issue #2502). */
  protected readonly addSpotOpen = signal(false);

  /** "Plan a trip" from the list (issue #2506). */
  protected readonly tripFormOpen = signal(false);

  /** The list's spots, tried by the owner's Bites there (issue #2503). */
  protected readonly planData = inject(PlanDataAccessService);
  protected readonly openSpot = signal<Spot | undefined>(undefined);
  protected readonly openSpotDistance = computed(() => {
    const spot = this.openSpot();
    return spot ? this.planData.distanceTo(spot) : undefined;
  });

  constructor() {
    this.planData.withBites.set(false);
    effect(() => this.planData.list.set(this.service.selectedBucketlist()));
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

  /** A spot to try opens its sheet; a tried spot opens its Bite. */
  protected openItem(item: PlanItem): void {
    if (item.bite) {
      this.service.biteClicked(item.bite);
    } else if (item.kind === 'spot') {
      this.openSpot.set(item.spot);
    }
  }

  ionViewWillEnter(): void {
    this.planData.refresh();
    this.planData.loadTrips();
  }

  /** Saves the trip with this list as its plan; it opens once saved. */
  protected planTrip(draft: TripDraft): void {
    this.tripFormOpen.set(false);
    this.planData.planTrip(draft);
  }

  /** A linked trip opens on its Plan tab, the trip page's first. */
  protected openTrip(tripId: string): void {
    void this.navController.navigateForward([PATH.MY_TRIPS, tripId]);
  }

  /**
   * The swipe mark teaches a gesture that needs something to swipe, so it waits
   * until the list actually has a Bite to anchor on.
   */
  protected readonly hasBites = computed(
    () => this.service.bitesBySelectedBucketlist().length > 0,
  );

  ionViewDidEnter(): void {
    FirebaseAnalytics.setCurrentScreen({
      screenName: 'Bucket List',
    });
  }
}
