import { TestScheduler } from 'rxjs/testing';
import { defer, Observable, of, Subject, switchMap } from 'rxjs';
import { NavController, Platform } from '@ionic/angular';
import { provideMockActions } from '@ngrx/effects/testing';
import { TestBed } from '@angular/core/testing';
import { AnalyticsEvent, AnalyticsService, fromAuth } from 'ta-firestore';
import { AppActions } from '../actions';
import { AppEffect } from '../effects';
import { OwnProfileSessionsService } from '../own-profile-sessions.service';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { BiteTribeApiService } from 'bite-tribe/api';
import type { PublicUser, Settings } from 'model';
import { BiteTribeStoreService } from '../../bite-tribe-store.service';
import { Action, Store } from '@ngrx/store';
import { getEffectsMetadata } from '@ngrx/effects';
import SpyInstance = MockInstance;
import { gpsPosition, publicUser } from '../selectors';
import { LocationPermissionNotGrantedError } from 'geolocation';
import type { MockInstance } from 'vitest';

const getCurrentPositionMock = vi.hoisted(() => vi.fn());
vi.mock('geolocation', () => ({
  getCurrentPosition: (): void => getCurrentPositionMock(),
  // Mirrors the real error so the effect's `instanceof` branch is exercised
  // without pulling the Capacitor plugin into this spec.
  LocationPermissionNotGrantedError: class extends Error {
    constructor(readonly permissionState: string) {
      super('Location permission is not granted');
      this.name = 'LocationPermissionNotGrantedError';
    }
  },
}));

const assertDeepEqual = (actual: unknown, expected: unknown): void => {
  expect(actual).toEqual(expected);
};

const PlatformMock = {};

const BiteTribeApiServiceMock = {
  publicProfile$: of({ displayName: 'test' } as PublicUser),
  loadSettings: vi.fn(),
  saveSettings: vi.fn(),
  saveUser: vi.fn(),
  updateUser: vi.fn(),
  deleteUser: vi.fn(),
  getExchangeRates: vi.fn(),
  reloadGPSPosition: vi.fn(),
  followUser: vi.fn(),
  followsAnyone: vi.fn(),
  requestFollow: vi.fn(),
  withdrawFollowRequest: vi.fn(),
  getTotalNumberOfBites: vi.fn(),
  getTotalNumberOfUsers: vi.fn(),
  unfollowUser: vi.fn(),
  fetchFollowMetadata: vi.fn(),
  updateLastSeen: vi.fn(),
  updateUserMetadata: vi.fn(),
  syncEmailVerificationStatus: vi.fn(),
  claimFirstBiteActivation: vi.fn(),
  blockUser: vi.fn(),
  unblockUser: vi.fn(),
  fetchBlockedUserIds: vi.fn(),
};

const NavControllerMock = {};
const AnalyticsServiceMock = {
  logEvent: vi.fn(),
};

