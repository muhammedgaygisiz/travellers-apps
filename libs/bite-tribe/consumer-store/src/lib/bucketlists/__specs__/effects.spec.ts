import { TestScheduler } from 'rxjs/testing';
import { BucketlistActions, bucketlists } from 'bite-tribe/store';
import { Observable, of, throwError } from 'rxjs';
import { BiteTribeApiService } from 'bite-tribe/api';
import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideMockActions } from '@ngrx/effects/testing';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { BucketListEffect } from '../effects';
import SpyInstance = MockInstance;
import { AuthService } from 'ta-firestore';
import { NavController } from '@ionic/angular';
import { ToastService } from 'toast';
import type { Action } from '@ngrx/store';
import type { Bucketlist } from 'model';
import { CelebrationService } from 'celebration';
import type { MockInstance } from 'vitest';

const assertDeepEqual = (actual: unknown, expected: unknown): void => {
  expect(actual).toEqual(expected);
};

const BiteTribeApiServiceMock = {
  loadBucketlistsByUserId: vi.fn(),
  saveBiteIdToBucketList: vi.fn(),
  createBucketListAndSaveBiteIdToBucketList: vi.fn(),
  removeBiteFromBucketlist: vi.fn(),
  createBucketList: vi.fn(),
  updateBucketlistTriedOutStatus: vi.fn(),
  createBucketListFromBiteTrail: vi.fn(),
  biteById: vi.fn(),
  addSpotToBucketlist: vi.fn(),
  removeSpotFromBucketlist: vi.fn(),
  bitesByUser: vi.fn(),
};

/** What the save guard reads back for a Bite id. */
const resolvingBite = (
  bite: Record<string, unknown> = { imageStatus: 'uploaded' },
): void => {
  BiteTribeApiServiceMock.biteById.mockImplementation((id: string) =>
    of({ id, likes: [], ...bite }),
  );
};

const MockedAuthService = {
  getUser: (): ReturnType<AuthService['getUser']> =>
    ({ uid: '123' }) as ReturnType<AuthService['getUser']>,
};

const mockToastPresent = vi.fn().mockResolvedValue(undefined);
const MockToastService = {
  present: mockToastPresent,
};

const mockCelebrate = vi.fn().mockResolvedValue(undefined);

const mockNavigateForward = vi.fn();
const MockNavController = {
  navigateForward: mockNavigateForward,
};

