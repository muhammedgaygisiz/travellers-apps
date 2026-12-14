import { TestScheduler } from 'rxjs/testing';
import {
  AppActions,
  BiteActions,
  BiteTribeStoreService,
  BucketlistActions,
} from 'bite-tribe/store';
import { Observable, of, throwError } from 'rxjs';
import { BiteTribeApiService } from 'bite-tribe/api';
import { TestBed } from '@angular/core/testing';
import { provideMockActions } from '@ngrx/effects/testing';
import { provideMockStore } from '@ngrx/store/testing';
import { BiteEffects, FEED_LOAD_TIMEOUT_MS } from '../effects';
import type { Bite } from 'model';
import { routerNavigatedAction } from '@ngrx/router-store';
import { signal, WritableSignal } from '@angular/core';
import { PATH } from 'utils';
import { fromAuth } from 'ta-firestore';
import { ToastService } from 'toast';
import type { Action } from '@ngrx/store';

const assertDeepEqual = (actual: unknown, expected: unknown): void => {
  expect(actual).toEqual(expected);
};

const mockToastPresent = vi.fn().mockResolvedValue(undefined);
const MockToastService = {
  present: mockToastPresent,
};

const Mock = {
  bitesByUser: (): ReturnType<BiteTribeApiService['bitesByUser']> =>
    of([]) as unknown as ReturnType<BiteTribeApiService['bitesByUser']>,
  bitesByPosition: (): ReturnType<BiteTribeApiService['bitesByPosition']> =>
    of([]) as unknown as ReturnType<BiteTribeApiService['bitesByPosition']>,
  biteById: (): ReturnType<BiteTribeApiService['biteById']> =>
    of(undefined) as unknown as ReturnType<BiteTribeApiService['biteById']>,
  bitesByBucketlist: (): ReturnType<BiteTribeApiService['bitesByBucketlist']> =>
    of([]) as unknown as ReturnType<BiteTribeApiService['bitesByBucketlist']>,
  saveEditedBite: vi.fn(),
  saveTagsToExistingBite: vi.fn(),
  deleteBite: vi.fn(),
  getUserByBiteId: vi.fn(),
  selectedBucketlist: (): WritableSignal<string> => signal(''),
  user: vi.fn(),
  latestBites$: (): ReturnType<BiteTribeApiService['latestBites$']> =>
    of([]) as unknown as ReturnType<BiteTribeApiService['latestBites$']>,
  getUserById: (): ReturnType<BiteTribeApiService['getUserById']> =>
    of() as unknown as ReturnType<BiteTribeApiService['getUserById']>,
};

const BITE_MOCK = {
  id: 'biteId',
  position: {
    latitude: 48.2082,
    longitude: 16.3738,
  },
} as Bite;

