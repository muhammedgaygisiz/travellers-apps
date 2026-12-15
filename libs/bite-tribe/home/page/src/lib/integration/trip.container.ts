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
import { BiteTribeHomeComponent } from '../components/page/home.component';
import { HomeService } from './home.service';
import { IonModal, NavController } from '@ionic/angular';
import { AddSpotSheetComponent } from './add-spot-sheet.component';
import { TripPlanComponent } from '../components/trip-plan/trip-plan.component';
import { BucketlistPickerComponent } from '../components/trip-plan/bucketlist-picker.component';
import {
  TripTabsComponent,
  type TripTab,
} from '../components/trip-plan/trip-tabs.component';
import { TripDetailService } from 'bite-tribe/store';
import {
  PlanDataAccessService,
  type PlanItem,
} from 'bite-tribe/home-data-access';
import { PATH } from 'utils';

/**
 * A trip's page, in two tabs (issue #2501). Plan is the trip's linked Bucket
 * List, or the choice of one. Eaten is the trip's Bites, newest first, in the
 * shared Bite list, in the order the query returned (issue #2354).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [TripDetailService, PlanDataAccessService],
  template: `
    <bt-home
      class="ion-page"
      [bites]="detail.bites() ?? []"
      [title]="detail.trip()?.title ?? ''"
      [isBitesLoading]="detail.isLoading()"
      [showSpinner]="true"
      [emptyMessageKey]="
        detail.notFound() ? 'trip-not-found' : 'no-bites-in-this-trip'
      "
      [showHeaderMenu]="false"
      [showFooter]="false"
      [showFilters]="false"
      [showMap]="detail.hasRoute() || hasOpenSpots()"
      [showBiteList]="!detail.trip() || tab() === 'eaten'"
      [showSorting]="false"
      [enableBackButton]="true"
      [showAddButton]="false"
      [userId]="service.userId()"
      [isAuthenticated]="service.isAuthenticated()"
      enableImageRetry
      (retryImageUpload)="service.retryBiteImageUpload($event)"
      (logoutClick)="service.logout()"
      (likeButtonClick)="service.likeButtonClicked($event)"
      (biteClick)="service.biteClicked($event)"
      (menuNavigate)="service.onMenuNavigate($event)"
      (gotoEdit)="service.onGotoEditClick($event)"
      (refresh)="detail.reload()"
      (openMapView)="openMap()"
    >
      <!-- One node per @if: Angular projects only a block's single root into
           a named slot, and bt-home has no default slot to catch the rest. -->
      @if (detail.trip()) {
        <bt-trip-tabs
          home-tabs
          [tab]="tab()"
          [eatenCount]="detail.bites()?.length"
          (tabChange)="tab.set($event)"
        />
      }
      @if (detail.trip()) {
        <bt-trip-plan
          home-alt-content
          [plan]="detail.plan()"
          [items]="planData.items()"
          [triedSpots]="planData.triedSpots()"
          (createPlan)="detail.createPlan()"
          (choosePlan)="pickerOpen.set(true)"
          (unlinkPlan)="detail.setPlan(undefined)"
          (addSpot)="addSpotOpen.set(true)"
          (openItem)="openItem($event)"
        />
      }
    </bt-home>
    <ion-modal
      [isOpen]="pickerOpen()"
      [initialBreakpoint]="0.75"
      [breakpoints]="[0, 0.75, 1]"
      (didDismiss)="pickerOpen.set(false)"
    >
      <ng-template>
        <bt-bucketlist-picker
          [bucketlists]="detail.planChoices()"
          [selectedId]="detail.plan()?.id"
          (pick)="linkPlan($event)"
        />
      </ng-template>
    </ion-modal>
    <bt-add-spot-sheet
      [bucketlistId]="detail.plan()?.id"
      [open]="addSpotOpen()"
      (closed)="addSpotOpen.set(false)"
    />
  `,
  imports: [
    AddSpotSheetComponent,
    BiteTribeHomeComponent,
    BucketlistPickerComponent,
    IonModal,
    TripPlanComponent,
    TripTabsComponent,
  ],
})
export class TripContainer {
  protected readonly service = inject(HomeService);
  protected readonly detail = inject(TripDetailService);
  private readonly route = inject(ActivatedRoute);
  private readonly navController = inject(NavController);

  protected readonly tab = signal<TripTab>('plan');
  protected readonly pickerOpen = signal(false);
  protected readonly addSpotOpen = signal(false);
  protected readonly planData = inject(PlanDataAccessService);
  /** The map also shows the plan's spots still to try (issue #2504). */
  protected readonly hasOpenSpots = computed(() =>
    this.planData.items().some((item) => item.kind === 'spot' && !item.tried),
  );

  constructor() {
    effect(() => this.planData.list.set(this.detail.plan()));
  }

  /**
   * A spot opens the page of the place it most likely is (issue #2506); a
   * Bite opens the Bite.
   */
  protected openItem(item: PlanItem): void {
    if (item.kind === 'spot') {
      const path = this.planData.spotPagePath(item.spot);

      if (path) {
        void this.navController.navigateForward(path);
      }
    } else {
      this.service.biteClicked(item.bite);
    }
  }

  protected linkPlan(bucketlistId: string): void {
    this.detail.setPlan(bucketlistId);
    this.pickerOpen.set(false);
  }

  ionViewWillEnter(): void {
    this.detail.enter(this.route.snapshot.paramMap.get('tripId') ?? '');
    this.planData.refresh();
  }

  protected openMap(): void {
    const trip = this.detail.trip();

    if (trip) {
      void this.navController.navigateForward([
        PATH.MY_TRIPS,
        trip.id,
        'map-view',
      ]);
    }
  }

  ionViewDidEnter(): void {
    FirebaseAnalytics.setCurrentScreen({ screenName: 'Trip' });
  }
}
