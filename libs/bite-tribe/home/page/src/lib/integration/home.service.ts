import { computed, inject, Injectable, signal } from '@angular/core';
import { BiteDataAccessService } from 'bite-tribe/bite-data-access';
import { LocalImagePickerService } from 'bite-tribe-common/bite';
import { HomeDataAccessService } from 'bite-tribe/home-data-access';
import type {
  Bite,
  DietaryFilterSource,
  FollowSuggestion,
  FollowSuggestionSurface,
  LikeClick,
  TribeSlotState,
} from 'model';
import { FollowSuggestionsService } from 'bite-tribe/follow-suggestions-data-access';
import { NavController } from '@ionic/angular';
import type { PageMenuTarget } from 'common/ui/page';
import { PATH } from 'utils';
import { HomeArrivalService } from './home-arrival.service';
import { TribeSlotService } from 'bite-tribe/store';
import { YearRecapDataAccessService } from 'bite-tribe/year-recap-data-access';
import {
  EmailVerificationService,
  type EmailVerificationSurface,
} from 'bite-tribe/email-verification-data-access';

@Injectable({
  providedIn: 'root',
})
export class HomeService {
  dataAccess = inject(HomeDataAccessService);
  private readonly biteDataAccess = inject(BiteDataAccessService);
  private readonly localImagePicker = inject(LocalImagePickerService);
  private readonly navController = inject(NavController);
  private readonly emailVerification = inject(EmailVerificationService);
  private readonly followSuggestions = inject(FollowSuggestionsService);
  private readonly tribeSlotService = inject(TribeSlotService);
  private readonly yearRecap = inject(YearRecapDataAccessService);
  private readonly arrival = inject(HomeArrivalService);

  sortedHomeBites = this.dataAccess.sortedHomeBites;
  sorting = this.dataAccess.sorting;
  myBites = this.dataAccess.myBites;
  myBitesSorting = this.dataAccess.myBitesSorting;
  myBiteCount = this.dataAccess.myBiteCount;
  restaurantBites = this.dataAccess.restaurantBites;
  restaurantBitesLoading = this.dataAccess.restaurantBitesLoading;
  restaurantBitesFailed = this.dataAccess.restaurantBitesFailed;
  restaurantBitesSorting = this.dataAccess.restaurantBitesSorting;
  weeklyBites = this.dataAccess.weeklyBites;
  weeklyBitesLoading = this.dataAccess.weeklyBitesLoading;
  weeklyBitesFailed = this.dataAccess.weeklyBitesFailed;
  weeklyBitesSorting = this.dataAccess.weeklyBitesSorting;
  weeklyBitesRange = this.dataAccess.weeklyBitesRange;
  bitesBySelectedBucketlist = this.dataAccess.bitesBySelectedBucketlist;
  allTags = this.dataAccess.allTags;
  homeFilters = this.dataAccess.homeFilters;
  userId = this.dataAccess.userId;
  isAuthenticated = this.dataAccess.isAuthenticated;
  isBitesLoading = this.dataAccess.isBitesLoading;
  isOwnBitesLoading = this.dataAccess.isOwnBitesLoading;
  biteById = this.dataAccess.biteById;
  routeRestaurant = this.dataAccess.routeRestaurant;

  selectedBucketlist = this.dataAccess.selectedBucketlist;
  triedOutBiteIds = this.dataAccess.triedOutBiteIds;

  homeDistance = this.dataAccess.homeDistance;

  preferedCurrency = this.dataAccess.preferedCurrency;

  maxPriceHome = this.dataAccess.maxPriceHome;

  dietaryLabels = this.dataAccess.dietaryLabels;
  dietarySettings = this.dataAccess.dietarySettings;

  selectedBucketlistTitle = this.dataAccess.selectedBucketlistTitle;

  isReloading = this.dataAccess.isReloading;

  hasErrorLoadingGpsPosition = this.dataAccess.hasErrorLoadingGpsPosition;
  hasErrorLoadingBites = this.dataAccess.hasErrorLoadingBites;
  locationPermissionState = this.dataAccess.locationPermissionState;

  networkStatus = this.dataAccess.networkStatus;
  emailVerificationPromptVisible = this.emailVerification.promptVisible;
  emailVerificationResendRunning = this.emailVerification.resendRunning;

  private readonly createBiteNavigationRunning = signal(false);
  readonly createBitePending = this.createBiteNavigationRunning.asReadonly();

  logout(): void {
    this.dataAccess.logout();
  }

  likeButtonClicked(likeClick: LikeClick): void {
    this.dataAccess.submitLikeClick(likeClick);
  }

