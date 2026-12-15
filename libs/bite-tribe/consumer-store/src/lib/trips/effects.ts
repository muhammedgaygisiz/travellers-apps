import { ErrorHandler, inject, Injectable } from '@angular/core';
import { TripActions } from 'bite-tribe/store';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { TripApiService } from 'bite-tribe/api';
import { AnalyticsEvent, AnalyticsService } from 'ta-firestore';
import { ToastService } from 'toast';
import { NavController } from '@ionic/angular';
import { PATH } from 'utils';
import { catchError, from, map, mergeMap, of, switchMap, tap } from 'rxjs';
import { Store } from '@ngrx/store';
import type { Trip } from 'model';

@Injectable()
export class TripEffects {
  private readonly actions$ = inject(Actions);
  private readonly api = inject(TripApiService);
  private readonly errorHandler = inject(ErrorHandler);
  private readonly analytics = inject(AnalyticsService);
  private readonly toast = inject(ToastService);
  private readonly navController = inject(NavController);
  private readonly store = inject(Store);

  loadMyTrips$ = createEffect(() =>
    this.actions$.pipe(
      ofType(TripActions.loadMyTrips),
      switchMap(() =>
        from(this.api.loadMyTrips()).pipe(
          map((trips) => TripActions.loadedMyTrips({ trips })),
          catchError((error) => {
            this.errorHandler.handleError(error);
            return of(TripActions.loadMyTripsFailed());
          }),
        ),
      ),
    ),
  );

  createTrip$ = createEffect(() =>
    this.actions$.pipe(
      ofType(TripActions.createTrip),
      mergeMap(({ draft, bucketlistId, open }) =>
        from(this.api.createTrip(draft, bucketlistId)).pipe(
          tap((trip) => {
            if (open) {
              void this.navController.navigateForward([PATH.MY_TRIPS, trip.id]);
            }
          }),
          map((trip) => TripActions.createdTrip({ trip })),
          catchError((error) => {
            this.errorHandler.handleError(error);
            return of(TripActions.createTripFailed());
          }),
        ),
      ),
    ),
  );

  updateTrip$ = createEffect(() =>
    this.actions$.pipe(
      ofType(TripActions.updateTrip),
      mergeMap(({ trip, draft }) =>
        from(this.api.updateTrip(trip, draft)).pipe(
          map(() => TripActions.updatedTrip({ tripId: trip.id })),
          catchError((error) => {
            this.errorHandler.handleError(error);
            return of(TripActions.updateTripFailed());
          }),
        ),
      ),
    ),
  );

  /** An edit is read back rather than patched in, so the list shows what Firestore stored. */
  reloadAfterUpdate$ = createEffect(() =>
    this.actions$.pipe(
      ofType(TripActions.updatedTrip),
      map(() => TripActions.loadMyTrips()),
    ),
  );

  deleteTrip$ = createEffect(() =>
    this.actions$.pipe(
      ofType(TripActions.deleteTrip),
      mergeMap(({ tripId }) =>
        from(this.api.deleteTrip(tripId)).pipe(
          map(() => TripActions.deletedTrip({ tripId })),
          catchError((error) => {
            this.errorHandler.handleError(error);
            return of(TripActions.deleteTripFailed());
          }),
        ),
      ),
    ),
  );

  /**
   * Unlinking acts on one tap, so it is confirmed with a toast that links the
   * list again. Neither write touches the list itself.
   */
  setTripPlan$ = createEffect(() =>
    this.actions$.pipe(
      ofType(TripActions.setTripPlan),
      mergeMap(({ trip, bucketlistId }) =>
        from(this.api.setTripPlan(trip, bucketlistId)).pipe(
          tap((saved) => {
            if (!bucketlistId && trip.bucketlistId) {
              this.offerRelink(saved, trip.bucketlistId);
            }
          }),
          map((saved) => TripActions.setTripPlanSucceeded({ trip: saved })),
          catchError((error) => {
            this.errorHandler.handleError(error);
            return of(TripActions.setTripPlanFailed());
          }),
        ),
      ),
    ),
  );

  /** A new plan list ends like a linked one: the stored trip, or a failure. */
  createTripPlan$ = createEffect(() =>
    this.actions$.pipe(
      ofType(TripActions.createTripPlan),
      mergeMap(({ trip }) =>
        from(this.api.createTripPlan(trip)).pipe(
          map((saved) => TripActions.setTripPlanSucceeded({ trip: saved })),
          catchError((error) => {
            this.errorHandler.handleError(error);
            return of(TripActions.setTripPlanFailed());
          }),
        ),
      ),
    ),
  );

  loadTripBites$ = createEffect(() =>
    this.actions$.pipe(
      ofType(TripActions.loadTripBites),
      switchMap(({ trip }) =>
        from(this.api.loadTripBites(trip)).pipe(
          map((bites) =>
            TripActions.loadedTripBites({ tripId: trip.id, bites }),
          ),
          catchError((error) => {
            this.errorHandler.handleError(error);
            return of(TripActions.loadTripBitesFailed({ tripId: trip.id }));
          }),
        ),
      ),
    ),
  );

  /** Counted once Firestore has the write, not when the user tapped save. */
  logWrites$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(
          TripActions.createdTrip,
          TripActions.updatedTrip,
          TripActions.deletedTrip,
        ),
        tap(({ type }) => {
          const event = {
            [TripActions.createdTrip.type]: AnalyticsEvent.TripCreated,
            [TripActions.updatedTrip.type]: AnalyticsEvent.TripUpdated,
            [TripActions.deletedTrip.type]: AnalyticsEvent.TripDeleted,
          }[type];
          this.analytics.logEvent(event);
        }),
      ),
    { dispatch: false },
  );

  /**
   * The form closes on save, so a write that fails afterwards is the only
   * thing left to tell the user about. A failed load says nothing: the page
   * keeps what it showed.
   */
  reportFailedWrites$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(
          TripActions.createTripFailed,
          TripActions.updateTripFailed,
          TripActions.deleteTripFailed,
          TripActions.setTripPlanFailed,
        ),
        tap(({ type }) => {
          void this.toast.present({
            messageKey:
              type === TripActions.deleteTripFailed.type
                ? 'trip-delete-failed'
                : 'trip-save-failed',
            outcome: 'failure',
          });
        }),
      ),
    { dispatch: false },
  );

  private offerRelink(trip: Trip, bucketlistId: string): void {
    void this.toast.present({
      messageKey: 'trip-plan-unlinked',
      outcome: 'success',
      action: {
        labelKey: 'undo',
        handler: (): void => {
          this.store.dispatch(TripActions.setTripPlan({ trip, bucketlistId }));
        },
      },
    });
  }
}
