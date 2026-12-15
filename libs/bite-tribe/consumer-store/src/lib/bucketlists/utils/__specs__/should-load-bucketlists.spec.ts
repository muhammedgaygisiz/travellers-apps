import { shouldLoadBucketlists } from '../should-load-bucketlists';
import { BucketlistActions, TripActions } from 'bite-tribe/store';
import { TestScheduler } from 'rxjs/testing';
import { createEffect, ofType } from '@ngrx/effects';
import { routerNavigatedAction } from '@ngrx/router-store';
import { of, tap, toArray } from 'rxjs';
import { firstValueFrom } from 'rxjs';
import type { Action } from '@ngrx/store';

const assertEqual = (a: unknown, b: unknown): void => {
  expect(a).toEqual(b);
};

describe('shouldLoadBucketlists', () => {
  let scheduler: TestScheduler;

  beforeEach(() => {
    scheduler = new TestScheduler(assertEqual);
  });

  describe('given a routerNavigatedAction', () => {
    describe('with MY_BUCKETLISTS in urlAfterRedirects', () => {
      const ROUTER_NAVIGATED_ACTION = routerNavigatedAction({
        payload: {
          event: {
            urlAfterRedirects: '/my-bucketlists',
          },
        } as unknown as Parameters<typeof routerNavigatedAction>[0]['payload'],
      });

      it('should return true', () => {
        scheduler.run(({ expectObservable, cold }) => {
          const action$ = cold('--a--', {
            a: ROUTER_NAVIGATED_ACTION,
          });

          const effect = createEffect(() => {
            return action$.pipe(
              ofType(routerNavigatedAction),
              shouldLoadBucketlists(),
            );
          });

          expectObservable(effect).toBe('--a--', {
            a: ROUTER_NAVIGATED_ACTION,
          });
        });
      });
    });

    describe('with BITE in urlAfterRedirects', () => {
      describe('and without RESTAURANT in urlAfterRedirects', () => {
        const ROUTER_NAVIGATED_ACTION = routerNavigatedAction({
          payload: {
            event: {
              urlAfterRedirects: '/bite/123',
            },
          } as unknown as Parameters<
            typeof routerNavigatedAction
          >[0]['payload'],
        });

        it('should return true', () => {
          scheduler.run(({ expectObservable, cold }) => {
            const action$ = cold('--a--', {
              a: ROUTER_NAVIGATED_ACTION,
            });

            const effect = createEffect(() => {
              return action$.pipe(
                ofType(routerNavigatedAction),
                shouldLoadBucketlists(),
              );
            });

            expectObservable(effect).toBe('--a--', {
              a: ROUTER_NAVIGATED_ACTION,
            });
          });
        });
      });

      describe('and with RESTAURANT in urlAfterRedirects', () => {
        const ROUTER_NAVIGATED_ACTION = routerNavigatedAction({
          payload: {
            event: {
              urlAfterRedirects: '/bite/123/restaurant/456',
            },
          } as unknown as Parameters<
            typeof routerNavigatedAction
          >[0]['payload'],
        });

        it('should return false', () => {
          scheduler.run(({ expectObservable, cold }) => {
            const action$ = cold('--a--', {
              a: ROUTER_NAVIGATED_ACTION,
            });

            const effect = createEffect(() => {
              return action$.pipe(
                ofType(routerNavigatedAction),
                shouldLoadBucketlists(),
                tap(() => {
                  throw new Error('Should not emit');
                }),
              );
            });

            expectObservable(effect).toBe('----');
          });
        });
      });
    });
  });

  describe('given a removedBiteFromBucketlist', () => {
    const ACTION = BucketlistActions.removedBiteFromBucketlist();

    it('should return true', () => {
      scheduler.run(({ expectObservable, cold }) => {
        const action$ = cold('--a--', {
          a: ACTION,
        });

        const effect = createEffect(() => {
          return action$.pipe(
            ofType(BucketlistActions.removedBiteFromBucketlist),
            shouldLoadBucketlists(),
          );
        });

        expectObservable(effect).toBe('--a--', {
          a: ACTION,
        });
      });
    });
  });

  describe('given a savedBiteToBucketlist', () => {
    const ACTION = BucketlistActions.savedBiteToBucketlist({
      bucketlist: {} as unknown as Parameters<
        typeof BucketlistActions.savedBiteToBucketlist
      >[0]['bucketlist'],
    });

    it('should return true', () => {
      scheduler.run(({ expectObservable, cold }) => {
        const action$ = cold('--a--', {
          a: ACTION,
        });

        const effect = createEffect(() => {
          return action$.pipe(
            ofType(BucketlistActions.savedBiteToBucketlist),
            shouldLoadBucketlists(),
          );
        });

        expectObservable(effect).toBe('--a--', {
          a: ACTION,
        });
      });
    });
  });

  describe('given a createdBucketlistAndSavedBiteToIt', () => {
    const ACTION = BucketlistActions.createdBucketlistAndSavedBiteToIt();

    it('should return true', () => {
      scheduler.run(({ expectObservable, cold }) => {
        const action$ = cold('--a--', {
          a: ACTION,
        });

        const effect = createEffect(() => {
          return action$.pipe(
            ofType(BucketlistActions.createdBucketlistAndSavedBiteToIt),
            shouldLoadBucketlists(),
          );
        });

        expectObservable(effect).toBe('--a--', {
          a: ACTION,
        });
      });
    });
  });

  describe('given a setBiteTriedOutStatusSucceeded', () => {
    const ACTION = BucketlistActions.setBiteTriedOutStatusSucceeded();

    it('should return true', () => {
      scheduler.run(({ expectObservable, cold }) => {
        const action$ = cold('--a--', {
          a: ACTION,
        });

        const effect = createEffect(() => {
          return action$.pipe(
            ofType(BucketlistActions.setBiteTriedOutStatusSucceeded),
            shouldLoadBucketlists(),
          );
        });

        expectObservable(effect).toBe('--a--', {
          a: ACTION,
        });
      });
    });
  });

  describe('given a savedBiteTrailAsBucketList', () => {
    const ACTION = BucketlistActions.savedBiteTrailAsBucketList();

    it('should return true', () => {
      scheduler.run(({ expectObservable, cold }) => {
        const action$ = cold('--a--', {
          a: ACTION,
        });

        const effect = createEffect(() => {
          return action$.pipe(
            ofType(BucketlistActions.savedBiteTrailAsBucketList),
            shouldLoadBucketlists(),
          );
        });

        expectObservable(effect).toBe('--a--', {
          a: ACTION,
        });
      });
    });
  });

  describe('given any other action', () => {
    const ACTION = { type: 'UNKNOWN_ACTION' };

    it('should return false', () => {
      scheduler.run(({ expectObservable, cold }) => {
        const action$ = cold('--a--', {
          a: ACTION,
        });

        const effect = createEffect(() => {
          return action$.pipe(
            ofType('UNKNOWN_ACTION'),
            shouldLoadBucketlists(),
            tap(() => {
              throw new Error('Should not emit');
            }),
          );
        });

        expectObservable(effect).toBe('----');
      });
    });
  });

  describe('trip plans and spots (issues #2500, #2501)', () => {
    const passes = async (action: Action): Promise<boolean> =>
      (
        await firstValueFrom(
          of(action).pipe(shouldLoadBucketlists(), toArray()),
        )
      ).length === 1;
    const navigatedTo = (url: string): Action =>
      routerNavigatedAction({
        payload: {
          event: { urlAfterRedirects: url },
        } as unknown as Parameters<typeof routerNavigatedAction>[0]['payload'],
      });

    it("loads the lists on a trip's page, which shows its plan", async () => {
      expect(await passes(navigatedTo('/my-trips/trip-1'))).toBe(true);
      expect(await passes(navigatedTo('/my-trips'))).toBe(false);
    });

    /** A refresh on a list's own address left it empty (issue #2506). */
    it('loads the lists on every page under the Bucket Lists', async () => {
      for (const url of [
        '/my-bucketlists/list-1',
        '/my-bucketlists/list-1/map-view',
        '/my-bucketlists/list-1/spot/g-1',
        '/my-bucketlists/list-1/edit',
      ]) {
        expect(await passes(navigatedTo(url))).toBe(true);
      }
      expect(await passes(navigatedTo('/my-trips-bucketlists'))).toBe(false);
    });

    it('loads them again after a spot write or a new plan link', async () => {
      expect(
        await passes(
          BucketlistActions.addedSpotToBucketlist({ bucketlistId: 'l' }),
        ),
      ).toBe(true);
      expect(
        await passes(
          BucketlistActions.removedSpotFromBucketlist({ bucketlistId: 'l' }),
        ),
      ).toBe(true);
      expect(
        await passes(
          TripActions.setTripPlanSucceeded({
            trip: { id: 't', userId: 'u', title: 'T', startDate: '2027-01-01' },
          }),
        ),
      ).toBe(true);
    });
  });
});