describe(AppEffect.name, () => {
  let scheduler: TestScheduler;
  let actions$: Observable<Action> = of({ type: 'INIT' });
  let effects: AppEffect;
  let apiService: BiteTribeApiService;
  let storeService: BiteTribeStoreService;
  let store: Store;
  let dispatchSpy: SpyInstance;

  beforeEach(() => {
    scheduler = new TestScheduler(assertDeepEqual);
    TestBed.configureTestingModule({
      providers: [
        AppEffect,
        provideMockActions(() => actions$),
        { provide: BiteTribeApiService, useValue: BiteTribeApiServiceMock },
        { provide: Platform, useValue: PlatformMock },
        { provide: NavController, useValue: NavControllerMock },
        { provide: AnalyticsService, useValue: AnalyticsServiceMock },
        provideMockStore(),
      ],
    });

    effects = TestBed.inject(AppEffect);
    apiService = TestBed.inject(BiteTribeApiService);
    storeService = TestBed.inject(BiteTribeStoreService);
    store = TestBed.inject(MockStore);

    const emailVerificationMetadata: Awaited<
      ReturnType<BiteTribeApiService['syncEmailVerificationStatus']>
    > = {
      emailVerified: false,
      emailVerificationRequired: true,
    };
    BiteTribeApiServiceMock.syncEmailVerificationStatus.mockResolvedValue(
      emailVerificationMetadata,
    );
    vi.spyOn(storeService, 'user').mockReturnValue({
      uid: '1',
    } as unknown as ReturnType<typeof storeService.user>);
    dispatchSpy = vi
      .spyOn(store, 'dispatch')
      .mockImplementation(() => undefined);
  });

  describe('loadSettingsFromApi$', () => {
    beforeEach(() => {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.remove('light');
    });

    describe('given settings with dark theme exist', () => {
      beforeEach(() => {
        vi.spyOn(apiService, 'loadSettings').mockReturnValue(
          of({ theme: 'dark' }) as unknown as ReturnType<
            BiteTribeApiService['loadSettings']
          >,
        );
      });

      it('should load settings from API on fromAuth.AuthActions.loadedUser', () => {
        scheduler.run(({ cold, expectObservable }) => {
          actions$ = cold('a', { a: fromAuth.AuthActions.loadedUser });

          const expected = 'a';
          const output = {
            a: AppActions.loadedSettingsFromAPI({
              settings: { theme: 'dark' } as Settings,
            }),
          };

          expectObservable(effects.loadSettingsFromApi$).toBe(expected, output);
        });
      });

      it('should set dark theme on document element', () => {
        scheduler.run(({ cold, expectObservable }) => {
          actions$ = cold('a', { a: fromAuth.AuthActions.loadedUser });

          expectObservable(effects.loadSettingsFromApi$);
        });

        expect(document.documentElement.classList.contains('dark')).toBe(true);
        expect(document.documentElement.classList.contains('light')).toBe(
          false,
        );
      });
    });

    describe('given settings without theme', () => {
      beforeEach(() => {
        vi.spyOn(apiService, 'loadSettings').mockReturnValue(
          of({} as Settings) as unknown as ReturnType<
            BiteTribeApiService['loadSettings']
          >,
        );
      });

      it('should not set theme on document element', () => {
        scheduler.run(({ cold, expectObservable }) => {
          actions$ = cold('a', { a: fromAuth.AuthActions.loadedUser });

          expectObservable(effects.loadSettingsFromApi$);
        });

        expect(document.documentElement.classList.contains('dark')).toBe(false);
        expect(document.documentElement.classList.contains('light')).toBe(
          false,
        );
      });
    });
  });

  describe('loadPublicProfile$', () => {
    it('should do nothing if user is not provided', () => {
      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a', { a: fromAuth.AuthActions.loadedUser });

        const expected = '-';

        expectObservable(effects.loadPublicProfile$).toBe(expected);
      });
    });

    it('should load public profile on fromAuth.loadedUser', () => {
      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a', {
          a: fromAuth.AuthActions.loadedUser({
            user: {} as unknown as Parameters<
              typeof fromAuth.AuthActions.loadedUser
            >[0]['user'],
          }),
        });

        const expected = 'a';
        const output = {
          a: AppActions.setPublicProfile({
            profile: { displayName: 'test' } as unknown as Parameters<
              typeof AppActions.setPublicProfile
            >[0]['profile'],
          }),
        };

        expectObservable(effects.loadPublicProfile$).toBe(expected, output);
      });
    });

    /** GitHub issue #2148: the store follows the document for the session. */
    describe('live for the session', () => {
      const signedIn = fromAuth.AuthActions.loadedUser({
        user: { uid: 'leela' } as unknown as Parameters<
          typeof fromAuth.AuthActions.loadedUser
        >[0]['user'],
      });
      const signedOut = fromAuth.AuthActions.loadedUser({
        user: undefined as unknown as Parameters<
          typeof fromAuth.AuthActions.loadedUser
        >[0]['user'],
      });

      let actions: Subject<Action>;
      let profiles: Subject<Partial<PublicUser>>;
      const originalProfile$ = BiteTribeApiServiceMock.publicProfile$;

      beforeEach(() => {
        actions = new Subject<Action>();
        profiles = new Subject<Partial<PublicUser>>();
        actions$ = actions;
        BiteTribeApiServiceMock.publicProfile$ =
          profiles as unknown as Observable<PublicUser>;
      });

      afterEach(() => {
        BiteTribeApiServiceMock.publicProfile$ = originalProfile$;
      });

      it('puts every snapshot of the document into the store', () => {
        const dispatched: Action[] = [];
        const subscription = effects.loadPublicProfile$.subscribe((action) =>
          dispatched.push(action),
        );

        actions.next(signedIn);
        profiles.next({ biteCount: 4 });
        profiles.next({
          biteCount: 5,
          postingStreak: { weeks: 6, lastPostingWeek: '2026-11-16' },
        });
        subscription.unsubscribe();

        expect(dispatched).toEqual([
          AppActions.setPublicProfile({
            profile: { biteCount: 4 } as PublicUser,
          }),
          AppActions.setPublicProfile({
            profile: {
              biteCount: 5,
              postingStreak: { weeks: 6, lastPostingWeek: '2026-11-16' },
            } as PublicUser,
          }),
        ]);
      });

      // The consumer app's celebrations read the same sessions from another
      // library (GitHub issue #2427); any second reader stands in for them.
      it('shares one listener with every other reader of the session', () => {
        let listeners = 0;
        BiteTribeApiServiceMock.publicProfile$ = defer(() => {
          listeners += 1;
          return profiles;
        }) as unknown as Observable<PublicUser>;
        const store = effects.loadPublicProfile$.subscribe();
        const celebrations = TestBed.inject(OwnProfileSessionsService)
          .sessions$.pipe(switchMap((profiles) => profiles))
          .subscribe();

        actions.next(signedIn);
        profiles.next({ biteCount: 4 });
        store.unsubscribe();
        celebrations.unsubscribe();

        expect(listeners).toBe(1);
      });

      it('stops listening once signed out', () => {
        const dispatched: Action[] = [];
        const subscription = effects.loadPublicProfile$.subscribe((action) =>
          dispatched.push(action),
        );

        actions.next(signedIn);
        actions.next(signedOut);
        profiles.next({ biteCount: 4 });
        subscription.unsubscribe();

        expect(dispatched).toEqual([]);
        expect(profiles.observed).toBe(false);
      });
    });
  });

  describe('fetchGpsPosition$', () => {
    it('should have dispatch false set', () => {
      expect(
        getEffectsMetadata(effects).fetchGpsPosition$?.dispatch,
      ).toBeFalsy();
    });

    it('should dispatch loadedGpsPosition on successful location fetch', () => {
      scheduler.run(({ cold, expectObservable }) => {
        const position = { coords: { latitude: 1, longitude: 2 } };

        getCurrentPositionMock.mockReturnValue(cold('a|', { a: position }));

        actions$ = cold('a', { a: AppActions.fetchGPSPosition() });

        expectObservable(effects.fetchGpsPosition$);
      });

      expect(dispatchSpy).toHaveBeenCalledWith(
        AppActions.loadedGPSPosition({
          position: { coords: { latitude: 1, longitude: 2 } },
        }),
      );
    });

    it('should not dispatch loadedGpsPosition when movement is below threshold', () => {
      scheduler.run(({ cold, expectObservable }) => {
        const previousPosition = { latitude: 10, longitude: 20 };
        const smallMovementPosition = {
          coords: { latitude: 10.00001, longitude: 20.00001 },
        };

        (store as MockStore).overrideSelector(gpsPosition, previousPosition);
        getCurrentPositionMock.mockReturnValue(
          cold('a|', { a: smallMovementPosition }),
        );

        actions$ = cold('a', { a: AppActions.fetchGPSPosition() });

        expectObservable(effects.fetchGpsPosition$);
      });

      expect(dispatchSpy).not.toHaveBeenCalledWith(
        AppActions.loadedGPSPosition({
          position: { coords: { latitude: 10.00001, longitude: 20.00001 } },
        }),
      );
    });

    it('should dispatch loadedGpsPosition when movement is meaningful', () => {
      scheduler.run(({ cold, expectObservable }) => {
        const previousPosition = { latitude: 10, longitude: 20 };
        const meaningfulMovementPosition = {
          coords: { latitude: 10.002, longitude: 20.002 },
        };

        (store as MockStore).overrideSelector(gpsPosition, previousPosition);
        getCurrentPositionMock.mockReturnValue(
          cold('a|', { a: meaningfulMovementPosition }),
        );

        actions$ = cold('a', { a: AppActions.fetchGPSPosition() });

        expectObservable(effects.fetchGpsPosition$);
      });

      expect(dispatchSpy).toHaveBeenCalledWith(
        AppActions.loadedGPSPosition({
          position: { coords: { latitude: 10.002, longitude: 20.002 } },
        }),
      );
    });

    it('refreshes the marker without a reload when movement is below threshold', () => {
      const smallMovementPosition = {
        coords: { latitude: 10.00001, longitude: 20.00001 },
      };

      scheduler.run(({ cold, expectObservable }) => {
        const previousPosition = { latitude: 10, longitude: 20 };

        (store as MockStore).overrideSelector(gpsPosition, previousPosition);
        getCurrentPositionMock.mockReturnValue(
          cold('a|', { a: smallMovementPosition }),
        );

        actions$ = cold('a', { a: AppActions.fetchGPSPosition() });

        expectObservable(effects.fetchGpsPosition$);
      });

      // The fresh position is applied so the map marker follows the user, but
      // no bite refetch is triggered (that only rides on loadedGPSPosition).
      expect(dispatchSpy).toHaveBeenCalledWith(
        AppActions.updatedGPSPositionWithoutReload({
          position: smallMovementPosition,
        }),
      );
      expect(dispatchSpy).not.toHaveBeenCalledWith(
        AppActions.loadedGPSPosition({ position: smallMovementPosition }),
      );
    });

    it('should emit errorLoadingGpsPosition and show alert on error', () => {
      const errorSpy = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      const error = new Error('GPS Error');
      scheduler.run(({ cold, expectObservable }) => {
        getCurrentPositionMock.mockReturnValue(cold('#', {}, error));

        actions$ = cold('a', { a: AppActions.fetchGPSPosition() });

        const expected = 'a';
        const output = { a: AppActions.fetchGPSPosition() };

        expectObservable(effects.fetchGpsPosition$).toBe(expected, output);
      });

      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(dispatchSpy).toHaveBeenCalledWith(
        AppActions.errorLoadingGPSPosition({
          error,
          permissionState: undefined,
        }),
      );

      errorSpy.mockRestore();
    });

    // The read refuses to prompt, so it is the only place that already knows
    // whether the OS still has a prompt left or only settings can help.
    it('should forward the permission state that blocked the read', () => {
      const errorSpy = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      const error = new LocationPermissionNotGrantedError('denied');

      scheduler.run(({ cold, expectObservable }) => {
        getCurrentPositionMock.mockReturnValue(cold('#', {}, error));

        actions$ = cold('a', { a: AppActions.fetchGPSPosition() });

        expectObservable(effects.fetchGpsPosition$).toBe('a', {
          a: AppActions.fetchGPSPosition(),
        });
      });

      expect(dispatchSpy).toHaveBeenCalledWith(
        AppActions.errorLoadingGPSPosition({
          error,
          permissionState: 'denied',
        }),
      );

      errorSpy.mockRestore();
    });
  });

  describe('loadExchangeRatesFromApi$', () => {
    beforeEach(() => {
      vi.spyOn(apiService, 'getExchangeRates').mockReturnValue(
        of({ USD: 1, EUR: 0.85 }) as unknown as ReturnType<
          BiteTribeApiService['getExchangeRates']
        >,
      );
    });

    it('should load exchange rates from API on fromAuth.loadedUser', () => {
      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a', {
          a: fromAuth.AuthActions.loadedUser({
            user: {} as unknown as Parameters<
              typeof fromAuth.AuthActions.loadedUser
            >[0]['user'],
          }),
        });

        const expected = 'a';
        const output = {
          a: AppActions.loadedExchangeRatesFromAPI({
            exchangeRates: { USD: 1, EUR: 0.85 },
          }),
        };

        expectObservable(effects.loadExchangeRatesFromApi$).toBe(
          expected,
          output,
        );
      });
    });
  });

  describe('updateUserMetadata effects', () => {
    let updateUserMetadataSpy: SpyInstance;

    beforeEach(() => {
      updateUserMetadataSpy = vi
        .spyOn(apiService, 'updateUserMetadata')
        .mockImplementation(() => undefined);
      updateUserMetadataSpy.mockClear();
    });

    it('should call updateUserMetadata on loadedUser', () => {
      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a', {
          a: fromAuth.AuthActions.loadedUser({
            user: {} as unknown as Parameters<
              typeof fromAuth.AuthActions.loadedUser
            >[0]['user'],
          }),
        });

        expectObservable(effects.updateUserMetadataAfterLogin$);
      });

      expect(updateUserMetadataSpy).toHaveBeenCalledTimes(1);
    });

    it('should not call updateUserMetadata when loadedUser has no user', () => {
      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a', {
          a: fromAuth.AuthActions.loadedUser({ user: null }),
        });

        expectObservable(effects.updateUserMetadataAfterLogin$);
      });

      expect(updateUserMetadataSpy).not.toHaveBeenCalled();
    });

    it('should call updateUserMetadata on AppActions.updateUserMetadata', () => {
      updateUserMetadataSpy.mockClear();
      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a', {
          a: AppActions.updateUserMetadata(),
        });

        expectObservable(effects.updateUserMetadata$);
      });

      expect(updateUserMetadataSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('syncEmailVerificationStatus effects', () => {
    const pendingUser = {
      emailVerificationRequired: true,
      emailVerified: false,
    } as PublicUser;

    const flushPromises = (): Promise<void> =>
      new Promise((resolve) => {
        setTimeout(resolve, 0);
      });

    const emitLoadedUser = (): void => {
      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a', {
          a: fromAuth.AuthActions.loadedUser({
            user: {} as unknown as Parameters<
              typeof fromAuth.AuthActions.loadedUser
            >[0]['user'],
          }),
        });

        expectObservable(effects.updateUserMetadataAfterLogin$);
      });
    };

    beforeEach(() => {
      vi.spyOn(apiService, 'updateUserMetadata').mockImplementation(
        () => undefined,
      );
      BiteTribeApiServiceMock.syncEmailVerificationStatus.mockClear();
      AnalyticsServiceMock.logEvent.mockClear();
      dispatchSpy.mockClear();
    });

    it('should sync on loadedUser when the verification is still pending', async () => {
      store.overrideSelector(publicUser, pendingUser);
      store.refreshState();

      emitLoadedUser();
      await flushPromises();

      expect(
        BiteTribeApiServiceMock.syncEmailVerificationStatus,
      ).toHaveBeenCalledTimes(1);
      expect(AnalyticsServiceMock.logEvent).toHaveBeenCalledWith(
        AnalyticsEvent.EmailVerificationSynced,
        { verified: false, entry_point: 'app_start' },
      );
      expect(dispatchSpy).toHaveBeenCalledWith(
        AppActions.syncedEmailVerificationStatus({
          metadata: { emailVerified: false, emailVerificationRequired: true },
        }),
      );
    });

    it('should not sync on loadedUser when the user is already verified', async () => {
      store.overrideSelector(publicUser, {
        emailVerificationRequired: true,
        emailVerified: true,
      } as PublicUser);
      store.refreshState();

      emitLoadedUser();
      await flushPromises();

      expect(
        BiteTribeApiServiceMock.syncEmailVerificationStatus,
      ).not.toHaveBeenCalled();
      expect(AnalyticsServiceMock.logEvent).not.toHaveBeenCalled();
    });

    it('should not sync for a user who is never asked to verify', async () => {
      // Google and Apple sign-ins are classified as verified without ever
      // being sent a verification mail.
      store.overrideSelector(publicUser, {
        emailVerificationRequired: false,
        emailVerified: true,
      } as PublicUser);
      store.refreshState();

      emitLoadedUser();
      await flushPromises();

      expect(
        BiteTribeApiServiceMock.syncEmailVerificationStatus,
      ).not.toHaveBeenCalled();
    });

    it('should wait for the profile document before deciding on a cold start', async () => {
      store.overrideSelector(publicUser, undefined);
      store.refreshState();

      emitLoadedUser();
      await flushPromises();

      expect(
        BiteTribeApiServiceMock.syncEmailVerificationStatus,
      ).not.toHaveBeenCalled();

      store.overrideSelector(publicUser, pendingUser);
      store.refreshState();
      await flushPromises();

      expect(
        BiteTribeApiServiceMock.syncEmailVerificationStatus,
      ).toHaveBeenCalledTimes(1);
    });

    it('should sync on AppActions.syncEmailVerificationStatus when pending', async () => {
      store.overrideSelector(publicUser, pendingUser);
      store.refreshState();

      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a', {
          a: AppActions.syncEmailVerificationStatus(),
        });

        expectObservable(effects.syncEmailVerificationStatus$);
      });
      await flushPromises();

      expect(
        BiteTribeApiServiceMock.syncEmailVerificationStatus,
      ).toHaveBeenCalledTimes(1);
      expect(AnalyticsServiceMock.logEvent).toHaveBeenCalledWith(
        AnalyticsEvent.EmailVerificationSynced,
        { verified: false, entry_point: 'app_resume' },
      );
    });

    it('should not sync on AppActions.syncEmailVerificationStatus when verified', async () => {
      store.overrideSelector(publicUser, {
        emailVerificationRequired: true,
        emailVerified: true,
      } as PublicUser);
      store.refreshState();

      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a', {
          a: AppActions.syncEmailVerificationStatus(),
        });

        expectObservable(effects.syncEmailVerificationStatus$);
      });
      await flushPromises();

      expect(
        BiteTribeApiServiceMock.syncEmailVerificationStatus,
      ).not.toHaveBeenCalled();
    });
  });
});
