import {
  computed,
  inject,
  Injectable,
  resource,
  ResourceLoader,
} from '@angular/core';
import {
  BiteTribeStoreService,
  DietaryFilterService,
  sortByCriteria,
} from 'bite-tribe/store';
import { toSignal } from '@angular/core/rxjs-interop';
import type {
  Bite,
  DietaryFilterSource,
  Like,
  LikeClick,
  Restaurant,
  WeekRange,
  WeeklyBites,
} from 'model';
import { NetworkStatusService } from 'common/networkstatus';
import { BiteTribeApiService } from 'bite-tribe/api';
import {
  closeTo,
  haversineDistance,
  matchRestaurantBites,
  resourceFailed,
  resourceValue,
  totalBiteCount,
} from 'utils';
import {
  getLocationPermissionState,
  openLocationSettings,
  requestLocationPermission,
  type LocationPermissionResult,
  type LocationPermissionState,
} from 'geolocation';

interface RestaurantBitesParams {
  sourceBiteId: string | undefined;
  restaurantIdOrName: string | undefined;
}

interface WeeklyBitesParams {
  range: WeekRange | undefined;
}

const EMPTY_WEEKLY_BITES: WeeklyBites = {
  weekStart: 0,
  weekEnd: 0,
  bites: [],
};

@Injectable({ providedIn: 'root' })
export class HomeDataAccessService {
  private readonly storeService = inject(BiteTribeStoreService);
  private readonly networkStatusService = inject(NetworkStatusService);
  private readonly api = inject(BiteTribeApiService);
  private readonly dietaryFilter = inject(DietaryFilterService);

  /**
   * The feed, and the member's dietary filter over it (GitHub issue #2200):
   * applied after the store's own filters and order, which it keeps.
   */
  sortedHomeBites = this.dietaryFilter.filtered(
    toSignal(this.storeService.sortedHomeBites$, {
      initialValue: [] as Bite[],
    }),
  );
  dietaryLabels = this.dietaryFilter.labels;
  dietarySettings = this.dietaryFilter.settings;
  sorting = toSignal(this.storeService.homeSorting$, {
    initialValue: 'distance',
  });
  myBites = toSignal(this.storeService.sortedMyBites$, {
    initialValue: [] as Bite[],
  });
  myBitesSorting = toSignal(this.storeService.myBitesSorting$, {
    initialValue: 'distance',
  });
  private readonly myProfile = toSignal(this.storeService.publicUser$);
  private readonly allMyBites = toSignal(this.storeService.myProfileBites$, {
    initialValue: [] as Bite[],
  });
  /**
   * The total of the user's Bites, counted the way the profile header counts
   * them. It reads the unfiltered list on purpose: `myBites` drops the Bites a
   * filter excludes, and the title reports the total (issue #1783).
   */
  myBiteCount = computed(() =>
    totalBiteCount(this.myProfile()?.biteCount, this.allMyBites().length),
  );
  restaurantBitesSorting = toSignal(this.storeService.restaurantBitesSorting$, {
    initialValue: 'createdAt',
  });
  weeklyBitesSorting = toSignal(this.storeService.weeklyBitesSorting$, {
    initialValue: 'createdAt',
  });
  bitesBySelectedBucketlist = toSignal(
    this.storeService.bitesBySelectedBucketlist$,
    { initialValue: [] as Bite[] },
  );
  allTags = toSignal(this.storeService.allTags$, {
    initialValue: [] as string[],
  });
  homeFilters = toSignal(this.storeService.homeFilters$, {
    initialValue: [] as string[],
  });
  userId = toSignal(this.storeService.userId$, { initialValue: '' });
  private readonly blockedUserIds = toSignal(
    this.storeService.blockedUserIds$,
    { initialValue: [] as string[] },
  );
  selectedBucketlist = toSignal(this.storeService.selectedBucketlist$, {
    requireSync: true,
  });
  triedOutBiteIds = computed(() => {
    return (
      this.selectedBucketlist()?.triedOutBites?.map(
        (triedOutBite) => triedOutBite.biteId,
      ) || []
    );
  });
  selectedBucketlistTitle = toSignal(
    this.storeService.selectedBucketlistTitle$,
    {
      requireSync: true,
    },
  );
  isAuthenticated = toSignal(this.storeService.isAuthenticated$, {
    initialValue: false,
  });
  isBitesLoading = toSignal(this.storeService.isBitesLoading$, {
    initialValue: true,
  });
  /** My Bites' own read, apart from the feed's (GitHub issue #2073). */
  isOwnBitesLoading = toSignal(this.storeService.isOwnBitesLoading$, {
    initialValue: false,
  });
  homeDistance = toSignal(this.storeService.homeDistance$);
  exchangeRates = toSignal(this.storeService.exchangeRates$, {
    initialValue: {},
  });
  preferedCurrency = toSignal(this.storeService.preferedCurrency$, {
    initialValue: 'EUR',
  });
  maxPriceHome = toSignal(this.storeService.maxPriceHome$, { initialValue: 0 });
  isReloading = toSignal(this.storeService.isReloadingHome$, {
    initialValue: false,
  });
  hasErrorLoadingGpsPosition = toSignal(
    this.storeService.hasErrorLoadingGpsPosition$,
    { initialValue: false },
  );
  hasErrorLoadingBites = toSignal(this.storeService.hasErrorLoadingBites$, {
    initialValue: false,
  });
  locationPermissionState = toSignal(
    this.storeService.locationPermissionState$,
  );
  biteById = toSignal(this.storeService.bite$);
  /** The route's restaurant, which names its Bites list without a Bite (#2320). */
  routeRestaurant = toSignal(this.storeService.restaurant$);
  private readonly gpsPosition = toSignal(this.storeService.position$);
  private readonly likes = toSignal(this.storeService.likes$, {
    initialValue: [] as Like[],
  });

