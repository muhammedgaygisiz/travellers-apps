import { BehaviorSubject, of } from 'rxjs';
import {
  FOOD_TRUCKS_LAYER_KEY,
  HOME_MAP_VENDOR_RADIUS_IN_M,
  MapDataAccessService,
} from '../map-data-access.service';
import { BiteTribeApiService } from 'bite-tribe/api';
import { Preferences } from '@capacitor/preferences';
import { BiteTribeStoreService, DietaryFilterService } from 'bite-tribe/store';
import { signal, type Signal } from '@angular/core';
import { inject, TestBed } from '@angular/core/testing';
import { provideMockStore } from '@ngrx/store/testing';
import type { LikeClick } from 'model';
import {
  getLocationPermissionState,
  openLocationSettings,
  requestLocationPermission,
} from 'geolocation';

jest.mock('geolocation', () => ({
  getLocationPermissionState: jest.fn(),
  openLocationSettings: jest.fn(),
  requestLocationPermission: jest.fn(),
}));

jest.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: jest.fn().mockResolvedValue({ value: null }),
    set: jest.fn().mockResolvedValue(undefined),
  },
}));

const position$ = new BehaviorSubject<{
  latitude: number;
  longitude: number;
} | null>(null);

const api = { loadMobileVendorsNear: jest.fn() };

const getLocationPermissionStateMock = getLocationPermissionState as jest.Mock;
const openLocationSettingsMock = openLocationSettings as jest.Mock;
const requestLocationPermissionMock = requestLocationPermission as jest.Mock;

class Mock {
  bites$ = of([]);
  sortedMyBites$ = of([]);
  bitesBySelectedBucketlist$ = of([]);
  userId$ = of('test-user-id');
  selectedBucketlist$ = of(null);
  isAuthenticated$ = of(false);
  position$ = position$;
  logout = (): null => null;
  submitLikeClick = (): null => null;
  reloadGPSPosition = (): null => null;
}

const dietaryFilter = {
  labels: signal([]),
  settings: signal({ enabled: true, source: 'reported' }),
  filtered: <T>(source: Signal<T>): Signal<T> => source,
  setEnabled: jest.fn(),
  setSource: jest.fn(),
};

