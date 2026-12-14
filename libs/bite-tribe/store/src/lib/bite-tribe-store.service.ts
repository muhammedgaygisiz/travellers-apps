import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import { Login, StoreService } from 'utils';
import { fromAuth } from 'ta-firestore';
import { Store } from '@ngrx/store';
import { BiteActions } from './bites/actions';
import { loadedReviewsFromApi } from './reviews/actions';
import { bites, sortedHomeBites } from './bites/home-bites.selector';
import {
  myProfileBites,
  sortedBitesByUser,
} from './bites/bites-by-id.selector';
import {
  allTags,
  bite,
  cachedBite,
  nearbyRestaurants,
  tagSuggestionsForEditingBite,
} from './bites/selectors';
import { bitesByBucketlist } from './bites/bites-by-bucketlist.selector';
import {
  restaurant,
  restaurantNotFound,
  restaurants,
  restaurantToCreate,
} from './restaurants/selectors';
import { isMenuLoading, isMenuUnavailable, menu } from './menus/selectors';
import { MenuActions } from './menus/actions';
import { AppActions } from './app/actions';
import { reviewThreads, reviews } from './reviews/selectors';
import type {
  Bite,
  CreateAndSaveToBucketListParams,
  CreateBucketListFromBiteTrailParams,
  Like,
  LikeClick,
  Link,
  PublicUser,
  RemoveBiteFromBucketlistParams,
  Restaurant,
  Review,
  SaveToBucketListParams,
  Settings,
  Spot,
  Trip,
  TripDraft,
} from 'model';
import {
  blockedUserIds,
  currency,
  exchangeRates,
  favCurrencies,
  gpsPosition,
  hasErrorLoadingBites,
  hasErrorLoadingGpsPosition,
  isBitesLoading,
  isOwnBitesLoading,
  isPublicProfile,
  isReloadingHome,
  locationPermissionState,
  preferredCurrency,
  profileMetadata,
  publicUser,
  settings,
} from './app/selectors';
import {
  homeDistance,
  homeFilters,
  homeMaxPriceFilter,
  homeSorting,
  myBitesSorting,
  restaurantBitesSorting,
  weeklyBitesSorting,
} from './filtering-and-sorting/selectors';
import { loadedLikesFromApi, removeLike, saveLike } from './likes/actions';
import { likes } from './likes/selectors';
import {
  saveSocialMediaLinksForRestaurant,
  setRestaurantToCreate,
} from './restaurants/actions';
import {
  bitesByRestaurant,
  sortedBitesByRestaurant,
} from './bites/bites-by-restaurant.selector';
import { BucketlistActions } from './bucketlists/actions';
import { TripActions } from './trips/actions';
import {
  sortedTrips,
  tripBites,
  tripById,
  tripsLoaded,
} from './trips/selectors';
import {
  bucketlists,
  bucketlistsLoaded,
  selectedBucketlist,
  selectedBucketlistTitle,
  sortedBucketlists,
} from './bucketlists/selectors';
import { FilteringAndSortingActions } from './filtering-and-sorting/actions';
import {
  biteId as biteIdFromUrl,
  biteTrailId as biteTrailIdFromUrlSelector,
  followType,
  restaurantId as restaurantIdFromUrlSelector,
  userId as userIdFromUrl,
  weekRange as weekRangeFromUrlSelector,
  highlightedThreadId as highlightedThreadIdFromUrlSelector,
} from './router/selectors';

@Injectable({
  providedIn: 'root',
})
export class BiteTribeStoreService implements StoreService {
  store = inject(Store);

  loginFailed = this.store.selectSignal(fromAuth.selectLoginFailed);

  loginPending = this.store.selectSignal(fromAuth.selectLoginPending);

  bite$ = this.store.select(bite);

  publicUser$ = this.store.select(publicUser);

  restaurantIdFromUrl$ = this.store.select(restaurantIdFromUrlSelector);