  biteClicked(bite: Bite): void {
    this.navController.navigateForward(['bite', bite.id]);
  }

  onDeleteBiteClick(bite: Bite): void {
    this.dataAccess.deleteBite(bite);
  }

  rateNowClicked(params: { bite: Bite; rating: number }): void {
    this.dataAccess.updateBiteRating(params);
  }

  /**
   * Reaching the Create Bite page is a network round-trip (the fresh-session
   * guard force-refreshes the ID token) plus a lazy chunk, so the tap has
   * seconds of nothing to show for it. The button reports the wait itself
   * instead. See GitHub issue #1287.
   */
  async onAddButtonClicked(): Promise<void> {
    if (this.createBiteNavigationRunning()) {
      return;
    }

    this.createBiteNavigationRunning.set(true);

    try {
      await this.navController.navigateForward(['new-bite']);
    } finally {
      // Lowered on every outcome, including a guard that redirects to /start,
      // so returning to the feed never finds the button still locked.
      this.createBiteNavigationRunning.set(false);
    }
  }

  onGotoSettingsClick(): void {
    void this.navController.navigateForward(['settings']);
  }

  onGotoMyBitesClick(): void {
    void this.navController.navigateForward(['my-bites']);
  }

  onGotoMyBucketlists(): void {
    void this.navController.navigateForward(['my-bucketlists']);
  }

  onGotoYourTribe(): void {
    void this.navController.navigateForward([PATH.YOUR_TRIBE]);
  }

  onGotoMyTrips(): void {
    void this.navController.navigateForward([PATH.MY_TRIPS]);
  }

  onGotoEditClick(biteToEdit: Bite): void {
    void this.navController.navigateForward(['bite', biteToEdit.id, 'edit']);
  }

  onGotoAboutClick(): void {
    void this.navController.navigateForward([PATH.ABOUT]);
  }

  onGotoMarketPlaceClick(): void {
    void this.navController.navigateForward([PATH.MARKET_PLACE]);
  }

  onGotoGalleryClick(): void {
    void this.navController.navigateForward([PATH.GALLERY]);
  }

  onGotoLeaderboardClick(): void {
    void this.navController.navigateForward([PATH.LEADERBOARD]);
  }

  onGotoSearchClick(): void {
    void this.navController.navigateForward([PATH.SEARCH]);
  }

  onMenuNavigate(target: PageMenuTarget): void {
    switch (target) {
      case 'settings':
        this.onGotoSettingsClick();
        break;
      case 'profile':
        this.onGotoMyProfileClick();
        break;
      case 'my-bites':
        this.onGotoMyBitesClick();
        break;
      case 'my-bucketlists':
        this.onGotoMyBucketlists();
        break;
      case 'my-trips':
        this.onGotoMyTrips();
        break;
      case 'your-tribe':
        this.onGotoYourTribe();
        break;
      case 'about':
        this.onGotoAboutClick();
        break;
      case 'market-place':
        this.onGotoMarketPlaceClick();
        break;
      case 'gallery':
        this.onGotoGalleryClick();
        break;
      case 'leaderboard':
        this.onGotoLeaderboardClick();
        break;
    }
  }

  openMapView(mainPage: string): void {
    if (mainPage === 'my-bucketlists') {
      const selectedBucketlist = this.selectedBucketlist();

      void this.navController.navigateForward([
        mainPage,
        selectedBucketlist?.id,
        'map-view',
      ]);
      return;
    }

    void this.navController.navigateForward([mainPage, 'map-view']);
  }

  sortingChange(value: string): void {
    this.dataAccess.setHomeSorting(value);
  }

  myBitesSortingChange(value: string): void {
    this.dataAccess.setMyBitesSorting(value);
  }

  restaurantBitesSortingChange(value: string): void {
    this.dataAccess.setRestaurantBitesSorting(value);
  }

  weeklyBitesSortingChange(value: string): void {
    this.dataAccess.setWeeklyBitesSorting(value);
  }

  reloadWeeklyBites(): void {
    this.dataAccess.reloadWeeklyBites();
  }

  filtersChanged(filters: {
    tagFilters: string[];
    distanceFilter: string;
    priceFilter: number;
  }): void {
    this.dataAccess.setFilters(filters);
  }

  filtersCleared(): void {
    this.dataAccess.clearFilters();
  }

  setDietaryFilterEnabled(enabled: boolean): void {
    this.dataAccess.setDietaryFilterEnabled(enabled);
  }

