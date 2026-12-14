import { ErrorHandler, inject, Injectable } from '@angular/core';
import { BucketlistActions, bucketlists, TripActions } from 'bite-tribe/store';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { BiteTribeApiService } from 'bite-tribe/api';
import {
  catchError,
  from,
  map,
  mergeMap,
  Observable,
  of,
  switchMap,
  tap,
  withLatestFrom,
} from 'rxjs';
import { routerNavigatedAction } from '@ngrx/router-store';
import { AuthService } from 'ta-firestore';
import { shouldLoadBucketlists } from './utils/should-load-bucketlists';
import { NavController } from '@ionic/angular';
import { PATH, triedSpotsOf } from 'utils';
import { ToastService } from 'toast';
import { isListableBite, type Bucketlist } from 'model';
import { Store } from '@ngrx/store';
import { CelebrationService } from 'celebration';
import { completesBucketlist } from './utils/completes-bucketlist';

/**
 * Thrown by the save guard for a Bite that may not go on a bucket list, so the
 * failure branch can tell it apart from a write that failed.
 */
class BiteNotListableError extends Error {
  constructor(biteId: string | undefined) {
    super(`Bite ${biteId} is not listable and cannot be bucket-listed.`);
    this.name = 'BiteNotListableError';
  }
}

@Injectable()
export class BucketListEffect {
  private readonly actions$ = inject(Actions);
  private readonly api = inject(BiteTribeApiService);
  private readonly authService = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly navController = inject(NavController);
  private readonly store = inject(Store);
  private readonly celebration = inject(CelebrationService);
  private readonly errorHandler = inject(ErrorHandler);

