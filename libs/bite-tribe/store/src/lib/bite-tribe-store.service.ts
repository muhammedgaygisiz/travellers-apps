import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import { Login, StoreService } from 'utils';
import { fromAuth } from 'ta-firestore';
import { Store } from '@ngrx/store';
import { BiteActions } from './bites/actions';
import { loadedReviewsFromApi } from './reviews/actions';
import { bites, sortedHomeBites } from './bites/home-bites.selector';
import {
  bitesByUser,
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
import { toSignal } from '@angular/core/rxjs-interop';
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

  loginFailed = toSignal(this.store.select(fromAuth.selectLoginFailed), {
    initialValue: false,
  });

  loginPending = toSignal(this.store.select(fromAuth.selectLoginPending), {
    initialValue: false,
  });

  bites$ = this.store.select(bites);
  nearbyRestaurants$ = this.store.select(nearbyRestaurants);
  tagSuggestionsForEditingBite$ = this.store.select(
    tagSuggestionsForEditingBite,
  );
  sortedHomeBites$ = this.store.select(sortedHomeBites);
  sortedBucketlists$ = this.store.select(sortedBucketlists);
  /** The signed-in user's trips, newest start date first (issue #2352). */
  sortedTrips$ = this.store.select(sortedTrips);
  tripsLoaded$ = this.store.select(tripsLoaded);
  homeSorting$ = this.store.select(homeSorting);
  bite$ = this.store.select(bite);
  sortedMyBites$ = this.store.select(sortedBitesByUser);
  myBitesSorting$ = this.store.select(myBitesSorting);
  sortedRestaurantBites$ = this.store.select(sortedBitesByRestaurant);
  restaurantBitesSorting$ = this.store.select(restaurantBitesSorting);
  weeklyBitesSorting$ = this.store.select(weeklyBitesSorting);
  bitesByUser$ = this.store.select(bitesByUser);
  myProfileBites$ = this.store.select(myProfileBites);
  bitesBySelectedBucketlist$ = this.store.select(bitesByBucketlist);
  allTags$ = this.store.select(allTags);
  bitesByRestaurant$ = this.store.select(bitesByRestaurant);
  restaurant$ = this.store.select(restaurant);
  restaurantNotFound$ = this.store.select(restaurantNotFound);
  restaurants$ = this.store.select(restaurants);
  menu$ = this.store.select(menu);
  isMenuLoading$ = this.store.select(isMenuLoading);
  isMenuUnavailable$ = this.store.select(isMenuUnavailable);
  reviews$ = this.store.select(reviews);
  reviewThreads$ = this.store.select(reviewThreads);
  bucketlists$ = this.store.select(bucketlists);
  currencyFromSettings$ = this.store.select(currency);
  favCurrenciesFromSettings$ = this.store.select(favCurrencies);
  restaurantToCreate$ = this.store.select(restaurantToCreate);
  exchangeRates$ = this.store.select(exchangeRates);
  preferedCurrency$ = this.store.select(preferredCurrency);
  maxPriceHome$ = this.store.select(homeMaxPriceFilter);
  isReloadingHome$ = this.store.select(isReloadingHome);
  hasErrorLoadingGpsPosition$ = this.store.select(hasErrorLoadingGpsPosition);
  hasErrorLoadingBites$ = this.store.select(hasErrorLoadingBites);
  locationPermissionState$ = this.store.select(locationPermissionState);

  likes$ = this.store.select(likes);
  userId$ = this.store.select(fromAuth.selectUserId);
  user$ = this.store.select(fromAuth.selectUser);
  settings$ = this.store.select(settings);
  isPublicProfile$ = this.store.select(isPublicProfile);
  publicUser$ = this.store.select(publicUser);
  position$ = this.store.select(gpsPosition);
  cachedBite$ = this.store.select(cachedBite);
  selectedBucketlist$ = this.store.select(selectedBucketlist);
  selectedBucketlistTitle$ = this.store.select(selectedBucketlistTitle);
  isAuthenticated$ = this.store.select(fromAuth.selectIsAuthenticated);
  isBitesLoading$ = this.store.select(isBitesLoading);
  isOwnBitesLoading$ = this.store.select(isOwnBitesLoading);
  homeFilters$ = this.store.select(homeFilters);
  homeDistance$ = this.store.select(homeDistance);
  profileMetadata$ = this.store.select(profileMetadata);
  blockedUserIds$ = this.store.select(blockedUserIds);

  type$ = this.store.select(followType);
  userIdFromUrl$ = this.store.select(userIdFromUrl);
  biteIdFromUrl$ = this.store.select(biteIdFromUrl);
  restaurantIdFromUrl$ = this.store.select(restaurantIdFromUrlSelector);
  biteTrailIdFromUrl$ = this.store.select(biteTrailIdFromUrlSelector);
  weekRangeFromUrl$ = this.store.select(weekRangeFromUrlSelector);
  highlightedThreadIdFromUrl$ = this.store.select(
    highlightedThreadIdFromUrlSelector,
  );

  bucketlist = toSignal(this.store.select(selectedBucketlist));
  user = toSignal(this.user$);
  followType = toSignal(this.type$);
  private readonly userId = toSignal(this.userId$);

  type = toSignal(this.type$);
  userIdFromUrl = toSignal(this.userIdFromUrl$);
  biteIdFromUrl = toSignal(this.biteIdFromUrl$);
  restaurantIdFromUrl = toSignal(this.restaurantIdFromUrl$);
  biteTrailIdFromUrl = toSignal(this.biteTrailIdFromUrl$);
  weekRangeFromUrl = toSignal(this.weekRangeFromUrl$);
  highlightedThreadIdFromUrl = toSignal(this.highlightedThreadIdFromUrl$);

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

  createTrip(draft: TripDraft): void {
    this.store.dispatch(TripActions.createTrip({ draft }));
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