describe(MapDataAccessService.name, () => {
  let biteTribeStoreService: BiteTribeStoreService;

  afterEach(() => {
    jest.clearAllMocks();
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        MapDataAccessService,
        provideMockStore(),
        { provide: BiteTribeStoreService, useClass: Mock },
        { provide: DietaryFilterService, useValue: dietaryFilter },
        { provide: BiteTribeApiService, useValue: api },
      ],
    }).compileComponents();
    biteTribeStoreService = TestBed.inject(BiteTribeStoreService);
  });

  it('should create the service', inject(
    [MapDataAccessService],
    (service: MapDataAccessService) => {
      expect(service).toBeTruthy();
    },
  ));

  describe('logout', () => {
    it('should call logout on BiteTribeStoreService', inject(
      [MapDataAccessService],
      (service: MapDataAccessService) => {
        const logoutSpy = jest.spyOn(biteTribeStoreService, 'logout');
        service.logout();
        expect(logoutSpy).toHaveBeenCalledTimes(1);
      },
    ));
  });

  describe('reloadGPSPosition', () => {
    it('should call reloadGPSPosition on BiteTribeStoreService', inject(
      [MapDataAccessService],
      (service: MapDataAccessService) => {
        const reloadSpy = jest.spyOn(
          biteTribeStoreService,
          'reloadGPSPosition',
        );
        service.reloadGPSPosition();
        expect(reloadSpy).toHaveBeenCalledTimes(1);
      },
    ));
  });

  describe('submitLikeClick', () => {
    it('should forward the like click to BiteTribeStoreService', inject(
      [MapDataAccessService],
      (service: MapDataAccessService) => {
        const submitLikeClickSpy = jest
          .spyOn(biteTribeStoreService, 'submitLikeClick')
          .mockImplementation();
        const likeClick: LikeClick = {
          likeType: 'thumbup',
          biteId: '456',
          action: 'save',
        };

        service.submitLikeClick(likeClick);

        expect(submitLikeClickSpy).toHaveBeenCalledTimes(1);
        expect(submitLikeClickSpy).toHaveBeenCalledWith(likeClick);
      },
    ));
  });

  /**
   * The map's My Position button settles the permission before it reads, so
   * these three routes have to reach `libs/common/geolocation` rather than a
   * re-implemented check — that is how a stray `requestPermissions` call gets
   * reintroduced (issue #1183).
   */
  describe('location permissions', () => {
    it('should delegate reading the permission state', inject(
      [MapDataAccessService],
      async (service: MapDataAccessService) => {
        getLocationPermissionStateMock.mockResolvedValue('denied');

        await expect(service.getLocationPermissionState()).resolves.toBe(
          'denied',
        );
        expect(getLocationPermissionStateMock).toHaveBeenCalledTimes(1);
      },
    ));

    it('should delegate requesting location permission', inject(
      [MapDataAccessService],
      async (service: MapDataAccessService) => {
        requestLocationPermissionMock.mockResolvedValue('granted');

        await expect(service.requestLocationPermission()).resolves.toBe(
          'granted',
        );
        expect(requestLocationPermissionMock).toHaveBeenCalledTimes(1);
      },
    ));

    it('should delegate opening location settings', inject(
      [MapDataAccessService],
      async (service: MapDataAccessService) => {
        openLocationSettingsMock.mockResolvedValue(true);

        await expect(service.openLocationSettings()).resolves.toBe(true);
        expect(openLocationSettingsMock).toHaveBeenCalledTimes(1);
      },
    ));
  });

  // GitHub issue #2200: the home map's Bites are under the dietary filter.
  it('hands the dietary switch and reach to the filter', inject(
    [MapDataAccessService],
    (service: MapDataAccessService) => {
      service.setDietaryFilterEnabled(false);
      service.setDietaryFilterSource('declared');

      expect(dietaryFilter.setEnabled).toHaveBeenCalledWith(false);
      expect(dietaryFilter.setSource).toHaveBeenCalledWith('declared');
    },
  ));

  /** The home map's "Food trucks" layer (GitHub issue #2343). */
  describe('food trucks layer', () => {
    const vendor = { id: 'taco', name: 'Taco Rueda', mobile: true };
    const settle = async (): Promise<void> => {
      await new Promise((resolve) => setTimeout(resolve));
      TestBed.tick();
      await new Promise((resolve) => setTimeout(resolve));
    };

    beforeEach(() => {
      position$.next({ latitude: 50.94, longitude: 6.96 });
      api.loadMobileVendorsNear.mockResolvedValue([vendor]);
    });

    afterEach(() => position$.next(null));

    it('is off by default and reads no vendor', async () => {
      const service = TestBed.inject(MapDataAccessService);
      await settle();

      expect(service.foodTrucksLayer()).toBe(false);
      expect(service.vendors()).toEqual([]);
      expect(api.loadMobileVendorsNear).not.toHaveBeenCalled();
    });

    it('reads the vendors around the device once on, and remembers the choice', async () => {
      const service = TestBed.inject(MapDataAccessService);

      service.setFoodTrucksLayer(true);
      await settle();

      expect(api.loadMobileVendorsNear).toHaveBeenCalledWith(
        { latitude: 50.94, longitude: 6.96 },
        HOME_MAP_VENDOR_RADIUS_IN_M,
      );
      expect(service.vendors()).toEqual([vendor]);
      expect(Preferences.set).toHaveBeenCalledWith({
        key: FOOD_TRUCKS_LAYER_KEY,
        value: 'true',
      });
    });

    it('reloads the vendors with a new device position', async () => {
      const service = TestBed.inject(MapDataAccessService);
      service.setFoodTrucksLayer(true);
      await settle();

      position$.next({ latitude: 50.94, longitude: 6.96 });
      await settle();

      expect(api.loadMobileVendorsNear).toHaveBeenCalledTimes(2);
    });

    it('is still on after a restart', async () => {
      jest.mocked(Preferences.get).mockResolvedValueOnce({ value: 'true' });

      const service = TestBed.inject(MapDataAccessService);
      await settle();

      expect(service.foodTrucksLayer()).toBe(true);
      expect(Preferences.get).toHaveBeenCalledWith({
        key: FOOD_TRUCKS_LAYER_KEY,
      });
    });

    it('keeps the choice for this session when the device cannot store it', async () => {
      jest
        .mocked(Preferences.set)
        .mockRejectedValueOnce(new Error('storage full'));
      const service = TestBed.inject(MapDataAccessService);

      service.setFoodTrucksLayer(true);
      await settle();

      expect(service.foodTrucksLayer()).toBe(true);
      expect(service.vendors()).toEqual([vendor]);
    });

    it('shows no vendor once turned off, and a failed read shows none', async () => {
      const service = TestBed.inject(MapDataAccessService);
      api.loadMobileVendorsNear.mockRejectedValue(new Error('denied'));

      service.setFoodTrucksLayer(true);
      await settle();
      expect(service.vendors()).toEqual([]);

      service.setFoodTrucksLayer(false);
      await settle();
      expect(service.vendors()).toEqual([]);
    });
  });
});
