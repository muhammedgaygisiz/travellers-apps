import { inject, Injectable } from '@angular/core';
import {
  AppActions,
  BiteActions,
  BiteTribeStoreService,
  BucketlistActions,
  isOwnBitesUrl,
  userId,
} from 'bite-tribe/store';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import {
  catchError,
  debounceTime,
  EMPTY,
  filter,
  from,
  map,
  of,
  switchMap,
  tap,
  timeout,
} from 'rxjs';
import { BiteTribeApiService } from 'bite-tribe/api';
import { routerNavigatedAction } from '@ngrx/router-store';
import { toSignal } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { PATH } from 'utils';
import { ToastService } from 'toast';
import { fromAuth } from 'ta-firestore';

/**
 * How long the position-driven feed load may run before it counts as failed.
 * It has to stay well inside the native callable's own ~70s ceiling, which is
 * longer than a user will watch a skeleton.
 */
export const FEED_LOAD_TIMEOUT_MS = 20_000;

@Injectable()
export class BiteEffects {
  private readonly actions$ = inject(Actions);
  private readonly api = inject(BiteTribeApiService);
  private readonly store = inject(Store);
  private readonly storeService = inject(BiteTribeStoreService);
  private readonly toast = inject(ToastService);

  biteCreatorId = toSignal(this.store.select(userId));

  /**
   * Keeps the newest Bites live for the signed-in session.
   *
   * The listener is registered again on every sign-in and on
   * `Restart latest listener`, which the app dispatches when it returns from
   * a long background, and removed on sign-out. It used to start on the first
   * sign-in only, so a listener Firestore had ended stayed dead until the app
   * was killed (issue #2076).
   */
  listenToLatest20Bites$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(
        fromAuth.AuthActions.loginSucceeded,
        fromAuth.AuthActions.logoutSucceeded,
        BiteActions.restartLatestListener,
      ),
      debounceTime(200),
      switchMap((action) =>
        action.type === fromAuth.AuthActions.logoutSucceeded.type
          ? EMPTY
          : this.api.latestBites$(20).pipe(debounceTime(200)),
      ),
      map((bites) => BiteActions.loadedLatestFromAPI({ bites })),
    );
  });

  loadBitesByCurrentUser$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(routerNavigatedAction),
      filter(({ payload }) => isOwnBitesUrl(payload.event.urlAfterRedirects)),
      switchMap(() => {
        const user = this.storeService.user();

        if (!user) {
          return of(BiteActions.loadedByUserFromAPI({ bites: [] }));
        }

        // Caught inside the switch, so one failed read ends its own loading
        // state and leaves the effect alive for the next entry (issue #2073).
        return from(this.api.bitesByUser(user.uid)).pipe(
          map((bites) => BiteActions.loadedByUserFromAPI({ bites })),
          catchError(() => of(BiteActions.errorLoadingByUserFromAPI())),
        );
      }),
    );
  });

  loadBitesForBiteCreatorProfile$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(routerNavigatedAction),
      filter(({ payload }) =>
        payload.event.urlAfterRedirects.includes(PATH.PROFILE),
      ),
      switchMap(() => {
        const biteCreatorId = this.biteCreatorId();

        if (!biteCreatorId) {
          return of(BiteActions.noBitesForBiteCreatorProfile());
        }

        return from(this.api.bitesByUser(biteCreatorId)).pipe(
          map((bites) => BiteActions.loadedByUserFromAPI({ bites })),
        );
      }),
    );
  });

  /**
   * Loads the feed for a new position, and always settles.
   *
   * The Home skeleton stays up until this answers, so a request that never
   * comes back is indistinguishable from one that is still working: on iOS a
   * call issued right after connectivity returned held the feed under the
   * skeleton past a minute, and only a force quit cleared it (issue #1230).
   * After {@link FEED_LOAD_TIMEOUT_MS} the attempt is reported as failed, which
   * ends the loading state and offers a retry instead.
   */
  loadBitesByGpsPosition$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(AppActions.loadedGPSPosition),
      switchMap((action) => {
        const position = action.position;

        return from(
          this.api.bitesByPosition(
            position as unknown as Parameters<
              BiteTribeApiService['bitesByPosition']
            >[0],
          ),
        ).pipe(
          timeout(FEED_LOAD_TIMEOUT_MS),
          map((bites) => BiteActions.loadedByGPSPositionFromAPI({ bites })),
          catchError(() => of(BiteActions.errorLoadingByGPSPositionFromAPI())),
        );
      }),
    );
  });

  /**
   * A list's Bites, read on entering one of its pages, and again once the
   * lists arrive: opened or refreshed from its own address, the list is not
   * known yet when the navigation lands (issue #2506).
   */
  loadBitesByBucketlistId$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(routerNavigatedAction, BucketlistActions.loadedFromAPI),
      filter((action) =>
        action.type === BucketlistActions.loadedFromAPI.type
          ? this.storeService.selectedBucketlist() !== undefined
          : action.payload.event.urlAfterRedirects.includes('/my-bucketlists/'),
      ),
      switchMap(() => {
        const bucketlist = this.storeService.selectedBucketlist();

        if (!bucketlist) {
          return of(BucketlistActions.noBucketlistFound());
        }

        return from(this.api.bitesByBucketlist(bucketlist)).pipe(
          map((bites) => BiteActions.loadedByBucketlistFromAPI({ bites })),
        );
      }),
    );
  });

  saveEditedBiteToFirestore$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(BiteActions.saveExistingBite),
      switchMap(({ bite }) => {
        return from(this.api.saveEditedBite(bite)).pipe(
          tap(() => {
            void this.toast.present({
              messageKey: 'bite-updated-successfully',
              outcome: 'success',
            });
          }),
          map((bite) => BiteActions.savedBite({ bite })),
          // `errorSavingBite` is dispatched and handled nowhere, so without this
          // toast a failed edit was indistinguishable from a successful one: the
          // form navigates back either way and said nothing. That is how a photo
          // that never uploaded looked like a photo that saved fine, for six
          // months. See GitHub issue #1229.
          catchError(() => {
            void this.toast.present({
              messageKey: 'bite-update-failed',
              outcome: 'failure',
            });

            return of(BiteActions.errorSavingBite({ bite }));
          }),
        );
      }),
    );
  });

  deleteBite$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(BiteActions.deleteBite),
      switchMap(({ bite }) =>
        from(this.api.deleteBite(bite)).pipe(
          tap(() => {
            void this.toast.present({
              messageKey: 'bite-deleted-successfully',
              outcome: 'success',
            });
          }),
          map((bite) => BiteActions.deletedBite({ bite })),
          catchError(() => of(BiteActions.errorDeletingBite({ bite }))),
        ),
      ),
    );
  });
}
