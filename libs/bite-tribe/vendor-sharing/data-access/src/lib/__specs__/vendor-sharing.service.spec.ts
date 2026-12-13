import { TestBed } from '@angular/core/testing';
import { ErrorHandler, signal, type WritableSignal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { App } from '@capacitor/app';
import { BiteTribeApiService } from 'bite-tribe/api';
import { BiteTribeStoreService } from 'bite-tribe/store';
import {
  getCurrentPosition,
  getLocationPermissionState,
  requestLocationPermission,
  watchPosition,
} from 'geolocation';
import {
  VENDOR_SHARING_SUPPORTED,
  VendorSharingService,
} from '../vendor-sharing.service';
import { MAX_FIX_AGE_MS, REPORT_EVERY_MS } from '../report-rule';

jest.mock('geolocation', () => ({
  getCurrentPosition: jest.fn(),
  getLocationPermissionState: jest.fn(),
  requestLocationPermission: jest.fn(),
  watchPosition: jest.fn(),
}));

jest.mock('@capacitor/app', () => ({
  App: { addListener: jest.fn() },
}));

const NOW = 1_800_000_000_000;
const VENDOR = { id: 'cart-1', name: 'Bánh Mì Cart' };

interface FakePosition {
  coords: { latitude: number; longitude: number };
  timestamp: number;
}

const positionAt = (
  latitude: number,
  timestamp = Date.now(),
): FakePosition => ({
  coords: { latitude, longitude: 106.7009 },
  timestamp,
});

const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
};

