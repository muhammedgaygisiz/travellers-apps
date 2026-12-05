import { inject, Injectable } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { AppActions } from './actions';
import { filter, from, map, switchMap, take, tap } from 'rxjs';
import { Platform } from '@ionic/angular';
import { BiteTribeApiService } from 'bite-tribe/api';
import { AnalyticsEvent, AnalyticsService, fromAuth } from 'ta-firestore';
import { isEmailVerificationPromptVisible } from 'utils';
import { stopIfUserIsUndefined } from './utils/stop-if-user-is-undefined';
import { dispatchGpsPosition } from './utils/dispatch-gps-position';
import { initPushNotifications } from './utils/init-push-notifications';
import { PushNavigationService } from './push-navigation.service';
import { Store } from '@ngrx/store';
import { withUserFromAction } from './utils/with-user-from-action';
import { publicUser } from './selectors';
import { OwnProfileSessionsService } from './own-profile-sessions.service';

/**
 * The app-wide effects all three apps run: settings, exchange rates, the
 * signed-in user's own document, the GPS position, push registration, user
 * metadata and the email verification sync.
 *
 * The consumer app's own effects on the same slice - its celebrations,
 * following and blocking, notification clearing - are `ConsumerAppEffect` in
 * `bite-tribe/consumer-store`, which only the consumer shell registers
 * (GitHub issue #2427). See [[Architecture - State Management]].
 */
@Injectable()
export class AppEffect {
  private readonly actions$ = inject(Actions);
  private readonly platform = inject(Platform);
  private readonly api = inject(BiteTribeApiService);
  private readonly store = inject(Store);
  private readonly analytics = inject(AnalyticsService);
  private readonly pushNavigation = inject(PushNavigationService);
  private readonly ownProfileSessions$ = inject(OwnProfileSessionsService)
    .sessions$;

  loadSettingsFromApi$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(fromAuth.AuthActions.loadedUser),
      switchMap(() =>
        from(this.api.loadSettings()).pipe(
          tap((settings) => {
            const theme = settings?.theme;

            if (theme) {
              document.documentElement.classList.toggle(
                'dark',
                theme === 'dark',
              );
              document.documentElement.classList.toggle(
                'light',
                theme === 'light',
              );
            }
          }),
          map((settings) => AppActions.loadedSettingsFromAPI({ settings })),
        ),
      ),
    );
  });

  loadExchangeRatesFromApi$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(fromAuth.AuthActions.loadedUser),
      stopIfUserIsUndefined(),
      switchMap(() =>
        from(this.api.getExchangeRates()).pipe(
          map((exchangeRates) => {
            return AppActions.loadedExchangeRatesFromAPI({ exchangeRates });
          }),
        ),
      ),
    );
  });

  /**
   * Keeps the store's copy of the signed-in user's document current for the
   * session (issue #2148).
   *
   * It used to take one snapshot at login, so everything the backend wrote
   * afterwards - `biteCount`, the follower counts, the posting streak - only
   * reached the app at the next sign-in or cold start. The reducer's
   * optimistic updates on `createdBite`, `deletedBite`, `followedUser` and
   * `unfollowedUser` stay: they answer at once, and the snapshot that follows
   * seconds later carries the server's value. See
   * [[Architecture - State Management]].
   */
  loadPublicProfile$ = createEffect(() => {
    return this.ownProfileSessions$.pipe(
      switchMap((profiles) => profiles),
      map((profile) => AppActions.setPublicProfile({ profile })),
    );
  });

  initAfterLogin$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(fromAuth.AuthActions.loadedUser),
        stopIfUserIsUndefined(),
        dispatchGpsPosition(this.store),
        withUserFromAction(),
        initPushNotifications(this.platform, this.pushNavigation),
      ),
    { dispatch: false },
  );

  fetchGpsPosition$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(AppActions.fetchGPSPosition, AppActions.reloadGPSPosition),
        dispatchGpsPosition(this.store),
      ),
    { dispatch: false },
  );

  updateUserMetadataAfterLogin$ = createEffect(
    () => {
      return this.actions$.pipe(
        ofType(fromAuth.AuthActions.loadedUser),
        stopIfUserIsUndefined(),
        tap(() => {
          void this.api.updateUserMetadata();
          this.syncEmailVerificationStatusIfPending('app_start');
        }),
      );
    },
    { dispatch: false },
  );

  updateUserMetadata$ = createEffect(
    () => {
      return this.actions$.pipe(
        ofType(AppActions.updateUserMetadata),
        tap(() => {
          void this.api.updateUserMetadata();
        }),
      );
    },
    { dispatch: false },
  );

  syncEmailVerificationStatus$ = createEffect(
    () => {
      return this.actions$.pipe(
        ofType(AppActions.syncEmailVerificationStatus),
        tap(() => {
          this.syncEmailVerificationStatusIfPending('app_resume');
        }),
      );
    },
    { dispatch: false },
  );

  /**
   * Runs the sync only while a verification is actually outstanding.
   *
   * The callable costs an Auth lookup plus a Firestore read and write, and for
   * everyone else it re-confirms on every start and every resume a state that
   * cannot change while they stay signed in: verified users never become
   * unverified, and the Google/Apple sign-ins are classified as verified
   * without ever being asked (issue #1254). The once-a-day `updateUserMetadata`
   * refresh rebuilds the same metadata from the same helper, so a document this
   * skips still reconciles on its own.
   */
  private syncEmailVerificationStatusIfPending(
    source: 'app_start' | 'app_resume',
  ): void {
    this.store
      .select(publicUser)
      .pipe(
        // On a cold start the profile document arrives after `loadedUser`, so
        // the check waits for it instead of reading an empty slice and
        // concluding there is nothing to verify.
        filter((user) => !!user),
        take(1),
      )
      .subscribe((user) => {
        if (!isEmailVerificationPromptVisible(user)) {
          return;
        }

        void this.syncEmailVerificationStatus(source);
      });
  }

  private async syncEmailVerificationStatus(
    source: 'app_start' | 'app_resume',
  ): Promise<void> {
    try {
      const metadata = await this.api.syncEmailVerificationStatus();
      this.store.dispatch(
        AppActions.syncedEmailVerificationStatus({ metadata }),
      );
      this.analytics.logEvent(AnalyticsEvent.EmailVerificationSynced, {
        verified: !!metadata.emailVerified,
        entry_point: source,
      });
    } catch (error) {
      console.warn(
        `Error syncing email verification status (${source}):`,
        error,
      );
    }
  }
}