describe(BiteEffects.name, () => {
  let scheduler: TestScheduler;
  let actions$: Observable<Action> = of({ type: 'INIT' });
  let effects: BiteEffects;
  let apiService: BiteTribeApiService;
  let storeService: BiteTribeStoreService;

  beforeEach(() => {
    mockToastPresent.mockClear();
    scheduler = new TestScheduler(assertDeepEqual);
    TestBed.configureTestingModule({
      providers: [
        BiteEffects,
        provideMockActions(() => actions$),
        provideMockStore({
          initialState: {
            bites: {
              ids: [],
              entities: {},
            },
          },
        }),
        { provide: BiteTribeApiService, useValue: Mock },
        { provide: BiteTribeStoreService, useValue: Mock },
        { provide: ToastService, useValue: MockToastService },
      ],
    });

    effects = TestBed.inject(BiteEffects);
    apiService = TestBed.inject(BiteTribeApiService);
    storeService = TestBed.inject(BiteTribeStoreService);
  });

  describe('loadBitesByCurrentUser$', () => {
    describe('given a user', () => {
      beforeEach(() => {
        vi.spyOn(storeService, 'user').mockReturnValue(
          {} as unknown as ReturnType<typeof storeService.user>,
        );
      });

      it('should load bites from API on my-bites page entry', () => {
        scheduler.run(({ cold, expectObservable }) => {
          actions$ = cold('a', {
            a: routerNavigatedAction({
              payload: {
                event: { urlAfterRedirects: PATH.MY_BITES },
              } as unknown as Parameters<
                typeof routerNavigatedAction
              >[0]['payload'],
            }),
          });

          const expected = 'a';
          const output = {
            a: BiteActions.loadedByUserFromAPI({ bites: [] }),
          };

          expectObservable(effects.loadBitesByCurrentUser$).toBe(
            expected,
            output,
          );
        });
      });

      it('should load bites from API on my-profile page entry', () => {
        scheduler.run(({ cold, expectObservable }) => {
          actions$ = cold('a', {
            a: routerNavigatedAction({
              payload: {
                event: { urlAfterRedirects: PATH.MY_PROFILE },
              } as unknown as Parameters<
                typeof routerNavigatedAction
              >[0]['payload'],
            }),
          });

          const expected = 'a';
          const output = {
            a: BiteActions.loadedByUserFromAPI({ bites: [] }),
          };

          expectObservable(effects.loadBitesByCurrentUser$).toBe(
            expected,
            output,
          );
        });
      });
    });

    // GitHub issue #2073: a failed read ends My Bites' loading state instead
    // of leaving it under a skeleton, and the effect survives for the next one.
    describe('given the read fails', () => {
      beforeEach(() => {
        vi.spyOn(storeService, 'user').mockReturnValue({
          uid: 'me',
        } as unknown as ReturnType<typeof storeService.user>);
        vi.spyOn(apiService, 'bitesByUser').mockReturnValueOnce(
          throwError(() => new Error('offline')) as unknown as ReturnType<
            BiteTribeApiService['bitesByUser']
          >,
        );
      });

      it('should report the failure and load on the next entry', () => {
        scheduler.run(({ cold, expectObservable }) => {
          const entry = routerNavigatedAction({
            payload: {
              event: { urlAfterRedirects: PATH.MY_BITES },
            } as unknown as Parameters<
              typeof routerNavigatedAction
            >[0]['payload'],
          });
          actions$ = cold('a-b', { a: entry, b: entry });

          expectObservable(effects.loadBitesByCurrentUser$).toBe('a-b', {
            a: BiteActions.errorLoadingByUserFromAPI(),
            b: BiteActions.loadedByUserFromAPI({ bites: [] }),
          });
        });
      });
    });

    describe('with no user id', () => {
      beforeEach(() => {
        vi.spyOn(storeService, 'user').mockReturnValue(null);
      });

      it('should return empty bites array', () => {
        scheduler.run(({ cold, expectObservable }) => {
          actions$ = cold('a', {
            a: routerNavigatedAction({
              payload: {
                event: { urlAfterRedirects: PATH.MY_PROFILE },
              } as unknown as Parameters<
                typeof routerNavigatedAction
              >[0]['payload'],
            }),
          });

          const expected = 'a';
          const output = {
            a: BiteActions.loadedByUserFromAPI({ bites: [] }),
          };

          expectObservable(effects.loadBitesByCurrentUser$).toBe(
            expected,
            output,
          );
        });
      });
    });
  });

  describe('loadBitesForBiteCreatorProfile', () => {
    describe('given a bite creator profile page entry', () => {
      const BITE_CREATOR_PROFILE_PAGE_ENTRY = routerNavigatedAction({
        payload: {
          event: { urlAfterRedirects: PATH.PROFILE },
        } as unknown as Parameters<typeof routerNavigatedAction>[0]['payload'],
      });

      describe('and no bite creator id', () => {
        it('should return noBitesForBiteCreatorProfile', () => {
          scheduler.run(({ cold, expectObservable }) => {
            actions$ = cold('a', {
              a: BITE_CREATOR_PROFILE_PAGE_ENTRY,
            });

            const expected = 'a';
            const output = {
              a: BiteActions.noBitesForBiteCreatorProfile(),
            };

            expectObservable(effects.loadBitesForBiteCreatorProfile$).toBe(
              expected,
              output,
            );
          });
        });
      });

      describe('and a bite creator id is defined', () => {
        beforeEach(() => {
          (
            effects as unknown as { biteCreatorId: () => string }
          ).biteCreatorId = (): string => 'biteCreatorId';
        });

        it('should load bites from API', () => {
          scheduler.run(({ cold, expectObservable }) => {
            actions$ = cold('a', {
              a: BITE_CREATOR_PROFILE_PAGE_ENTRY,
            });

            const expected = 'a';
            const output = {
              a: BiteActions.loadedByUserFromAPI({ bites: [] }),
            };

            expectObservable(effects.loadBitesForBiteCreatorProfile$).toBe(
              expected,
              output,
            );
          });
        });
      });
    });
  });

  describe('loadBitesByGpsPosition$', () => {
    it('should load bites from API on loadedGPSPosition', () => {
      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a', {
          a: AppActions.loadedGPSPosition({
            position: {} as unknown as Parameters<
              typeof AppActions.loadedGPSPosition
            >[0]['position'],
          }),
        });

        const expected = 'a';
        const output = {
          a: BiteActions.loadedByGPSPositionFromAPI({ bites: [] }),
        };

        expectObservable(effects.loadBitesByGpsPosition$).toBe(
          expected,
          output,
        );
      });
    });

    /**
     * The Home skeleton runs until this effect answers, so a request that never
     * comes back used to keep the feed hidden past a minute — only a force quit
     * cleared it (issue #1230).
     */
    it('should give up on a load that never answers', () => {
      scheduler.run(({ cold, expectObservable }) => {
        vi.spyOn(apiService, 'bitesByPosition').mockReturnValue(
          cold<Bite[]>('-') as unknown as ReturnType<
            typeof apiService.bitesByPosition
          >,
        );

        actions$ = cold('a', {
          a: AppActions.loadedGPSPosition({
            position: {} as unknown as Parameters<
              typeof AppActions.loadedGPSPosition
            >[0]['position'],
          }),
        });

        expectObservable(effects.loadBitesByGpsPosition$).toBe(
          `${FEED_LOAD_TIMEOUT_MS}ms a`,
          { a: BiteActions.errorLoadingByGPSPositionFromAPI() },
        );
      });
    });

    it('should report a failed load instead of leaving the feed loading', () => {
      scheduler.run(({ cold, expectObservable }) => {
        vi.spyOn(apiService, 'bitesByPosition').mockReturnValue(
          cold('#') as unknown as ReturnType<typeof apiService.bitesByPosition>,
        );

        actions$ = cold('a', {
          a: AppActions.loadedGPSPosition({
            position: {} as unknown as Parameters<
              typeof AppActions.loadedGPSPosition
            >[0]['position'],
          }),
        });

        expectObservable(effects.loadBitesByGpsPosition$).toBe('a', {
          a: BiteActions.errorLoadingByGPSPositionFromAPI(),
        });
      });
    });
  });

  describe('loadBitesByBucketlistId$', () => {
    describe('given a bucketlist', () => {
      it('should load bites from API on navigating to bucketlist url', () => {
        scheduler.run(({ cold, expectObservable }) => {
          actions$ = cold('a', {
            a: routerNavigatedAction({
              payload: {
                event: { urlAfterRedirects: '/my-bucketlists/123' },
              } as unknown as Parameters<
                typeof routerNavigatedAction
              >[0]['payload'],
            }),
          });

          const expected = 'a';
          const output = {
            a: BiteActions.loadedByBucketlistFromAPI({ bites: [] }),
          };

          expectObservable(effects.loadBitesByBucketlistId$).toBe(
            expected,
            output,
          );
        });
      });
    });

    /** See GitHub issue #2506. */
    it('loads them once the lists arrive after a refresh', () => {
      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a', {
          a: BucketlistActions.loadedFromAPI({ bucketlists: [] }),
        });

        expectObservable(effects.loadBitesByBucketlistId$).toBe('a', {
          a: BiteActions.loadedByBucketlistFromAPI({ bites: [] }),
        });
      });
    });

    describe('given no bucketlist', () => {
      beforeEach(() => {
        vi.spyOn(storeService, 'selectedBucketlist').mockReturnValue(
          undefined as unknown as ReturnType<
            typeof storeService.selectedBucketlist
          >,
        );
      });

      it('reads nothing when the lists arrive off a list page', () => {
        scheduler.run(({ cold, expectObservable }) => {
          actions$ = cold('a', {
            a: BucketlistActions.loadedFromAPI({ bucketlists: [] }),
          });

          expectObservable(effects.loadBitesByBucketlistId$).toBe('-');
        });
      });

      it('should return noBucketlistFound on navigating to bucketlist url', () => {
        scheduler.run(({ cold, expectObservable }) => {
          actions$ = cold('a', {
            a: routerNavigatedAction({
              payload: {
                event: { urlAfterRedirects: '/my-bucketlists/123' },
              } as unknown as Parameters<
                typeof routerNavigatedAction
              >[0]['payload'],
            }),
          });

          const expected = 'a';
          const output = {
            a: BucketlistActions.noBucketlistFound(),
          };

          expectObservable(effects.loadBitesByBucketlistId$).toBe(
            expected,
            output,
          );
        });
      });
    });
  });

  describe('saveEditedBiteToFirestore$', () => {
    describe('given a successful save call', () => {
      beforeEach(() => {
        vi.spyOn(apiService, 'saveEditedBite').mockReturnValue(
          of(BITE_MOCK) as unknown as ReturnType<
            BiteTribeApiService['saveEditedBite']
          >,
        );
      });

      it('should return savedBite on saveExistingBite', () => {
        scheduler.run(({ cold, expectObservable }) => {
          actions$ = cold('a', {
            a: BiteActions.saveExistingBite({
              bite: {} as Bite,
            }),
          });

          const expected = 'a';
          const output = {
            a: BiteActions.savedBite({ bite: BITE_MOCK }),
          };

          expectObservable(effects.saveEditedBiteToFirestore$).toBe(
            expected,
            output,
          );
        });
      });

      it('should show a success toast when bite is updated', () => {
        scheduler.run(({ cold, expectObservable }) => {
          actions$ = cold('a', {
            a: BiteActions.saveExistingBite({
              bite: {} as Bite,
            }),
          });

          expectObservable(effects.saveEditedBiteToFirestore$);
        });

        expect(mockToastPresent).toHaveBeenCalledWith({
          messageKey: 'bite-updated-successfully',
          outcome: 'success',
        });
      });
    });

    describe('given an erroneous save call', () => {
      it('should return errorSavingBite on saveExistingBite', () => {
        scheduler.run(({ cold, expectObservable }) => {
          vi.spyOn(apiService, 'saveEditedBite').mockReturnValue(
            cold(
              '#',
              {},
              new Error('Error saving bite'),
            ) as unknown as ReturnType<BiteTribeApiService['saveEditedBite']>,
          );

          actions$ = cold('a', {
            a: BiteActions.saveExistingBite({
              bite: {} as Bite,
            }),
          });

          const expected = 'a';
          const output = {
            a: BiteActions.errorSavingBite({ bite: {} as Bite }),
          };

          expectObservable(effects.saveEditedBiteToFirestore$).toBe(
            expected,
            output,
          );
        });
      });

      // `errorSavingBite` reaches no reducer and no other effect, so this toast
      // is the only thing standing between a failed edit and a save that looks
      // exactly like a successful one. See GitHub issue #1229.
      it('should show a failure toast when the bite cannot be updated', () => {
        scheduler.run(({ cold, expectObservable }) => {
          vi.spyOn(apiService, 'saveEditedBite').mockReturnValue(
            cold(
              '#',
              {},
              new Error('Error saving bite'),
            ) as unknown as ReturnType<BiteTribeApiService['saveEditedBite']>,
          );

          actions$ = cold('a', {
            a: BiteActions.saveExistingBite({
              bite: {} as Bite,
            }),
          });

          expectObservable(effects.saveEditedBiteToFirestore$);
        });

        expect(mockToastPresent).toHaveBeenCalledWith({
          messageKey: 'bite-update-failed',
          outcome: 'failure',
        });
      });
    });
  });

  describe('deleteBite$', () => {
    describe('given a successful delete call', () => {
      beforeEach(() => {
        vi.spyOn(apiService, 'deleteBite').mockReturnValue(
          of(BITE_MOCK) as unknown as ReturnType<
            BiteTribeApiService['deleteBite']
          >,
        );
      });

      it('should return deletedBite on deleteBite', () => {
        scheduler.run(({ cold, expectObservable }) => {
          actions$ = cold('a', {
            a: BiteActions.deleteBite({
              bite: {} as Bite,
            }),
          });

          const expected = 'a';
          const output = {
            a: BiteActions.deletedBite({ bite: BITE_MOCK }),
          };

          expectObservable(effects.deleteBite$).toBe(expected, output);
        });
      });

      it('should show a success toast when bite is deleted', () => {
        scheduler.run(({ cold, expectObservable }) => {
          actions$ = cold('a', {
            a: BiteActions.deleteBite({
              bite: {} as Bite,
            }),
          });

          expectObservable(effects.deleteBite$);
        });

        expect(mockToastPresent).toHaveBeenCalledWith({
          messageKey: 'bite-deleted-successfully',
          outcome: 'success',
        });
      });
    });

    describe('given an erroneous delete call', () => {
      it('should return errorDeletingBite on deleteBite', () => {
        scheduler.run(({ cold, expectObservable }) => {
          vi.spyOn(apiService, 'deleteBite').mockReturnValue(
            cold(
              '#',
              {},
              new Error('Error deleting bite'),
            ) as unknown as ReturnType<BiteTribeApiService['deleteBite']>,
          );

          actions$ = cold('a', {
            a: BiteActions.deleteBite({
              bite: {} as Bite,
            }),
          });

          const expected = 'a';
          const output = {
            a: BiteActions.errorDeletingBite({ bite: {} as Bite }),
          };

          expectObservable(effects.deleteBite$).toBe(expected, output);
        });
      });
    });
  });

  describe('listenToLatest20Bites$', () => {
    const bites = [{ id: 'bite-1' }] as Bite[];
    const loaded = BiteActions.loadedLatestFromAPI({ bites });

    // The API mock is one object shared by every test, so a spy on it would
    // otherwise carry its calls into the next one.
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('listens to the latest 20 Bites on sign-in', () => {
      const latestBitesSpy = vi
        .spyOn(apiService, 'latestBites$')
        .mockReturnValue(of(bites));

      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a', { a: fromAuth.AuthActions.loginSucceeded() });

        expectObservable(effects.listenToLatest20Bites$).toBe('200ms a', {
          a: loaded,
        });
      });

      expect(latestBitesSpy).toHaveBeenCalledWith(20);
    });

    /**
     * The listener used to start on the first sign-in only, so one Firestore
     * had ended stayed dead until the app was killed (issue #2076).
     */
    it('listens again on every sign-in and on a restart', () => {
      const latestBitesSpy = vi
        .spyOn(apiService, 'latestBites$')
        .mockReturnValue(of(bites));

      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a 999ms b 999ms c', {
          a: fromAuth.AuthActions.loginSucceeded(),
          b: fromAuth.AuthActions.loginSucceeded(),
          c: BiteActions.restartLatestListener(),
        });

        expectObservable(effects.listenToLatest20Bites$).toBe(
          '200ms a 999ms a 999ms a',
          { a: loaded },
        );
      });

      expect(latestBitesSpy).toHaveBeenCalledTimes(3);
    });

    it('stops listening on sign-out', () => {
      scheduler.run(({ cold, hot, expectObservable, expectSubscriptions }) => {
        const listener = hot('-', {});
        vi.spyOn(apiService, 'latestBites$').mockReturnValue(listener as never);

        actions$ = cold('a 999ms b', {
          a: fromAuth.AuthActions.loginSucceeded(),
          b: fromAuth.AuthActions.logoutSucceeded(),
        });

        expectObservable(effects.listenToLatest20Bites$).toBe('');
        expectSubscriptions(listener.subscriptions).toBe('200ms ^ 999ms !');
      });
    });
  });
});