  networkStatus = this.networkStatusService.status;

  restaurantBitesLoader: ResourceLoader<Bite[], RestaurantBitesParams> = async (
    loaderParams,
  ): Promise<Bite[]> => {
    const bites = await this.loadRestaurantBites(loaderParams);
    this.seedUserLikes(bites);
    return bites;
  };

  private readonly loadRestaurantBites: ResourceLoader<
    Bite[],
    RestaurantBitesParams
  > = async ({ params }): Promise<Bite[]> => {
    const { sourceBiteId, restaurantIdOrName } = params;

    if (!sourceBiteId) {
      return this.loadBitesAroundRestaurant(restaurantIdOrName);
    }

    let sourceBite: Bite | undefined;
    try {
      sourceBite = await this.api.biteById(sourceBiteId);
    } catch {
      return [];
    }

    let restaurant: Restaurant | undefined;
    try {
      if (restaurantIdOrName) {
        restaurant = await this.api.loadRestaurant(restaurantIdOrName);
      }
    } catch {
      // fall through to name-based matching below
    }

    if (restaurant?.mobile) {
      return this.loadLinkedBites(restaurant);
    }

    if (
      sourceBite?.position?.latitude === undefined ||
      sourceBite?.position?.longitude === undefined
    ) {
      return [];
    }

    const sourcePosition = sourceBite.position;
    const loadedSourceBiteId = sourceBite.id;

    let nearbyBites: Bite[];
    try {
      nearbyBites = await this.api.bitesByPosition({
        coords: {
          latitude: sourceBite.position.latitude,
          longitude: sourceBite.position.longitude,
        },
      } as GeolocationPosition);
    } catch {
      return [sourceBite];
    }

    const matchedBites = matchRestaurantBites(
      closeTo(nearbyBites, sourcePosition),
      restaurant,
      restaurantIdOrName || sourceBite.place,
    );

    if (!matchedBites.find((b) => b.id === loadedSourceBiteId)) {
      return [sourceBite, ...matchedBites];
    }

    return matchedBites;
  };