  // Every selector as a signal (issue #2454). A stream (`x$`) is kept only
  // where an RxJS pipeline needs it.
  bites = this.store.selectSignal(bites);
  nearbyRestaurants = this.store.selectSignal(nearbyRestaurants);
  tagSuggestionsForEditingBite = this.store.selectSignal(
    tagSuggestionsForEditingBite,
  );
  sortedHomeBites = this.store.selectSignal(sortedHomeBites);
  sortedBucketlists = this.store.selectSignal(sortedBucketlists);
  /** The signed-in user's trips, newest start date first (issue #2352). */
  sortedTrips = this.store.selectSignal(sortedTrips);
  tripsLoaded = this.store.selectSignal(tripsLoaded);
  homeSorting = this.store.selectSignal(homeSorting);
  bite = this.store.selectSignal(bite);
  sortedMyBites = this.store.selectSignal(sortedBitesByUser);
  myBitesSorting = this.store.selectSignal(myBitesSorting);
  sortedRestaurantBites = this.store.selectSignal(sortedBitesByRestaurant);
  restaurantBitesSorting = this.store.selectSignal(restaurantBitesSorting);
  weeklyBitesSorting = this.store.selectSignal(weeklyBitesSorting);
  myProfileBites = this.store.selectSignal(myProfileBites);
  readonly bitesBySelectedBucketlist =
    this.store.selectSignal(bitesByBucketlist);
  allTags = this.store.selectSignal(allTags);
  bitesByRestaurant = this.store.selectSignal(bitesByRestaurant);
  restaurant = this.store.selectSignal(restaurant);
  restaurantNotFound = this.store.selectSignal(restaurantNotFound);
  restaurants = this.store.selectSignal(restaurants);
  menu = this.store.selectSignal(menu);
  isMenuLoading = this.store.selectSignal(isMenuLoading);
  isMenuUnavailable = this.store.selectSignal(isMenuUnavailable);
  reviews = this.store.selectSignal(reviews);
  reviewThreads = this.store.selectSignal(reviewThreads);
  bucketlists = this.store.selectSignal(bucketlists);
  bucketlistsLoaded = this.store.selectSignal(bucketlistsLoaded);
  currencyFromSettings = this.store.selectSignal(currency);
  favCurrenciesFromSettings = this.store.selectSignal(favCurrencies);
  restaurantToCreate = this.store.selectSignal(restaurantToCreate);
  exchangeRates = this.store.selectSignal(exchangeRates);
  preferedCurrency = this.store.selectSignal(preferredCurrency);
  maxPriceHome = this.store.selectSignal(homeMaxPriceFilter);
  isReloadingHome = this.store.selectSignal(isReloadingHome);
  hasErrorLoadingGpsPosition = this.store.selectSignal(
    hasErrorLoadingGpsPosition,
  );
  hasErrorLoadingBites = this.store.selectSignal(hasErrorLoadingBites);
  locationPermissionState = this.store.selectSignal(locationPermissionState);
  likes = this.store.selectSignal(likes);
  userId = this.store.selectSignal(fromAuth.selectUserId);
  user = this.store.selectSignal(fromAuth.selectUser);
  settings = this.store.selectSignal(settings);
  isPublicProfile = this.store.selectSignal(isPublicProfile);
  publicUser = this.store.selectSignal(publicUser);
  position = this.store.selectSignal(gpsPosition);
  cachedBite = this.store.selectSignal(cachedBite);
  selectedBucketlist = this.store.selectSignal(selectedBucketlist);
  selectedBucketlistTitle = this.store.selectSignal(selectedBucketlistTitle);
  isAuthenticated = this.store.selectSignal(fromAuth.selectIsAuthenticated);
  isBitesLoading = this.store.selectSignal(isBitesLoading);
  isOwnBitesLoading = this.store.selectSignal(isOwnBitesLoading);
  homeFilters = this.store.selectSignal(homeFilters);
  homeDistance = this.store.selectSignal(homeDistance);
  profileMetadata = this.store.selectSignal(profileMetadata);
  blockedUserIds = this.store.selectSignal(blockedUserIds);
  type = this.store.selectSignal(followType);
  userIdFromUrl = this.store.selectSignal(userIdFromUrl);
  biteIdFromUrl = this.store.selectSignal(biteIdFromUrl);
  restaurantIdFromUrl = this.store.selectSignal(restaurantIdFromUrlSelector);
  biteTrailIdFromUrl = this.store.selectSignal(biteTrailIdFromUrlSelector);
  weekRangeFromUrl = this.store.selectSignal(weekRangeFromUrlSelector);
  highlightedThreadIdFromUrl = this.store.selectSignal(
    highlightedThreadIdFromUrlSelector,
  );

  loginWithGoogleAccount(): void {
    this.store.dispatch(fromAuth.AuthActions.loginWithGoogleAccount());
  }

  loginWithAppleAccount(): void {
    this.store.dispatch(fromAuth.AuthActions.loginWithAppleAccount());
  }

  login(authCreds: Login): void {
    this.store.dispatch(fromAuth.AuthActions.login({ authCreds }));
  }

  register(registration: Login): void {
    this.store.dispatch(
      fromAuth.AuthActions.registerWithEmail({ registration }),
    );
  }