describe('BucketListEffect', () => {
  let scheduler: TestScheduler;
  let actions$: Observable<Action> = of({ type: 'INIT' });
  let effects: BucketListEffect;
  let apiService: BiteTribeApiService;
  let authService: AuthService;

  beforeEach(() => {
    mockToastPresent.mockClear();
    scheduler = new TestScheduler(assertDeepEqual);
    TestBed.configureTestingModule({
      providers: [
        BucketListEffect,
        provideMockActions(() => actions$),
        provideMockStore({ selectors: [{ selector: bucketlists, value: [] }] }),
        { provide: BiteTribeApiService, useValue: BiteTribeApiServiceMock },
        { provide: AuthService, useValue: MockedAuthService },
        { provide: ToastService, useValue: MockToastService },
        { provide: NavController, useValue: MockNavController },
        { provide: CelebrationService, useValue: { celebrate: mockCelebrate } },
        { provide: ErrorHandler, useValue: { handleError: vi.fn() } },
      ],
    });

    effects = TestBed.inject(BucketListEffect);
    apiService = TestBed.inject(BiteTribeApiService);
    authService = TestBed.inject(AuthService);

    vi.spyOn(authService, 'getUser').mockImplementation(
      () => ({ uid: '123' }) as unknown as ReturnType<AuthService['getUser']>,
    );
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('loadMyBucketlists$', () => {
    describe('given no user', () => {
      beforeEach(() => {
        vi.spyOn(authService, 'getUser').mockReturnValue(null);
      });

      it('should not load bucketlists', () => {
        scheduler.run(({ cold, expectObservable }) => {
          actions$ = cold('a', {
            a: BucketlistActions.removedBiteFromBucketlist(),
          });

          expectObservable(effects.loadMyBucketlists$).toBe('');
        });
      });
    });

    describe('given a user with uid', () => {
      it('should load bucketlists by user id', () => {
        const loadBucketlistsByUserIdSpy = vi
          .spyOn(apiService, 'loadBucketlistsByUserId')
          .mockReturnValue(
            of([]) as unknown as ReturnType<
              BiteTribeApiService['loadBucketlistsByUserId']
            >,
          );

        scheduler.run(({ cold, expectObservable }) => {
          actions$ = cold('a', {
            a: BucketlistActions.removedBiteFromBucketlist(),
          });

          expectObservable(effects.loadMyBucketlists$).toBe('a', {
            a: BucketlistActions.loadedFromAPI({ bucketlists: [] }),
          });
        });

        expect(loadBucketlistsByUserIdSpy).toHaveBeenCalledWith('123');
      });
    });

    describe('given a saved BiteTrail', () => {
      it('should reload bucketlists so the trail page sees the new one', () => {
        vi.spyOn(apiService, 'loadBucketlistsByUserId').mockReturnValue(
          of([]) as unknown as ReturnType<
            BiteTribeApiService['loadBucketlistsByUserId']
          >,
        );

        scheduler.run(({ cold, expectObservable }) => {
          actions$ = cold('a', {
            a: BucketlistActions.savedBiteTrailAsBucketList(),
          });

          expectObservable(effects.loadMyBucketlists$).toBe('a', {
            a: BucketlistActions.loadedFromAPI({ bucketlists: [] }),
          });
        });
      });
    });
  });

  describe('saveBiteIdToBucketListEffect$', () => {
    let saveBiteIdToBucketListSpy: SpyInstance;

    beforeEach(() => {
      resolvingBite();
      saveBiteIdToBucketListSpy = vi
        .spyOn(apiService, 'saveBiteIdToBucketList')
        .mockReturnValue(
          of({}) as unknown as ReturnType<
            BiteTribeApiService['saveBiteIdToBucketList']
          >,
        );
    });

    it('should run saveBiteIdToBucketList on saveBiteIdToBucketList', () => {
      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a', {
          a: BucketlistActions.saveBiteToBucketlist({
            bucketListId: 'bucketListId',
            biteId: 'biteId',
          }),
        });

        expectObservable(effects.saveBiteIdToBucketListEffect$).toBe('a', {
          a: BucketlistActions.savedBiteToBucketlist({
            bucketlist: {} as unknown as Parameters<
              typeof BucketlistActions.savedBiteToBucketlist
            >[0]['bucketlist'],
          }),
        });
      });

      expect(saveBiteIdToBucketListSpy).toHaveBeenCalledTimes(1);
    });

    /**
     * A Bite whose photo never arrived is not appended, and the user is told
     * why rather than left thinking it saved (GitHub issue #1717).
     */
    it.each([
      ['failed', { imageStatus: 'failed' }],
      ['pending', { imageStatus: 'pending' }],
      ['missing', {}],
    ])('should reject a %s Bite without writing', (_case, bite) => {
      resolvingBite(bite);

      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a', {
          a: BucketlistActions.saveBiteToBucketlist({
            bucketListId: 'bucketListId',
            biteId: 'biteId',
          }),
        });

        expectObservable(effects.saveBiteIdToBucketListEffect$).toBe('a', {
          a: BucketlistActions.saveBiteToBucketlistFailed(),
        });
      });

      expect(saveBiteIdToBucketListSpy).not.toHaveBeenCalled();
      expect(mockToastPresent).toHaveBeenCalledWith({
        messageKey: 'bucket-list-bite-not-listable',
        outcome: 'failure',
      });
    });
  });

  describe('createBucketlistAndSaveBiteIdToBucketListEffect$', () => {
    let createBucketListAndSaveBiteIdToBucketListSpy: SpyInstance;

    beforeEach(() => {
      resolvingBite();
      createBucketListAndSaveBiteIdToBucketListSpy = vi
        .spyOn(apiService, 'createBucketListAndSaveBiteIdToBucketList')
        .mockImplementation(
          () =>
            of({}) as unknown as ReturnType<
              BiteTribeApiService['createBucketListAndSaveBiteIdToBucketList']
            >,
        );
    });

    it('should run createBucketListAndSaveBiteIdToBucketList on createAndSaveBiteIdToBucketList', () => {
      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a', {
          a: BucketlistActions.createAndSaveBiteIdToBucketlist({
            bucketListName: 'bucketListName',
            biteId: 'biteId',
          }),
        });

        expectObservable(
          effects.createBucketlistAndSaveBiteIdToBucketListEffect$,
        ).toBe('a', {
          a: BucketlistActions.createdBucketlistAndSavedBiteToIt(),
        });
      });
      expect(
        createBucketListAndSaveBiteIdToBucketListSpy,
      ).toHaveBeenCalledTimes(1);
    });

    // The Bite's inline create-and-add flow used to report success no matter
    // what the write did, and an error killed the effect for the rest of the
    // session. See GitHub issue #1231.
    it('should report a failure instead of the success action when the write fails', () => {
      createBucketListAndSaveBiteIdToBucketListSpy.mockImplementationOnce(
        () =>
          throwError(() => new Error('Failed')) as unknown as ReturnType<
            BiteTribeApiService['createBucketListAndSaveBiteIdToBucketList']
          >,
      );

      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a', {
          a: BucketlistActions.createAndSaveBiteIdToBucketlist({
            bucketListName: 'bucketListName',
            biteId: 'biteId',
          }),
        });

        expectObservable(
          effects.createBucketlistAndSaveBiteIdToBucketListEffect$,
        ).toBe('a', {
          a: BucketlistActions.createBucketlistAndSaveBiteToItFailed(),
        });
      });

      expect(mockToastPresent).toHaveBeenCalledWith({
        messageKey: 'bucket-list-create-with-bite-failed',
        outcome: 'failure',
      });
    });

    it('should create no list for a Bite that is not listable', () => {
      resolvingBite({ imageStatus: 'failed' });

      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a', {
          a: BucketlistActions.createAndSaveBiteIdToBucketlist({
            bucketListName: 'bucketListName',
            biteId: 'biteId',
          }),
        });

        expectObservable(
          effects.createBucketlistAndSaveBiteIdToBucketListEffect$,
        ).toBe('a', {
          a: BucketlistActions.createBucketlistAndSaveBiteToItFailed(),
        });
      });

      expect(
        createBucketListAndSaveBiteIdToBucketListSpy,
      ).not.toHaveBeenCalled();
      expect(mockToastPresent).toHaveBeenCalledWith({
        messageKey: 'bucket-list-bite-not-listable',
        outcome: 'failure',
      });
    });

    it('should confirm only once the write has settled', () => {
      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a', {
          a: BucketlistActions.createAndSaveBiteIdToBucketlist({
            bucketListName: 'bucketListName',
            biteId: 'biteId',
          }),
        });

        expectObservable(
          effects.createBucketlistAndSaveBiteIdToBucketListEffect$,
        ).toBe('a', {
          a: BucketlistActions.createdBucketlistAndSavedBiteToIt(),
        });
      });

      expect(mockToastPresent).toHaveBeenCalledWith({
        messageKey: 'bucket-list-created-with-bite',
        outcome: 'success',
      });
    });
  });

  describe('removeBiteFromBucketlistEffect', () => {
    let removeBiteFromBucketlistSpy: SpyInstance;

    beforeEach(() => {
      removeBiteFromBucketlistSpy = vi
        .spyOn(apiService, 'removeBiteFromBucketlist')
        .mockImplementation(
          () =>
            of({}) as unknown as ReturnType<
              BiteTribeApiService['removeBiteFromBucketlist']
            >,
        );
    });

    it('should run removeBiteFromBucketlist on removeBiteFromBucketlist', () => {
      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a', {
          a: BucketlistActions.removeBiteFromBucketlist({
            bucketlistId: 'bucketlistId',
            biteId: 'biteId',
          }),
        });

        expectObservable(effects.removeBiteFromBucketlistEffect).toBe('a', {
          a: BucketlistActions.removedBiteFromBucketlist(),
        });
      });
      expect(removeBiteFromBucketlistSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('createBucketlistEffect$', () => {
    let createBucketListSpy: SpyInstance;

    beforeEach(() => {
      createBucketListSpy = vi
        .spyOn(apiService, 'createBucketList')
        .mockImplementation(() => undefined);
    });

    it('should run createBucketList on createBucketList', () => {
      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a', {
          a: BucketlistActions.createBucketlist({
            bucketlistName: 'bucketlistName',
          }),
        });

        expectObservable(effects.createBucketlistEffect$);
      });
      expect(createBucketListSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('saveBiteTrailAsBucketListEffect$', () => {
    let createBucketListFromBiteTrailSpy: SpyInstance;

    beforeEach(() => {
      createBucketListFromBiteTrailSpy = vi
        .spyOn(apiService, 'createBucketListFromBiteTrail')
        .mockImplementation(
          () =>
            of({}) as unknown as ReturnType<
              BiteTribeApiService['createBucketListFromBiteTrail']
            >,
        );
    });

    it('should call createBucketListFromBiteTrail and dispatch savedBiteTrailAsBucketList', () => {
      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a', {
          a: BucketlistActions.saveBiteTrailAsBucketList({
            biteTrailId: '',
            bucketListName: 'My Trail',
            biteIds: ['bite-1', 'bite-2'],
          }),
        });

        expectObservable(effects.saveBiteTrailAsBucketListEffect$).toBe('a', {
          a: BucketlistActions.savedBiteTrailAsBucketList(),
        });
      });
      expect(createBucketListFromBiteTrailSpy).toHaveBeenCalledWith({
        bucketListName: 'My Trail',
        biteIds: ['bite-1', 'bite-2'],
        biteTrailId: '',
        type: BucketlistActions.saveBiteTrailAsBucketList.type,
      });
    });
  });

  describe('reportFailedSpotWrites$ (issue #2500)', () => {
    it.each([
      [BucketlistActions.addSpotToBucketlistFailed(), 'spot-add-failed'],
      [
        BucketlistActions.removeSpotFromBucketlistFailed(),
        'spot-remove-failed',
      ],
    ])('tells the user a spot write failed', (action, messageKey) => {
      actions$ = of(action);
      effects.reportFailedSpotWrites$.subscribe();

      expect(MockToastService.present).toHaveBeenCalledWith({
        messageKey,
        outcome: 'failure',
      });
    });
  });

  describe('setBiteTriedOutStatusEffect$', () => {
    let updateBucketlistTriedOutStatusSpy: SpyInstance;

    beforeEach(() => {
      updateBucketlistTriedOutStatusSpy = vi
        .spyOn(apiService, 'updateBucketlistTriedOutStatus')
        .mockImplementation(
          () =>
            of({}) as unknown as ReturnType<
              BiteTribeApiService['updateBucketlistTriedOutStatus']
            >,
        );
    });

    it('should call updateBucketlistTriedOutStatus and dispatch success action', () => {
      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a', {
          a: BucketlistActions.setBiteTriedOutStatus({
            bucketlistId: 'bucketlistId',
            biteId: 'biteId',
            checked: true,
          }),
        });

        expectObservable(effects.setBiteTriedOutStatusEffect$).toBe('a', {
          a: BucketlistActions.setBiteTriedOutStatusSucceeded(),
        });
      });

      expect(updateBucketlistTriedOutStatusSpy).toHaveBeenCalledWith({
        bucketlistId: 'bucketlistId',
        biteId: 'biteId',
        checked: true,
      });
    });

    describe('celebrating a completed bucket list', () => {
      /** The list as the reducer leaves it after the tick. */
      const afterTick = (
        biteIds: string[],
        triedOutBiteIds: string[],
      ): Bucketlist => ({
        id: 'bucketlistId',
        userId: '123',
        name: 'Lisbon pastries',
        biteIds,
        triedOutBites: triedOutBiteIds.map((biteId) => ({
          biteId,
          date: '',
          timestamp: 0,
        })),
      });

      const tick = (checked: boolean): void => {
        scheduler.run(({ cold, expectObservable }) => {
          actions$ = cold('a', {
            a: BucketlistActions.setBiteTriedOutStatus({
              bucketlistId: 'bucketlistId',
              biteId: 'biteId',
              checked,
            }),
          });

          expectObservable(effects.setBiteTriedOutStatusEffect$).toBe('a', {
            a: expect.anything(),
          });
        });
      };

      beforeEach(() => {
        mockCelebrate.mockResolvedValue(undefined);
      });

      it('celebrates the tick that tries out the last Bite, naming the list', () => {
        TestBed.inject(MockStore).overrideSelector(bucketlists, [
          afterTick(['other', 'biteId'], ['other', 'biteId']),
        ]);

        tick(true);

        expect(mockCelebrate).toHaveBeenCalledTimes(1);
        expect(mockCelebrate).toHaveBeenCalledWith('bite-trail-completed', {
          trail: 'Lisbon pastries',
        });
      });

      describe('with spots (issue #2500)', () => {
        const maeManee = { latitude: 18.8073, longitude: 98.9835 };
        const withSpot = (): Bucketlist => ({
          ...afterTick(['biteId'], ['biteId']),
          spots: [
            {
              placeId: 'mae-manee',
              name: 'Khao Soi Mae Manee',
              address: '',
              position: maeManee,
              addedAt: 0,
            },
          ],
        });

        beforeEach(() => {
          TestBed.inject(MockStore).overrideSelector(bucketlists, [withSpot()]);
        });

        it('celebrates the last tick once the spots are tried', () => {
          BiteTribeApiServiceMock.bitesByUser.mockReturnValue(
            of([{ place: 'Khao Soi Mae Manee', position: maeManee }]),
          );

          tick(true);

          expect(BiteTribeApiServiceMock.bitesByUser).toHaveBeenCalledWith(
            '123',
          );
          expect(mockCelebrate).toHaveBeenCalledTimes(1);
        });

        it('celebrates nothing while a spot is left to try', () => {
          BiteTribeApiServiceMock.bitesByUser.mockReturnValue(of([]));

          tick(true);

          expect(mockCelebrate).not.toHaveBeenCalled();
        });
      });

      it('celebrates nothing for a tick that leaves Bites untried', () => {
        TestBed.inject(MockStore).overrideSelector(bucketlists, [
          afterTick(['other', 'biteId', 'third'], ['biteId']),
        ]);

        tick(true);

        expect(mockCelebrate).not.toHaveBeenCalled();
      });

      it('celebrates nothing for an un-tick', () => {
        TestBed.inject(MockStore).overrideSelector(bucketlists, [
          afterTick(['other', 'biteId'], ['other']),
        ]);

        tick(false);

        expect(mockCelebrate).not.toHaveBeenCalled();
      });

      it('celebrates nothing when the update fails', () => {
        TestBed.inject(MockStore).overrideSelector(bucketlists, [
          afterTick(['biteId'], ['biteId']),
        ]);
        updateBucketlistTriedOutStatusSpy.mockImplementationOnce(
          () =>
            throwError(() => new Error('Failed')) as unknown as ReturnType<
              BiteTribeApiService['updateBucketlistTriedOutStatus']
            >,
        );

        tick(true);

        expect(mockCelebrate).not.toHaveBeenCalled();
      });
    });

    it('should dispatch failed action when updateBucketlistTriedOutStatus fails', () => {
      updateBucketlistTriedOutStatusSpy.mockImplementationOnce(() => {
        return throwError(() => new Error('Failed')) as unknown as ReturnType<
          BiteTribeApiService['updateBucketlistTriedOutStatus']
        >;
      });

      scheduler.run(({ cold, expectObservable }) => {
        actions$ = cold('a', {
          a: BucketlistActions.setBiteTriedOutStatus({
            bucketlistId: 'bucketlistId',
            biteId: 'biteId',
            checked: true,
          }),
        });

        expectObservable(effects.setBiteTriedOutStatusEffect$).toBe('a', {
          a: BucketlistActions.setBiteTriedOutStatusFailed(),
        });
      });
    });
  });

  describe('spots (issue #2500)', () => {
    const spot = {
      placeId: 'place-1',
      name: 'Jay Fai',
      address: 'Maha Chai Rd, Bangkok',
      position: { latitude: 13.75, longitude: 100.5 },
      addedAt: '2026-12-14T10:00:00.000Z',
      addedAtTimestamp: 1797242400000,
    };

    it('adds a spot and reports it once stored', async () => {
      BiteTribeApiServiceMock.addSpotToBucketlist.mockResolvedValue(undefined);
      actions$ = of(
        BucketlistActions.addSpotToBucketlist({ bucketlistId: 'list-1', spot }),
      );

      const result = await new Promise((resolve) =>
        effects.addSpotToBucketlistEffect$.subscribe(resolve),
      );

      expect(result).toEqual(
        BucketlistActions.addedSpotToBucketlist({ bucketlistId: 'list-1' }),
      );
      expect(BiteTribeApiServiceMock.addSpotToBucketlist).toHaveBeenCalledWith(
        'list-1',
        spot,
      );
    });

    it('reports a failed add rather than claiming success', async () => {
      BiteTribeApiServiceMock.addSpotToBucketlist.mockRejectedValue(
        new Error('permission-denied'),
      );
      actions$ = of(
        BucketlistActions.addSpotToBucketlist({ bucketlistId: 'list-1', spot }),
      );

      const result = await new Promise((resolve) =>
        effects.addSpotToBucketlistEffect$.subscribe(resolve),
      );

      expect(result).toEqual(BucketlistActions.addSpotToBucketlistFailed());
    });

    it('removes a spot by its place id', async () => {
      BiteTribeApiServiceMock.removeSpotFromBucketlist.mockResolvedValue(
        undefined,
      );
      actions$ = of(
        BucketlistActions.removeSpotFromBucketlist({
          bucketlistId: 'list-1',
          placeId: 'place-1',
        }),
      );

      const result = await new Promise((resolve) =>
        effects.removeSpotFromBucketlistEffect$.subscribe(resolve),
      );

      expect(result).toEqual(
        BucketlistActions.removedSpotFromBucketlist({ bucketlistId: 'list-1' }),
      );
    });
  });
});