  loadMyBucketlists$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(
        routerNavigatedAction,
        BucketlistActions.removedBiteFromBucketlist,
        BucketlistActions.savedBiteToBucketlist,
        BucketlistActions.createdBucketlistAndSavedBiteToIt,
        BucketlistActions.createdBucketlist,
        BucketlistActions.deletedBucketlist,
        BucketlistActions.setBiteTriedOutStatusSucceeded,
        BucketlistActions.savedBiteTrailAsBucketList,
        BucketlistActions.addedSpotToBucketlist,
        BucketlistActions.removedSpotFromBucketlist,
        TripActions.setTripPlanSucceeded,
      ),
      shouldLoadBucketlists(),
      switchMap(() => {
        const user = this.authService.getUser();

        if (!user) {
          return [];
        }

        return from(this.api.loadBucketlistsByUserId(user.uid)).pipe(
          map((bucketlists) =>
            BucketlistActions.loadedFromAPI({ bucketlists }),
          ),
        );
      }),
    );
  });

  /**
   * Only a listable Bite goes on a bucket list (GitHub issue #1717).
   *
   * Enforced here rather than only by hiding the control on the details page:
   * every save passes through these two effects, whatever surface dispatched
   * it. The Bite is read fresh instead of trusted from the caller, because the
   * actions carry nothing but its id. A missing Bite reads as not listable too.
   */
  private requireListableBite(biteId: string | undefined): Observable<void> {
    if (!biteId) {
      throw new BiteNotListableError(biteId);
    }

    return from(this.api.biteById(biteId)).pipe(
      map((bite) => {
        if (!isListableBite(bite)) {
          throw new BiteNotListableError(biteId);
        }
      }),
    );
  }

  /**
   * Rejects rather than quietly doing nothing, so the user is not left
   * thinking the Bite was saved.
   */
  private presentNotListable(): void {
    void this.toast.present({
      messageKey: 'bucket-list-bite-not-listable',
      outcome: 'failure',
    });
  }

  saveBiteIdToBucketListEffect$ = createEffect(() =>
    this.actions$.pipe(
      ofType(BucketlistActions.saveBiteToBucketlist),
      switchMap((params) =>
        of(params.biteId).pipe(
          switchMap((biteId) => this.requireListableBite(biteId)),
          switchMap(() => from(this.api.saveBiteIdToBucketList(params))),
          map((bucketlist) =>
            BucketlistActions.savedBiteToBucketlist({ bucketlist }),
          ),
          catchError((error) => {
            if (error instanceof BiteNotListableError) {
              this.presentNotListable();
            } else {
              console.error('Error saving bite to bucket list:', error);
            }

            return of(BucketlistActions.saveBiteToBucketlistFailed());
          }),
        ),
      ),
    ),
  );

  /**
   * The list and its first Bite are written together, so there is nothing to
   * roll back on failure. Confirming or reporting only once that write settles
   * keeps the Bite's inline create-and-add flow from claiming a save that never
   * happened. See GitHub issue #1231.
   */
  createBucketlistAndSaveBiteIdToBucketListEffect$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(BucketlistActions.createAndSaveBiteIdToBucketlist),
      switchMap((params) =>
        of(params.biteId).pipe(
          switchMap((biteId) => this.requireListableBite(biteId)),
          switchMap(() =>
            from(this.api.createBucketListAndSaveBiteIdToBucketList(params)),
          ),
          map(() => {
            void this.toast.present({
              messageKey: 'bucket-list-created-with-bite',
              outcome: 'success',
            });
            return BucketlistActions.createdBucketlistAndSavedBiteToIt();
          }),
          catchError((error) => {
            // A Bite that cannot be listed rejects the whole create-and-add:
            // a new, empty list the user never asked for alone is not a
            // partial success.
            if (error instanceof BiteNotListableError) {
              this.presentNotListable();

              return of(
                BucketlistActions.createBucketlistAndSaveBiteToItFailed(),
              );
            }

            console.error('Error creating bucket list for bite:', error);
            void this.toast.present({
              messageKey: 'bucket-list-create-with-bite-failed',
              outcome: 'failure',
            });
            return of(
              BucketlistActions.createBucketlistAndSaveBiteToItFailed(),
            );
          }),
        ),
      ),
    );
  });

  removeBiteFromBucketlistEffect = createEffect(() => {
    return this.actions$.pipe(
      ofType(BucketlistActions.removeBiteFromBucketlist),
      switchMap((params) => {
        return from(this.api.removeBiteFromBucketlist(params)).pipe(
          map(() => {
            return BucketlistActions.removedBiteFromBucketlist();
          }),
        );
      }),
    );
  });

  /**
   * Spot writes report their outcome as actions (issue #2500); a failed one
   * is told with a toast, below. Merged, so a second spot added before the
   * first write settles is still written; the write itself keeps both.
   */
  addSpotToBucketlistEffect$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(BucketlistActions.addSpotToBucketlist),
      mergeMap(({ bucketlistId, spot }) =>
        from(this.api.addSpotToBucketlist(bucketlistId, spot)).pipe(
          map(() => BucketlistActions.addedSpotToBucketlist({ bucketlistId })),
          catchError((error) => {
            this.errorHandler.handleError(error);
            return of(BucketlistActions.addSpotToBucketlistFailed());
          }),
        ),
      ),
    );
  });

  removeSpotFromBucketlistEffect$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(BucketlistActions.removeSpotFromBucketlist),
      mergeMap(({ bucketlistId, placeId }) =>
        from(this.api.removeSpotFromBucketlist(bucketlistId, placeId)).pipe(
          map(() =>
            BucketlistActions.removedSpotFromBucketlist({ bucketlistId }),
          ),
          catchError((error) => {
            this.errorHandler.handleError(error);
            return of(BucketlistActions.removeSpotFromBucketlistFailed());
          }),
        ),
      ),
    );
  });

  /** The sheet closes before the write, so a failure is the one thing told. */
  reportFailedSpotWrites$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(
          BucketlistActions.addSpotToBucketlistFailed,
          BucketlistActions.removeSpotFromBucketlistFailed,
        ),
        tap(({ type }) => {
          void this.toast.present({
            messageKey:
              type === BucketlistActions.addSpotToBucketlistFailed.type
                ? 'spot-add-failed'
                : 'spot-remove-failed',
            outcome: 'failure',
          });
        }),
      ),
    { dispatch: false },
  );

  createBucketlistEffect$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(BucketlistActions.createBucketlist),
      switchMap(({ bucketlistName }) => {
        return from(this.api.createBucketList(bucketlistName)).pipe(
          map(() => BucketlistActions.createdBucketlist()),
        );
      }),
    );
  });

  deleteBucketlistEffect$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(BucketlistActions.deleteBucketlist),
      switchMap(({ bucketlistId }) =>
        from(this.api.deleteBucketlist(bucketlistId)).pipe(
          map(() => BucketlistActions.deletedBucketlist()),
        ),
      ),
    );
  });

  updateBucketlistNameEffect$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(BucketlistActions.updateBucketlistName),
      switchMap(({ bucketlistId, name }) =>
        from(this.api.updateBucketlistName(bucketlistId, name)).pipe(
          map(() => {
            void this.toast.present({
              messageKey: 'bucket-list-name-updated',
              outcome: 'success',
            });
            return BucketlistActions.updatedBucketlistName();
          }),
        ),
      ),
    );
  });

  /**
   * Saves a tried-out tick. The tick that completes a bucket list is
   * celebrated once it is saved (issue #1800); the tick shows no other
   * feedback, so the celebration's toast is the only one.
   *
   * Merged rather than switched: posting a copied Bite ticks it off in every
   * list that holds it at once (issue #2018), and a switch would drop all but
   * the last list's celebration.
   *
   * A list with spots is complete only once they are tried too, which the
   * owner's Bites tell; they are read only for such a list (issue #2500).
   */
  setBiteTriedOutStatusEffect$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(BucketlistActions.setBiteTriedOutStatus),
      withLatestFrom(this.store.select(bucketlists)),
      mergeMap(([{ bucketlistId, biteId, checked }, lists]) => {
        const bucketlist = lists.find((list) => list.id === bucketlistId);

        return from(
          this.api.updateBucketlistTriedOutStatus({
            bucketlistId,
            biteId,
            checked,
          }),
        ).pipe(
          switchMap(() => this.triedSpotsOf(bucketlist, checked)),
          tap((triedSpots) => {
            const completes = completesBucketlist(
              bucketlist,
              biteId,
              checked,
              triedSpots,
            );

            if (completes && bucketlist) {
              void this.celebration.celebrate('bite-trail-completed', {
                trail: bucketlist.name,
              });
            }
          }),
          map(() => BucketlistActions.setBiteTriedOutStatusSucceeded()),
          catchError(() => of(BucketlistActions.setBiteTriedOutStatusFailed())),
        );
      }),
    );
  });

  saveBiteTrailAsBucketListEffect$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(BucketlistActions.saveBiteTrailAsBucketList),
      switchMap((params) =>
        from(this.api.createBucketListFromBiteTrail(params)).pipe(
          map(() => {
            void this.showBiteTrailSavedAsBucketListToast();
            return BucketlistActions.savedBiteTrailAsBucketList();
          }),
        ),
      ),
    );
  });

  /**
   * How many of the list's spots the owner tried, for its completion. Nothing
   * is read for an un-tick or a list without spots; a failed read counts none,
   * so it can cost a celebration but never the tick (issue #2500).
   */
  private triedSpotsOf(
    bucketlist: Bucketlist | undefined,
    checked: boolean,
  ): Observable<number> {
    const user = this.authService.getUser();

    if (!checked || !bucketlist?.spots?.length || !user) {
      return of(0);
    }

    return from(this.api.bitesByUser(user.uid)).pipe(
      map((bites) => triedSpotsOf(bucketlist.spots, bites)),
      catchError(() => of(0)),
    );
  }

  /**
   * The save is confirmed with the one thing the user is likely to want next,
   * so the toast's button replaces the plain dismiss.
   */
  private showBiteTrailSavedAsBucketListToast(): Promise<void> {
    return this.toast.present({
      messageKey: 'bitetrail-saved-as-bucket-list',
      outcome: 'success',
      action: {
        labelKey: 'go-to-bucket-lists',
        handler: (): void => {
          void this.navController.navigateForward([PATH.MY_BUCKETLISTS]);
        },
      },
    });
  }
}