  /**
   * Reads the menu on screen again after a failed read. The id comes from the
   * route inside the store, so the page asks for "this menu" without having to
   * know which one it is. See GitHub issue #1382.
   */
  retryMenuLoad(): void {
    this.store.dispatch(MenuActions.retryMenuLoad());
  }

  saveEditedBite(entity: Bite): void {
    this.store.dispatch(BiteActions.saveExistingBite({ bite: entity }));
  }

  setEditingBite(bite: Partial<Bite>): void {
    this.store.dispatch(BiteActions.setEditingBite({ bite }));
  }

  logout(): void {
    this.store.dispatch(fromAuth.AuthActions.logout());
  }

  syncEmailVerificationStatus(): void {
    this.store.dispatch(AppActions.syncEmailVerificationStatus());
  }

  submitLikeClick(likeClick: LikeClick): void {
    const userId = this.userId();

    if (!userId) {
      return;
    }

    const like: Like = {
      biteId: likeClick.biteId,
      likeType: likeClick.likeType,
      userId,
      createdAt: new Date().toISOString(),
    };

    if (likeClick.action === 'remove') {
      this.store.dispatch(removeLike({ like }));
      return;
    }

    this.store.dispatch(
      saveLike({ like, previousLikeType: likeClick.previousLikeType }),
    );
  }

  notifyLikesLoaded(likes: Like[]): void {
    this.store.dispatch(loadedLikesFromApi({ likes }));
  }

  notifySavedSettings(settings: Settings): void {
    this.store.dispatch(AppActions.savedSettings({ settings }));
  }

  /**
   * Syncs an already-persisted profile into the store.
   *
   * Every profile write goes through the API and reports here afterwards, so
   * every reader sees it at once rather than when the document's snapshot
   * arrives (issue #2148 keeps the store's profile live for the session).
   */
  notifySavedProfile(profile: PublicUser): void {
    this.store.dispatch(AppActions.savedPublicProfile({ profile }));
  }

  /**
   * Puts a Bite's review compartment, already reloaded after a write, into the
   * store. An edit goes through the API directly rather than an effect because
   * its caller has to know whether it landed (issue #721); this is how the
   * result still reaches every reader.
   */
  notifyLoadedReviews(reviews: Review[]): void {
    this.store.dispatch(loadedReviewsFromApi({ reviews }));
  }

  selectRestaurantToCreate(restaurant: Restaurant): void {
    this.store.dispatch(setRestaurantToCreate({ restaurant }));
  }

  cacheBite(bite: Partial<Bite>): void {
    this.store.dispatch(BiteActions.cacheBite({ bite }));
  }

  clearCachedBite(): void {
    this.store.dispatch(BiteActions.clearCachedBite());
  }

  saveSocialMediaLinks(restaurantId: string, links: Link[]): void {
    this.store.dispatch(
      saveSocialMediaLinksForRestaurant({
        restaurantId,
        links,
      }),
    );
  }

  saveToBucketList(saveToBucketlistParams: SaveToBucketListParams): void {
    this.store.dispatch(
      BucketlistActions.saveBiteToBucketlist(saveToBucketlistParams),
    );
  }

  createAndSaveToBucketList(params: CreateAndSaveToBucketListParams): void {
    this.store.dispatch(
      BucketlistActions.createAndSaveBiteIdToBucketlist(params),
    );
  }

  saveBiteTrailAsBucketList(params: CreateBucketListFromBiteTrailParams): void {
    this.store.dispatch(BucketlistActions.saveBiteTrailAsBucketList(params));
  }

  removeBiteFromBucketlist(params: RemoveBiteFromBucketlistParams): void {
    this.store.dispatch(BucketlistActions.removeBiteFromBucketlist(params));
  }

  tripById$(tripId: string): Observable<Trip | undefined> {
    return this.store.select(tripById(tripId));
  }

  /** `undefined` until the trip's Bites have been read. */
  tripBites$(tripId: string): Observable<Bite[] | undefined> {
    return this.store.select(tripBites(tripId));
  }

  loadMyTrips(): void {
    this.store.dispatch(TripActions.loadMyTrips());
  }

  /** See `TripActions.createTrip` for the options (issue #2506). */
  createTrip(
    draft: TripDraft,
    options: { bucketlistId?: string; open?: boolean } = {},
  ): void {
    this.store.dispatch(TripActions.createTrip({ draft, ...options }));
  }

  updateTrip(trip: Trip, draft: TripDraft): void {
    this.store.dispatch(TripActions.updateTrip({ trip, draft }));
  }

  deleteTrip(tripId: string): void {
    this.store.dispatch(TripActions.deleteTrip({ tripId }));
  }