  setDietaryFilterSource(source: DietaryFilterSource): void {
    this.dataAccess.setDietaryFilterSource(source);
  }

  refresh(): void {
    this.dataAccess.reloadGPSPosition();
  }

  /**
   * Refreshes the restaurant Bite list, which has its own resource rather than
   * the store-backed feed. The shared `refresh` only reloads the position, which
   * left the error card on this page offering a retry that could not retry the
   * read that actually failed. The weekly list already has `reloadWeeklyBites`.
   * See GitHub issue #1232.
   */
  refreshRestaurantBites(): void {
    this.refresh();
    this.dataAccess.restaurantBitesResource.reload();
  }

  closeGpsError(): void {
    this.dataAccess.clearGpsError();
  }

  /**
   * Recovers location access from the error card.
   *
   * The onboarding assistant owns the first ask, but it only runs once: a user
   * who reinstalls, restores to a new device, or revokes access in system
   * settings lands back here with no position and no way to fix it. Which route
   * works depends on the OS state — an unspent prompt can still be asked for,
   * while a denial is only reversible in the settings page.
   */
  async enableLocation(): Promise<void> {
    const state = await this.dataAccess.getLocationPermissionState();

    if (state === 'denied') {
      await this.dataAccess.openLocationSettings();
      return;
    }

    if (state === 'prompt') {
      const result = await this.dataAccess.requestLocationPermission();

      if (result !== 'granted') {
        return;
      }
    }

    // Granted here, or never gated (web asks on read): the error is stale, so
    // clear it and re-read rather than leaving the card up.
    this.dataAccess.clearGpsError();
    this.dataAccess.reloadGPSPosition();
  }

  toggleTriedOut(params: { biteId: string; checked: boolean }): void {
    this.dataAccess.markBiteAsTriedOut(params);
  }

  onGotoMyProfileClick(): void {
    void this.navController.navigateForward(['my-profile']);
  }

  trackEmailVerificationPromptShown(surface: EmailVerificationSurface): void {
    this.emailVerification.trackPromptShown(surface);
  }

  resendEmailVerification(surface: EmailVerificationSurface): Promise<void> {
    return this.emailVerification.resend(surface);
  }

  /**
   * Re-sends a Bite photo whose upload never made it, in one of two flows
   * depending on whether this device still holds the Bite's own copy: a recent
   * Bite posted from here is re-sent straight away, while an older one — or one
   * posted from another device — asks the user to pick from the photos saved
   * locally, the same set the gallery shows. Picking nothing cancels. A photo
   * the image check refused always asks for a different one (issue #2139).
   *
   * Presenting the picker is a workflow decision, so it lives here rather than
   * in the card that raised the request. See GitHub issue #1168.
   */
  async retryBiteImageUpload(bite: Bite): Promise<void> {
    const localCopy = await this.biteDataAccess.findLocalImageForBite(bite);
    const fileUri = localCopy?.uri ?? (await this.localImagePicker.pick())?.uri;

    if (fileUri) {
      await this.biteDataAccess.retryImageUpload(bite, fileUri);
    }
  }

  /**
   * The home card of people to follow (issue #1708): only for somebody who
   * follows nobody and has not closed it this week. What home shows until the
   * tribe slot has read the timeline; see {@link homeSuggestions}.
   */
  readonly followSuggestionsCard = computed<FollowSuggestion[]>(() =>
    this.followSuggestions.homeCardVisible()
      ? this.followSuggestions.suggestions()
      : [],
  );

  readonly followSuggestionsCardLoading = computed(
    () =>
      this.followSuggestions.homeCardWanted() &&
      this.followSuggestions.isLoading(),
  );

  readonly followSuggestionsPending = this.followSuggestions.pendingIds;

  /**
   * The suggestions themselves, for a surface that decides on its own when to
   * show them: the empty Your tribe page (issue #2387).
   */
  readonly followSuggestionsList = this.followSuggestions.suggestions;
  readonly followSuggestionsLoading = this.followSuggestions.isLoading;

  requestFollowSuggestions(): void {
    this.followSuggestions.request();
  }

  followSuggestion(
    suggestion: FollowSuggestion,
    surface: FollowSuggestionSurface = 'home',
  ): Promise<boolean> {
    return this.followSuggestions.follow(suggestion, surface);
  }

  trackFollowSuggestionsShown(
    count: number,
    surface: FollowSuggestionSurface = 'home',
  ): void {
    this.followSuggestions.trackShown(surface, count);
  }

  dismissFollowSuggestions(): Promise<void> {
    return this.followSuggestions.dismissHomeCard();
  }

