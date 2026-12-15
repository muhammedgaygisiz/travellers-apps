import { NavController } from '@ionic/angular';
import { PATH } from 'utils';
import { ErrorHandler } from '@angular/core';
import { TripActions } from 'bite-tribe/store';
import { TestBed } from '@angular/core/testing';
import { provideMockActions } from '@ngrx/effects/testing';
import type { Action } from '@ngrx/store';
import { TripApiService } from 'bite-tribe/api';
import { AnalyticsEvent, AnalyticsService } from 'ta-firestore';
import { ToastService } from 'toast';
import type { Bite, Trip } from 'model';
import { firstValueFrom, Observable, of } from 'rxjs';
import { TripEffects } from '../effects';
import { Store } from '@ngrx/store';

const trip: Trip = {
  id: 'trip-1',
  userId: 'owner',
  title: 'Asia',
  startDate: '2026-12-01',
};
const draft = { title: 'Asia', startDate: '2026-12-01' };
const failure = new Error('permission-denied');

describe(TripEffects.name, () => {
  let actions$: Observable<Action>;
  let effects: TripEffects;
  const api = {
    loadMyTrips: vi.fn(),
    createTrip: vi.fn(),
    updateTrip: vi.fn(),
    deleteTrip: vi.fn(),
    loadTripBites: vi.fn(),
    setTripPlan: vi.fn(),
    createTripPlan: vi.fn(),
  };
  const errorHandler = { handleError: vi.fn() };
  const analytics = { logEvent: vi.fn() };
  const toast = { present: vi.fn().mockResolvedValue(undefined) };
  const navController = { navigateForward: vi.fn() };
  const store = { dispatch: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        TripEffects,
        provideMockActions(() => actions$),
        { provide: TripApiService, useValue: api },
        { provide: ErrorHandler, useValue: errorHandler },
        { provide: AnalyticsService, useValue: analytics },
        { provide: ToastService, useValue: toast },
        { provide: NavController, useValue: navController },
        { provide: Store, useValue: store },
      ],
    });
    effects = TestBed.inject(TripEffects);
  });

  it('loads the trips', async () => {
    api.loadMyTrips.mockResolvedValue([trip]);
    actions$ = of(TripActions.loadMyTrips());

    expect(await firstValueFrom(effects.loadMyTrips$)).toEqual(
      TripActions.loadedMyTrips({ trips: [trip] }),
    );
  });

  it('reports a failed load', async () => {
    api.loadMyTrips.mockRejectedValue(failure);
    actions$ = of(TripActions.loadMyTrips());

    expect(await firstValueFrom(effects.loadMyTrips$)).toEqual(
      TripActions.loadMyTripsFailed(),
    );
    expect(errorHandler.handleError).toHaveBeenCalledWith(failure);
  });

  it('creates a trip', async () => {
    api.createTrip.mockResolvedValue(trip);
    actions$ = of(TripActions.createTrip({ draft }));

    expect(await firstValueFrom(effects.createTrip$)).toEqual(
      TripActions.createdTrip({ trip }),
    );
    expect(api.createTrip).toHaveBeenCalledWith(draft, undefined);
    expect(navController.navigateForward).not.toHaveBeenCalled();
  });

  it('creates a trip on a Bucket List and opens it (issue #2506)', async () => {
    api.createTrip.mockResolvedValue(trip);
    actions$ = of(
      TripActions.createTrip({ draft, bucketlistId: 'list-1', open: true }),
    );

    expect(await firstValueFrom(effects.createTrip$)).toEqual(
      TripActions.createdTrip({ trip }),
    );
    expect(api.createTrip).toHaveBeenCalledWith(draft, 'list-1');
    expect(navController.navigateForward).toHaveBeenCalledWith([
      PATH.MY_TRIPS,
      trip.id,
    ]);
  });

  it('reports a failed create rather than claiming success', async () => {
    api.createTrip.mockRejectedValue(failure);
    actions$ = of(TripActions.createTrip({ draft }));

    expect(await firstValueFrom(effects.createTrip$)).toEqual(
      TripActions.createTripFailed(),
    );
  });

  it('updates a trip, then reads the trips back', async () => {
    api.updateTrip.mockResolvedValue(undefined);
    actions$ = of(TripActions.updateTrip({ trip, draft }));

    expect(await firstValueFrom(effects.updateTrip$)).toEqual(
      TripActions.updatedTrip({ tripId: 'trip-1' }),
    );

    actions$ = of(TripActions.updatedTrip({ tripId: 'trip-1' }));
    expect(await firstValueFrom(effects.reloadAfterUpdate$)).toEqual(
      TripActions.loadMyTrips(),
    );
  });

  it('reports a failed update', async () => {
    api.updateTrip.mockRejectedValue(failure);
    actions$ = of(TripActions.updateTrip({ trip, draft }));

    expect(await firstValueFrom(effects.updateTrip$)).toEqual(
      TripActions.updateTripFailed(),
    );
  });

  it('deletes a trip', async () => {
    api.deleteTrip.mockResolvedValue(undefined);
    actions$ = of(TripActions.deleteTrip({ tripId: 'trip-1' }));

    expect(await firstValueFrom(effects.deleteTrip$)).toEqual(
      TripActions.deletedTrip({ tripId: 'trip-1' }),
    );
  });

  it('reports a failed delete', async () => {
    api.deleteTrip.mockRejectedValue(failure);
    actions$ = of(TripActions.deleteTrip({ tripId: 'trip-1' }));

    expect(await firstValueFrom(effects.deleteTrip$)).toEqual(
      TripActions.deleteTripFailed(),
    );
  });

  it("loads a trip's Bites", async () => {
    const bites = [{ id: 'bite-1' } as Bite];
    api.loadTripBites.mockResolvedValue(bites);
    actions$ = of(TripActions.loadTripBites({ trip }));

    expect(await firstValueFrom(effects.loadTripBites$)).toEqual(
      TripActions.loadedTripBites({ tripId: 'trip-1', bites }),
    );
  });

  it('reports a failed Bite load for that trip', async () => {
    api.loadTripBites.mockRejectedValue(failure);
    actions$ = of(TripActions.loadTripBites({ trip }));

    expect(await firstValueFrom(effects.loadTripBites$)).toEqual(
      TripActions.loadTripBitesFailed({ tripId: 'trip-1' }),
    );
  });

  it.each([
    [TripActions.createdTrip({ trip }), AnalyticsEvent.TripCreated],
    [TripActions.updatedTrip({ tripId: 'trip-1' }), AnalyticsEvent.TripUpdated],
    [TripActions.deletedTrip({ tripId: 'trip-1' }), AnalyticsEvent.TripDeleted],
  ])('logs %p once it is stored', async (action, event) => {
    actions$ = of(action);

    await firstValueFrom(effects.logWrites$);

    expect(analytics.logEvent).toHaveBeenCalledWith(event);
  });

  it.each([
    [TripActions.createTripFailed(), 'trip-save-failed'],
    [TripActions.updateTripFailed(), 'trip-save-failed'],
    [TripActions.deleteTripFailed(), 'trip-delete-failed'],
  ])('tells the user about %p', async (action, messageKey) => {
    actions$ = of(action);

    await firstValueFrom(effects.reportFailedWrites$);

    expect(toast.present).toHaveBeenCalledWith({
      messageKey,
      outcome: 'failure',
    });
  });

  describe('the plan (issue #2500)', () => {
    it('links a Bucket List and hands on the stored trip', async () => {
      const linked = { ...trip, bucketlistId: 'list-1' };
      api.setTripPlan.mockResolvedValue(linked);
      actions$ = of(TripActions.setTripPlan({ trip, bucketlistId: 'list-1' }));

      expect(await firstValueFrom(effects.setTripPlan$)).toEqual(
        TripActions.setTripPlanSucceeded({ trip: linked }),
      );
      expect(api.setTripPlan).toHaveBeenCalledWith(trip, 'list-1');
    });

    it('offers to link the list again after an unlink', async () => {
      const linked = { ...trip, bucketlistId: 'list-1' };
      api.setTripPlan.mockResolvedValue(trip);
      actions$ = of(TripActions.setTripPlan({ trip: linked }));

      await firstValueFrom(effects.setTripPlan$);

      const [request] = toast.present.mock.calls[0];
      expect(request).toMatchObject({
        messageKey: 'trip-plan-unlinked',
        outcome: 'success',
        action: { labelKey: 'undo' },
      });
      request.action.handler();
      expect(store.dispatch).toHaveBeenCalledWith(
        TripActions.setTripPlan({ trip, bucketlistId: 'list-1' }),
      );
    });

    it('offers no undo for a link', async () => {
      api.setTripPlan.mockResolvedValue({ ...trip, bucketlistId: 'list-1' });
      actions$ = of(TripActions.setTripPlan({ trip, bucketlistId: 'list-1' }));

      await firstValueFrom(effects.setTripPlan$);

      expect(toast.present).not.toHaveBeenCalled();
    });

    it('creates a plan list and hands on the linked trip (issue #2501)', async () => {
      const linked = { ...trip, bucketlistId: 'list-new' };
      api.createTripPlan.mockResolvedValue(linked);
      actions$ = of(TripActions.createTripPlan({ trip }));

      expect(await firstValueFrom(effects.createTripPlan$)).toEqual(
        TripActions.setTripPlanSucceeded({ trip: linked }),
      );
    });

    it('reports a failed plan list', async () => {
      api.createTripPlan.mockRejectedValue(failure);
      actions$ = of(TripActions.createTripPlan({ trip }));

      expect(await firstValueFrom(effects.createTripPlan$)).toEqual(
        TripActions.setTripPlanFailed(),
      );
    });

    it('reports a failed link and tells the user', async () => {
      api.setTripPlan.mockRejectedValue(failure);
      actions$ = of(TripActions.setTripPlan({ trip }));

      expect(await firstValueFrom(effects.setTripPlan$)).toEqual(
        TripActions.setTripPlanFailed(),
      );
      expect(errorHandler.handleError).toHaveBeenCalledWith(failure);

      actions$ = of(TripActions.setTripPlanFailed());
      effects.reportFailedWrites$.subscribe();
      expect(toast.present).toHaveBeenCalledWith({
        messageKey: 'trip-save-failed',
        outcome: 'failure',
      });
    });
  });
});