  loadTripBites(trip: Trip): void {
    this.store.dispatch(TripActions.loadTripBites({ trip }));
  }

  /** Adds a place to try to a Bucket List (issue #2500). */
  addSpotToBucketlist(bucketlistId: string, spot: Spot): void {
    this.store.dispatch(
      BucketlistActions.addSpotToBucketlist({ bucketlistId, spot }),
    );
  }

  removeSpotFromBucketlist(bucketlistId: string, placeId: string): void {
    this.store.dispatch(
      BucketlistActions.removeSpotFromBucketlist({ bucketlistId, placeId }),
    );
  }

  /** Links a Bucket List as the trip's plan, or unlinks it (issue #2501). */
  setTripPlan(trip: Trip, bucketlistId?: string): void {
    this.store.dispatch(TripActions.setTripPlan({ trip, bucketlistId }));
  }

  /** Creates a Bucket List named after the trip and links it (issue #2501). */
  createTripPlan(trip: Trip): void {
    this.store.dispatch(TripActions.createTripPlan({ trip }));
  }

  submitDeleteBite(bite: Bite): void {
    this.store.dispatch(BiteActions.deleteBite({ bite }));
  }

  createBucketList(bucketlistName: string): void {
    this.store.dispatch(BucketlistActions.createBucketlist({ bucketlistName }));
  }

  deleteBucketlist(bucketlistId: string): void {
    this.store.dispatch(BucketlistActions.deleteBucketlist({ bucketlistId }));
  }

  updateBucketlistName(bucketlistId: string, name: string): void {
    this.store.dispatch(
      BucketlistActions.updateBucketlistName({ bucketlistId, name }),
    );
  }

  setBiteTriedOutStatus(params: {
    bucketlistId: string;
    biteId: string;
    checked: boolean;
  }): void {
    this.store.dispatch(BucketlistActions.setBiteTriedOutStatus(params));
  }

  setHomeSorting(sorting: string): void {
    this.store.dispatch(FilteringAndSortingActions.setHomeSorting({ sorting }));
  }

  setMyBitesSorting(sorting: string): void {
    this.store.dispatch(
      FilteringAndSortingActions.setMyBitesSorting({ sorting }),
    );
  }

  setRestaurantBitesSorting(sorting: string): void {
    this.store.dispatch(
      FilteringAndSortingActions.setRestaurantBitesSorting({ sorting }),
    );
  }

  setWeeklyBitesSorting(sorting: string): void {
    this.store.dispatch(
      FilteringAndSortingActions.setWeeklyBitesSorting({ sorting }),
    );
  }

  setHomeFilters(filters: {
    tagFilters: string[];
    distanceFilter: string;
    priceFilter: number;
  }): void {
    this.store.dispatch(FilteringAndSortingActions.setHomeFilters({ filters }));
  }

  clearHomeFilters(): void {
    this.store.dispatch(FilteringAndSortingActions.clearHomeFilters());
  }

  restartLatestBitesListener(): void {
    this.store.dispatch(BiteActions.restartLatestListener());
  }

  reloadGPSPosition(): void {
    this.store.dispatch(AppActions.reloadGPSPosition());
  }

  clearGpsError(): void {
    this.store.dispatch(AppActions.clearGPSError());
  }

  followUser(user: PublicUser): void {
    this.store.dispatch(AppActions.followUser({ user }));
  }

  unfollowUser(user: PublicUser): void {
    this.store.dispatch(AppActions.unfollowUser({ user }));
  }

  withdrawFollowRequest(user: PublicUser): void {
    this.store.dispatch(AppActions.withdrawFollowRequest({ user }));
  }

  blockUser(user: PublicUser): void {
    this.store.dispatch(AppActions.blockUser({ user }));
  }

  unblockUser(user: PublicUser): void {
    this.store.dispatch(AppActions.unblockUser({ user }));
  }

  updateLastSeen(): void {
    this.store.dispatch(AppActions.updateLastSeen());
  }

  updateUserMetadata(): void {
    this.store.dispatch(AppActions.updateUserMetadata());
  }

  savedNewBite(newBite: Bite): void {
    this.store.dispatch(
      BiteActions.savedBite({
        bite: newBite,
      }),
    );
  }

  /**
   * Reports a Bite that has just been created, as opposed to one that was
   * edited or whose local image state changed. Only this raises the signed-in
   * user's `biteCount` (issue #1310).
   */
  createdNewBite(newBite: Bite): void {
    this.store.dispatch(
      BiteActions.createdBite({
        bite: newBite,
      }),
    );
  }

  saveNewBite(): void {
    this.store.dispatch(BiteActions.saveNewBite());
  }
}