  /**
   * A restaurant's Bites when its page was opened without a Bite (GitHub issue
   * #2320), as from a notification about the restaurant. The same matching as
   * the Bite route, centred on the restaurant's own position instead of a
   * source Bite's. Without a stored restaurant there is nothing to centre on.
   */
  private async loadBitesAroundRestaurant(
    restaurantId: string | undefined,
  ): Promise<Bite[]> {
    if (!restaurantId) {
      return [];
    }

    let restaurant: Restaurant | undefined;
    try {
      restaurant = await this.api.loadRestaurant(restaurantId);
    } catch {
      return [];
    }

    if (restaurant?.mobile) {
      return this.loadLinkedBites(restaurant);
    }

    const position = restaurant?.position;

    if (position?.latitude === undefined || position?.longitude === undefined) {
      return [];
    }

    let nearbyBites: Bite[];
    try {
      nearbyBites = await this.api.bitesByPosition({
        coords: { latitude: position.latitude, longitude: position.longitude },
      } as GeolocationPosition);
    } catch {
      return [];
    }

    return matchRestaurantBites(
      closeTo(nearbyBites, position),
      restaurant,
      restaurantId,
    );
  }

  /**
   * A mobile vendor's Bites on either route (GitHub issue #2344): the Bites
   * linked to it, wherever they were eaten, as the owner's dashboard counts
   * them. Nothing near it or named like it counts, so the source Bite of the
   * Bite route is listed only when it is linked to the vendor.
   */
  private async loadLinkedBites(restaurant: Restaurant): Promise<Bite[]> {
    let linkedBites: Bite[];
    try {
      linkedBites = await this.api.loadLinkedRestaurantBites(
        restaurant.id,
        this.userId() || undefined,
        this.blockedUserIds(),
      );
    } catch {
      return [];
    }

    return matchRestaurantBites(linkedBites, restaurant, restaurant.id);
  }

  private seedUserLikes(bites: Bite[]): void {
    const userId = this.userId();

    if (!userId || bites.length === 0) {
      return;
    }

    void this.api
      .loadLikesForBites(bites, userId)
      .then((likes) => this.storeService.notifyLikesLoaded(likes))
      .catch(() => undefined);
  }

  restaurantBitesResource = resource({
    params: () => ({
      sourceBiteId: this.storeService.biteIdFromUrl(),
      restaurantIdOrName: this.storeService.restaurantIdFromUrl(),
    }),
    loader: this.restaurantBitesLoader.bind(this),
  });

  /**
   * Read guarded, and reported separately: `value()` throws once the read has
   * failed, which took down the binding that would have said so and left the
   * page on its skeleton. See GitHub issue #1232.
   */
  private readonly restaurantBitesValue = resourceValue(
    this.restaurantBitesResource,
    [] as Bite[],
  );

  restaurantBitesFailed = resourceFailed(this.restaurantBitesResource);

  restaurantBites = computed((): Bite[] => {
    const likes = this.likes();
    const gpsPosition = this.gpsPosition();
    const bites = this.restaurantBitesValue().map((bite) => ({
      ...bite,
      likes: likes.filter((like) => like.biteId === bite.id),
      distance: haversineDistance(
        bite.position?.latitude,
        bite.position?.longitude,
        gpsPosition?.latitude,
        gpsPosition?.longitude,
        'km',
      ),
    }));

    return sortByCriteria(
      bites,
      this.restaurantBitesSorting(),
      this.exchangeRates(),
    );
  });

  restaurantBitesLoading = computed(() =>
    this.restaurantBitesResource.isLoading(),
  );

  weeklyBitesLoader: ResourceLoader<WeeklyBites, WeeklyBitesParams> = async ({
    params,
  }): Promise<WeeklyBites> => {
    const result = await this.api.weeklyBites(params.range);

    if (!result) {
      return EMPTY_WEEKLY_BITES;
    }

    this.seedUserLikes(result.bites);

    return result;
  };

  weeklyBitesResource = resource({
    // The range is wrapped rather than passed straight through: a params signal
    // that reads `undefined` would leave the resource idle, and no range is a
    // valid request — the backend then answers with the previous calendar week.
    params: (): WeeklyBitesParams => ({
      range: this.storeService.weekRangeFromUrl(),
    }),
    loader: this.weeklyBitesLoader.bind(this),
    defaultValue: EMPTY_WEEKLY_BITES,
  });

