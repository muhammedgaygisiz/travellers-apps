import { computed, inject, Injectable, resource, signal } from '@angular/core';
import { BiteTribeStoreService, DietaryFilterService } from 'bite-tribe/store';
import { toSignal } from '@angular/core/rxjs-interop';
import { Preferences } from '@capacitor/preferences';
import { BiteTribeApiService } from 'bite-tribe/api';
import { resourceValue } from 'utils';
import type {
  Bite,
  DietaryFilterSource,
  Geopoint,
  LikeClick,
  Restaurant,
} from 'model';
import {
  getLocationPermissionState,
  openLocationSettings,
  requestLocationPermission,
  type LocationPermissionResult,
  type LocationPermissionState,
} from 'geolocation';

/** Where the guest's choice of the "Food trucks" layer is kept on the device. */
export const FOOD_TRUCKS_LAYER_KEY = 'home-map-food-trucks-layer';

/**
 * How far around the device the layer reads vendors: the radius the home
 * map's Bites are read in by `loadBitesByLocation` (GitHub issue #2343).
 */
export const HOME_MAP_VENDOR_RADIUS_IN_M = 10 * 1000;

@Injectable({
  providedIn: 'root',
})
export class MapDataAccessService {
  private readonly storeService = inject(BiteTribeStoreService);

  private readonly dietaryFilter = inject(DietaryFilterService);

  private readonly api = inject(BiteTribeApiService);

  /** The home map's Bites, under the member's dietary filter (issue #2200). */
  bites = this.dietaryFilter.filtered(
    toSignal(this.storeService.bites$, { initialValue: [] as Bite[] }),
  );
  dietaryLabels = this.dietaryFilter.labels;
  dietarySettings = this.dietaryFilter.settings;
  bitesBySelectedBucketlist = toSignal(
    this.storeService.bitesBySelectedBucketlist$,
    {
      initialValue: [] as Bite[],
    },
  );
  myBites = toSignal(this.storeService.sortedMyBites$, {
    initialValue: [] as Bite[],
  });
  userId = toSignal(this.storeService.userId$, { initialValue: '' });
  isAuthenticated = toSignal(this.storeService.isAuthenticated$, {
    initialValue: false,
  });
  selectedBucketlist = toSignal(this.storeService.selectedBucketlist$, {
    requireSync: true,
  });
  gpsPosition = toSignal(this.storeService.position$);

  /**
   * Whether the home map's "Food trucks" layer is on (GitHub issue #2343).
   * Off until the guest turns it on, and remembered on the device.
   */
  readonly foodTrucksLayer = signal(false);

  /**
   * The mobile vendors around the device while the layer is on, and nothing
   * read while it is off. The read follows the GPS position, which every
   * reload of the map's Bites renews (pull to refresh, My position), so the
   * vendors reload with them. No live listener: a vendor whose position goes
   * stale while the map is open leaves it at the next reload.
   */
  private readonly vendorsResource = resource({
    params: (): Geopoint | undefined => {
      const position = this.gpsPosition();

      return this.foodTrucksLayer() && position
        ? { latitude: position.latitude, longitude: position.longitude }
        : undefined;
    },
    loader: ({ params }) =>
      this.api.loadMobileVendorsNear(params, HOME_MAP_VENDOR_RADIUS_IN_M),
  });

  /** A failed read shows no vendor rather than breaking the map. */
  private readonly vendorsValue = resourceValue(
    this.vendorsResource,
    [] as Restaurant[],
  );

  /** The vendors the layer draws, or none while it is off. */
  readonly vendors = computed((): Restaurant[] =>
    this.foodTrucksLayer() ? this.vendorsValue() : [],
  );

  /** A choice made on this run wins over the one still being restored. */
  private foodTrucksLayerChosen = false;

  constructor() {
    void this.restoreFoodTrucksLayer();
  }

  setFoodTrucksLayer(on: boolean): void {
    this.foodTrucksLayerChosen = true;
    this.foodTrucksLayer.set(on);
    void Preferences.set({
      key: FOOD_TRUCKS_LAYER_KEY,
      value: String(on),
    }).catch(() => undefined);
  }

  private async restoreFoodTrucksLayer(): Promise<void> {
    try {
      const { value } = await Preferences.get({ key: FOOD_TRUCKS_LAYER_KEY });

      if (!this.foodTrucksLayerChosen) {
        this.foodTrucksLayer.set(value === 'true');
      }
    } catch {
      // Unreadable storage keeps the default: off.
    }
  }

  logout(): void {
    this.storeService.logout();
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

  submitLikeClick(likeClick: LikeClick): void {
    this.storeService.submitLikeClick(likeClick);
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
}