  openSuggestedProfile(userId: string): void {
    this.navController.navigateForward([PATH.PROFILE, userId]);
  }

  /**
   * The tribe slot in the follow suggestions' place on the main feed
   * (issue #2388), undefined until it is decided and may show.
   */
  readonly tribeSlot = this.arrival.tribeSlot;

  /**
   * Whether the feed is held back so that it arrives together with the recap
   * card and the tribe slot above it (issue #2545).
   */
  readonly feedHeld = this.arrival.waiting;

  /** Whether the rail's closing card has opened the suggestions. */
  private readonly tribeSuggestionsOpen = signal(false);

  /**
   * The suggestions the main feed shows: the card exactly as before while the
   * slot is undecided or the timeline is empty, and under the other states
   * only once the member asked for them from the rail.
   */
  readonly homeSuggestions = computed<FollowSuggestion[]>(() => {
    if (this.feedHeld()) {
      return [];
    }

    const slot = this.tribeSlot();

    if (!slot) {
      return this.followSuggestionsCard();
    }

    return this.tribeSuggestionsWanted() ? this.followSuggestionsList() : [];
  });

  readonly homeSuggestionsLoading = computed(() => {
    if (this.feedHeld()) {
      return false;
    }

    const slot = this.tribeSlot();

    if (!slot) {
      return this.followSuggestionsCardLoading();
    }

    return this.tribeSuggestionsWanted() && this.followSuggestionsLoading();
  });

  /**
   * Under the slot, the suggestions are wanted as the empty state's card -
   * while nobody the member follows has a Bite, whether or not they follow
   * anyone, and not closed this week - or once the rail asked for them.
   */
  private readonly tribeSuggestionsWanted = computed(() => {
    const slot = this.tribeSlot();

    if (slot?.state === 'empty') {
      return this.followSuggestions.homeCardAllowed();
    }

    return !!slot && this.tribeSuggestionsOpen();
  });

  /**
   * The list the rail opened says when nobody qualifies (issue #2473); the
   * empty timeline's card still renders nothing for an empty answer.
   */
  readonly homeSuggestionsShowEmpty = computed(() => {
    const slot = this.tribeSlot();

    return !!slot && slot.state !== 'empty' && this.tribeSuggestionsOpen();
  });

  /** Opens Search on people, from the empty suggestions' search field. */
  openPeopleSearch(): void {
    void this.navController.navigateForward([PATH.SEARCH], {
      queryParams: { category: 'user' },
    });
  }

  /** Starts the slot's first read; the main feed alone asks. */
  requestTribeSlot(): void {
    this.arrival.start();
    this.tribeSlotService.request();
  }

  /** A visit to home shows what came too late for the one before. */
  admitLateArrivals(): void {
    this.arrival.admitLate();
  }

  /**
   * Asks for the suggestions whenever home shows them: the card before the
   * slot is decided, as before, and the slot's own once it is.
   */
  requestHomeSuggestionsIfWanted(): void {
    const wanted = this.tribeSlot()
      ? this.tribeSuggestionsWanted()
      : this.followSuggestions.homeCardWanted();

    if (wanted) {
      this.followSuggestions.request();
    }
  }

  /** A pull to refresh on the main feed is a new home load for the slot too. */
  refreshHome(): void {
    this.refresh();
    this.arrival.admitLate();
    this.tribeSlotService.reload();
  }

  trackTribeSlotShown(state: TribeSlotState): void {
    this.tribeSlotService.trackShown(state);
  }

  onTribeSeeAll(): void {
    const state = this.tribeSlot()?.state;

    if (state && state !== 'empty') {
      this.tribeSlotService.trackSeeAll(state);
    }

    this.onGotoYourTribe();
  }

  openTribeSuggestions(): void {
    this.tribeSuggestionsOpen.set(true);
    this.followSuggestions.request();
  }

  /**
   * Closing the suggestions: the card under an empty timeline goes away for a
   * week as before, while the list the rail opened just closes again.
   */
  dismissHomeSuggestions(): Promise<void> {
    const slot = this.tribeSlot();

    if (slot && slot.state !== 'empty') {
      this.tribeSuggestionsOpen.set(false);

      return Promise.resolve();
    }

    return this.dismissFollowSuggestions();
  }

  /** The card into the year-end recap, while one is open (issue #2538). */
  readonly yearRecapCard = this.arrival.yearRecapCard;

  refreshYearRecapCard(): void {
    void this.yearRecap.refreshCard();
  }

  openYearRecap(): void {
    void this.navController.navigateForward([PATH.YEAR_RECAP]);
  }
}