  /** Read guarded for the same reason as the restaurant bites above (#1232). */
  private readonly weeklyBitesValue = resourceValue(
    this.weeklyBitesResource,
    EMPTY_WEEKLY_BITES,
  );

  weeklyBitesFailed = resourceFailed(this.weeklyBitesResource);

  weeklyBites = computed((): Bite[] => {
    const likes = this.likes();
    const gpsPosition = this.gpsPosition();
    // The callable already leaves out blocked accounts; this applies a block
    // placed after the week was loaded (GitHub issue #1609).
    const blocked = new Set(this.blockedUserIds());
    const bites = this.weeklyBitesValue()
      .bites.filter((bite) => !bite.userId || !blocked.has(bite.userId))
      .map((bite) => ({
        ...bite,
        likes: likes.filter((like) => like.biteId === bite.id),
        distance: haversineDistance(
          bite.position?.latitude,
          bite.position?.longitude,
          gpsPosition?.latitude,
          gpsPosition?.longitude,
          'km',
        ),
      }));

    return sortByCriteria(
      bites,
      this.weeklyBitesSorting(),
      this.exchangeRates(),
    );
  });

  weeklyBitesLoading = computed(() => this.weeklyBitesResource.isLoading());

  /**
   * The week the loaded bites belong to, as resolved by the backend. It is
   * undefined until the first load answers, so callers can hold back a week
   * label instead of showing a guessed range.
   */
  weeklyBitesRange = computed((): WeekRange | undefined => {
    const { weekStart, weekEnd } = this.weeklyBitesValue();

    if (weekStart === 0 && weekEnd === 0) {
      return undefined;
    }

    return { weekStart, weekEnd };
  });

  logout(): void {
    this.storeService.logout();
  }

  submitLikeClick(likeClick: LikeClick): void {
    this.storeService.submitLikeClick(likeClick);
  }

  deleteBite(bite: Bite): void {
    this.storeService.submitDeleteBite(bite);
  }

  updateBiteRating(params: { bite: Bite; rating: number }): void {
    this.storeService.saveEditedBite({ ...params.bite, rating: params.rating });
  }

  setHomeSorting(sorting: string): void {
    this.storeService.setHomeSorting(sorting);
  }

  setMyBitesSorting(sorting: string): void {
    this.storeService.setMyBitesSorting(sorting);
  }

  setRestaurantBitesSorting(sorting: string): void {
    this.storeService.setRestaurantBitesSorting(sorting);
  }

  setWeeklyBitesSorting(sorting: string): void {
    this.storeService.setWeeklyBitesSorting(sorting);
  }

  reloadWeeklyBites(): void {
    this.weeklyBitesResource.reload();
  }

  setFilters(filters: {
    tagFilters: string[];
    distanceFilter: string;
    priceFilter: number;
  }): void {
    this.storeService.setHomeFilters(filters);
  }

  clearFilters(): void {
    this.storeService.clearHomeFilters();
  }

  setDietaryFilterEnabled(enabled: boolean): void {
    this.dietaryFilter.setEnabled(enabled);
  }

  setDietaryFilterSource(source: DietaryFilterSource): void {
    this.dietaryFilter.setSource(source);
  }

  reloadGPSPosition(): void {
    this.storeService.reloadGPSPosition();
  }

  clearGpsError(): void {
    this.storeService.clearGpsError();
  }

  getLocationPermissionState(): Promise<LocationPermissionState> {
    return getLocationPermissionState();
  }

  requestLocationPermission(): Promise<LocationPermissionResult> {
    return requestLocationPermission();
  }

  openLocationSettings(): Promise<boolean> {
    return openLocationSettings();
  }

  markBiteAsTriedOut(params: { biteId: string; checked: boolean }): void {
    const bucketlistId = this.selectedBucketlist()?.id;

    if (!bucketlistId) {
      return;
    }

    this.storeService.setBiteTriedOutStatus({
      bucketlistId,
      ...params,
    });
  }
}
