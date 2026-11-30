import { inject, Injectable } from '@angular/core';
import { BiteTribeStoreService, DietaryFilterService } from 'bite-tribe/store';
import { toSignal } from '@angular/core/rxjs-interop';
import type { Bite, DietaryFilterSource, LikeClick } from 'model';
import {
  getLocationPermissionState,
  openLocationSettings,
  requestLocationPermission,
  type LocationPermissionResult,
  type LocationPermissionState,
} from 'geolocation';

@Injectable({
  providedIn: 'root',
})
export class MapDataAccessService {
  private readonly storeService = inject(BiteTribeStoreService);

  private readonly dietaryFilter = inject(DietaryFilterService);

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