describe(VendorSharingService.name, () => {
  let service: VendorSharingService;
  let api: {
    saveCurrentPositionForRestaurant: jest.Mock;
    loadMobileVendorsHeldBy: jest.Mock;
  };
  let userId$: WritableSignal<string>;
  let onFix: (position: FakePosition) => void;
  let onAppState: (state: { isActive: boolean }) => void;
  let stopWatching: jest.Mock;
  let removeListener: jest.Mock;

  const setUp = (supported = true): void => {
    TestBed.configureTestingModule({
      providers: [
        { provide: BiteTribeApiService, useValue: api },
        { provide: BiteTribeStoreService, useValue: { userId: userId$ } },
        { provide: VENDOR_SHARING_SUPPORTED, useValue: supported },
        { provide: ErrorHandler, useValue: { handleError: jest.fn() } },
      ],
    });
    service = TestBed.inject(VendorSharingService);
  };

  const writes = (): unknown[] =>
    api.saveCurrentPositionForRestaurant.mock.calls.map(([, value]) => value);

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
    jest.clearAllMocks();
    api = {
      saveCurrentPositionForRestaurant: jest.fn().mockResolvedValue(undefined),
      loadMobileVendorsHeldBy: jest.fn().mockResolvedValue([]),
    };
    userId$ = signal('owner-1');
    stopWatching = jest.fn().mockResolvedValue(undefined);
    removeListener = jest.fn();
    (getLocationPermissionState as jest.Mock).mockResolvedValue('granted');
    (getCurrentPosition as jest.Mock).mockReturnValue(of(positionAt(10.7769)));
    (watchPosition as jest.Mock).mockImplementation(async (callback) => {
      onFix = callback;

      return stopWatching;
    });
    (App.addListener as jest.Mock).mockImplementation((_event, callback) => {
      onAppState = callback;

      return Promise.resolve({ remove: removeListener });
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('switching on', () => {
    it('should write a tracked position at once, stale 15 minutes later', async () => {
      setUp();

      await service.start(VENDOR);

      expect(api.saveCurrentPositionForRestaurant).toHaveBeenCalledWith(
        'cart-1',
        {
          latitude: 10.7769,
          longitude: 106.7009,
          mode: 'tracked',
          setAtTimestamp: NOW,
          staleAtTimestamp: NOW + 15 * 60 * 1000,
        },
      );
      expect(service.sharing()).toEqual({
        restaurantId: 'cart-1',
        name: 'Bánh Mì Cart',
      });
      expect(watchPosition).toHaveBeenCalled();
    });

    it('should ask for location access when it was never asked', async () => {
      (getLocationPermissionState as jest.Mock).mockResolvedValue('prompt');
      (requestLocationPermission as jest.Mock).mockResolvedValue('granted');
      setUp();

      await service.start(VENDOR);

      expect(requestLocationPermission).toHaveBeenCalled();
      expect(service.sharing()).toBeDefined();
    });

    it('should stay off and say why when location access is refused', async () => {
      (getLocationPermissionState as jest.Mock).mockResolvedValue('denied');
      setUp();

      await service.start(VENDOR);

      expect(service.sharing()).toBeUndefined();
      expect(service.problem()).toEqual({
        restaurantId: 'cart-1',
        reason: 'permission-denied',
      });
      expect(api.saveCurrentPositionForRestaurant).not.toHaveBeenCalled();
    });

    it('should stay off and say why when no position is found', async () => {
      (getCurrentPosition as jest.Mock).mockReturnValue(
        throwError(() => new Error('timeout')),
      );
      setUp();

      await service.start(VENDOR);

      expect(service.sharing()).toBeUndefined();
      expect(service.problem()?.reason).toBe('no-fix');
    });

    it('should offer nothing off the phone app', async () => {
      setUp(false);

      await service.start(VENDOR);

      expect(service.sharing()).toBeUndefined();
      expect(getLocationPermissionState).not.toHaveBeenCalled();
    });
  });

  describe('while sharing', () => {
    beforeEach(async () => {
      setUp();
      await service.start(VENDOR);
      api.saveCurrentPositionForRestaurant.mockClear();
    });

    it('should not report a fix that is neither 60 seconds nor 50 metres on', async () => {
      jest.advanceTimersByTime(20_000);
      onFix(positionAt(10.777));
      await flush();

      expect(api.saveCurrentPositionForRestaurant).not.toHaveBeenCalled();
    });

    it('should report once the phone moved 50 metres', async () => {
      jest.setSystemTime(NOW + 20_000);
      onFix(positionAt(10.7774));
      await flush();

      expect(writes()).toEqual([
        expect.objectContaining({ latitude: 10.7774, mode: 'tracked' }),
      ]);
    });

    it('should report every 60 seconds while the phone stands still', async () => {
      onFix(positionAt(10.7769));
      jest.setSystemTime(NOW + REPORT_EVERY_MS - 1_000);
      onFix(positionAt(10.7769));
      await jest.advanceTimersByTimeAsync(15_000);

      expect(writes()).toEqual([
        expect.objectContaining({
          setAtTimestamp: expect.any(Number),
          mode: 'tracked',
        }),
      ]);
    });

    it('should try a failed write again with the next report and stay on', async () => {
      api.saveCurrentPositionForRestaurant.mockRejectedValueOnce(
        new Error('offline'),
      );
      jest.setSystemTime(NOW + REPORT_EVERY_MS);
      onFix(positionAt(10.7769));
      await flush();
      jest.setSystemTime(NOW + REPORT_EVERY_MS + 15_000);
      onFix(positionAt(10.7769));
      await flush();

      expect(api.saveCurrentPositionForRestaurant).toHaveBeenCalledTimes(2);
      expect(service.sharing()).toBeDefined();
    });

    it('should stop watching in the background and resume in the foreground', async () => {
      onAppState({ isActive: false });
      await flush();

      expect(stopWatching).toHaveBeenCalled();
      expect(service.sharing()).toBeDefined();

      jest.setSystemTime(NOW + 10 * 60 * 1000);
      await jest.advanceTimersByTimeAsync(60_000);
      expect(api.saveCurrentPositionForRestaurant).not.toHaveBeenCalled();

      onAppState({ isActive: true });
      await flush();
      onFix(positionAt(10.7769));
      await flush();

      expect(watchPosition).toHaveBeenCalledTimes(2);
      expect(api.saveCurrentPositionForRestaurant).toHaveBeenCalledTimes(1);
    });

    it('should not count a phone that keeps sending fixes as stalled', async () => {
      for (let second = 30; second <= 300; second += 30) {
        jest.setSystemTime(NOW + second * 1000);
        onFix(positionAt(10.7769));
        await jest.advanceTimersByTimeAsync(0);
      }
      await jest.advanceTimersByTimeAsync(15_000);

      expect(service.stalled()).toBe(false);
      expect(watchPosition).toHaveBeenCalledTimes(1);
    });

    it('should say so and watch again when no fix arrived for 2 minutes', async () => {
      await jest.advanceTimersByTimeAsync(MAX_FIX_AGE_MS + 15_000);

      expect(service.stalled()).toBe(true);
      expect(stopWatching).toHaveBeenCalled();
      expect(watchPosition).toHaveBeenCalledTimes(2);
      expect(service.sharing()).toBeDefined();
    });

    it('should report again and clear the warning once a fix arrives', async () => {
      await jest.advanceTimersByTimeAsync(MAX_FIX_AGE_MS + 15_000);
      onFix(positionAt(10.7779));
      await flush();

      expect(service.stalled()).toBe(false);
      expect(writes().at(-1)).toEqual(
        expect.objectContaining({ latitude: 10.7779, mode: 'tracked' }),
      );
    });

    it('should keep the warning when the new watch only hands back the old fix', async () => {
      await jest.advanceTimersByTimeAsync(MAX_FIX_AGE_MS + 15_000);
      onFix(positionAt(10.7769, NOW));
      await flush();

      expect(service.stalled()).toBe(true);
    });

    it('should keep the warning when the new watch hands back a last known fix it never sent', async () => {
      await jest.advanceTimersByTimeAsync(MAX_FIX_AGE_MS + 15_000);
      // The phone kept a fix from 30 s after the start that no watch got.
      onFix(positionAt(10.7769, NOW + 30_000));
      await flush();

      expect(service.stalled()).toBe(true);
    });

    it('should not count the time in the background as stalled', async () => {
      onAppState({ isActive: false });
      await flush();
      jest.setSystemTime(NOW + 10 * 60 * 1000);
      onAppState({ isActive: true });
      await flush();
      await jest.advanceTimersByTimeAsync(15_000);

      expect(service.stalled()).toBe(false);
    });

    it('should clear the warning when sharing stops', async () => {
      await jest.advanceTimersByTimeAsync(MAX_FIX_AGE_MS + 15_000);

      await service.stop();

      expect(service.stalled()).toBe(false);
    });

    it('should delete the position on Stop', async () => {
      await service.stop();

      expect(api.saveCurrentPositionForRestaurant).toHaveBeenCalledWith(
        'cart-1',
        undefined,
      );
      expect(service.sharing()).toBeUndefined();
      expect(stopWatching).toHaveBeenCalled();
      expect(removeListener).toHaveBeenCalled();
    });

    it('should delete only after a report still being written', async () => {
      let finishReport!: () => void;
      api.saveCurrentPositionForRestaurant.mockImplementationOnce(
        () => new Promise<void>((resolve) => (finishReport = resolve)),
      );
      jest.setSystemTime(NOW + REPORT_EVERY_MS);
      onFix(positionAt(10.7769));

      const stopping = service.stop();
      await flush();
      expect(api.saveCurrentPositionForRestaurant).toHaveBeenCalledTimes(1);

      finishReport();
      await stopping;

      expect(writes()).toEqual([expect.anything(), undefined]);
    });

    it('should say so when Stop could not delete the position', async () => {
      api.saveCurrentPositionForRestaurant.mockRejectedValueOnce(
        new Error('offline'),
      );

      await service.stop();

      expect(service.sharing()).toBeUndefined();
      expect(service.problem()?.reason).toBe('stop-failed');
    });

    it('should end sharing when the account signs out', async () => {
      userId$.set('');
      TestBed.tick();
      await flush();

      expect(service.sharing()).toBeUndefined();
      expect(api.saveCurrentPositionForRestaurant).not.toHaveBeenCalled();
    });
  });

  describe('the held mobile vendors', () => {
    it('should read the vendors of the signed-in account', async () => {
      api.loadMobileVendorsHeldBy.mockResolvedValue([
        { ...VENDOR, mobile: true },
      ]);
      setUp();
      TestBed.tick();
      await jest.runAllTimersAsync();

      expect(api.loadMobileVendorsHeldBy).toHaveBeenCalledWith('owner-1');
      expect(service.mobileVendors()).toEqual([{ ...VENDOR, mobile: true }]);
    });

    it('should read nothing off the phone app', async () => {
      setUp(false);
      TestBed.tick();
      await jest.runAllTimersAsync();

      expect(api.loadMobileVendorsHeldBy).not.toHaveBeenCalled();
      expect(service.mobileVendors()).toEqual([]);
    });
  });
});
