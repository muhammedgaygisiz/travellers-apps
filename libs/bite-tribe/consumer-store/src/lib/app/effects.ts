import { inject, Injectable } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import {
  catchError,
  concatMap,
  EMPTY,
  exhaustMap,
  filter,
  from,
  map,
  of,
  pairwise,
  switchMap,
  tap,
  throttleTime,
} from 'rxjs';
import { Platform } from '@ionic/angular';
import { BiteTribeApiService } from 'bite-tribe/api';
import { AnalyticsEvent, AnalyticsService, fromAuth } from 'ta-firestore';
import { routerNavigatedAction } from '@ngrx/router-store';
import {
  AppActions,
  BiteTribeStoreService,
  OwnProfileSessionsService,
  stopIfUserIsUndefined,
  userId,
} from 'bite-tribe/store';
import { getLocalizedCountryName, PATH } from 'utils';
import {
  clearNotificationsForSurface,
  toNotificationSurface,
} from 'push-notifications';
import { Store } from '@ngrx/store';
import { isProfilePage } from './utils/is-profile-page';
import { toSignal } from '@angular/core/rxjs-interop';
import { ToastService } from 'toast';
import { CelebrationService } from 'celebration';
import { TranslocoService } from '@jsverse/transloco';
import { newCountryCode } from './utils/new-country-codes';
import { reachedBiteMilestone } from './utils/bite-milestone';
import { reachedPostingStreakMilestone } from './utils/posting-streak-milestone';
import { weeklyAwardToCelebrate } from './utils/weekly-award-to-celebrate';
import { claimTopTenWeek, enteredTopTen } from './utils/entered-top-ten';
import { overtookInTopTen } from './utils/overtook-in-top-ten';
import { hasFirstBiteToReport } from './utils/first-bite-to-report';
import type { PublicUser, WeeklyBadge } from 'model';

/**
 * The consumer app's effects on the `app` slice: its celebrations, the
 * first-Bite activation report, following and blocking, the follow metadata of
 * a profile, clearing notifications on navigation and the GPS reload on the
 * create-Bite page.
 *
 * Only the consumer shell registers it (GitHub issue #2427). When
 * `bite-tribe/store` registered these for every app, a Bite posted from the
 * phone celebrated in an open business or admin tab, and a weekly award
 * celebrated again on the first business or admin sign-in after the reset.
 * The effects all three apps share stay in `AppEffect`.
 */
@Injectable()
export class ConsumerAppEffect {
  private readonly actions$ = inject(Actions);
  private readonly platform = inject(Platform);
  private readonly api = inject(BiteTribeApiService);
  private readonly storeService = inject(BiteTribeStoreService);
  private readonly store = inject(Store);
  private readonly analytics = inject(AnalyticsService);
  private readonly toast = inject(ToastService);
  private readonly celebration = inject(CelebrationService);
  private readonly transloco = inject(TranslocoService);
  private readonly ownProfileSessions$ = inject(OwnProfileSessionsService)
    .sessions$;

  private readonly userId = toSignal(this.store.select(userId));

  /**
   * Logs `first_bite_created` for the signed-in member, once per account
   * (GitHub issue #2382).
   *
   * Listens on the own-profile stream the celebrations already hold, so it
   * costs no read: the create trigger records the first Bite on the user
   * document, the snapshot arrives, and the callable is asked whether this
   * app may log the event. It answers `claimed` once per account, on
   * whichever device asks first, and the snapshot that follows carries
   * `reportedAtTimestamp`, which ends the asking. A first Bite posted offline
   * is reported once it syncs - while the app runs, or at the next start,
   * because a cold start delivers the profile as it now is.
   *
   * `exhaustMap`, so the snapshots that arrive while a claim is in flight do
   * not start a second one. A failed claim (offline, App Check) is asked
   * again on the next snapshot. A new sign-in starts a new stream, so a
   * switched account is asked about on its own.
   */
  reportFirstBiteActivation$ = createEffect(
    () =>
      this.ownProfileSessions$.pipe(
        switchMap((profiles) =>
          profiles.pipe(
            filter((profile) => hasFirstBiteToReport(profile)),
            exhaustMap(() => from(this.claimFirstBiteActivation())),
          ),
        ),
      ),
    { dispatch: false },
  );

  private async claimFirstBiteActivation(): Promise<void> {
    try {
      const result = await this.api.claimFirstBiteActivation();

      if (result.status !== 'claimed') {
        return;
      }

      this.analytics.logEvent(
        AnalyticsEvent.FirstBiteCreated,
        result.hoursToFirstBite === undefined
          ? {}
          : { hours_to_first_bite: result.hoursToFirstBite },
      );
    } catch (error) {
      console.warn('Failed to claim the first-Bite activation:', error);
    }
  }

  /**
   * Celebrates what a Bite earns once the backend has counted it, while the
   * app runs: a first Bite in a new country (issue #1797), a Bite-count
   * milestone (issue #2014) and a posting streak milestone (issue #2149).
   *
   * The phone knows neither when the post succeeds: the backend derives the
   * country from the position a few seconds later and adds it to the user's
   * `countryCodes`, and `incrementBiteCountOnBiteCreate` raises `biteCount`.
   * So this listens to the user's own document for the session, through the
   * listener it shares with `AppEffect.loadPublicProfile$`
   * (`OwnProfileSessionsService`), and compares each snapshot with the one
   * before. Each sign-in starts a new baseline, so a start-up never celebrates what was earned while the app was closed; see `newCountryCode`
   * and `reachedBiteMilestone` for what is and is not celebrated. When one
   * Bite earns both, `CelebrationService` plays only the higher one.
   *
   * The `countryBadge.title` push for the same badge is not shown on top while
   * the app is in the foreground: neither app configures `presentationOptions`
   * for `PushNotifications`, so the plugin presents nothing in the foreground
   * and only reports the push to its listener.
   */
  celebrateProfileProgress$ = createEffect(
    () =>
      this.ownProfileSessions$.pipe(
        switchMap((profiles) => profiles.pipe(pairwise())),
        tap(([previous, current]) => {
          const countryCode = newCountryCode(
            previous.countryCodes,
            current.countryCodes,
          );
          const milestone = reachedBiteMilestone(
            previous.biteCount,
            current.biteCount,
          );

          if (countryCode) {
            void this.celebration.celebrate('first-country', {
              country: getLocalizedCountryName(
                countryCode,
                this.transloco.getActiveLang(),
              ),
            });
          }

          if (milestone) {
            void this.celebration.celebrate('bite-milestone', {
              count: milestone,
            });
          }

          // Weeks of posting in a row (issue #2149). The streak is written by
          // the same create trigger, seconds after the post, so it arrives in
          // the same window as the Bite count and ranks below it.
          const streakMilestone = reachedPostingStreakMilestone(
            previous.postingStreak,
            current.postingStreak,
          );

          if (streakMilestone) {
            void this.celebration.celebrate('posting-streak', {
              count: streakMilestone,
            });
          }
        }),
      ),
    { dispatch: false },
  );

  /**
   * Celebrates entering the weekly leaderboard's top ten, and passing somebody
   * inside it, while the app runs (issues #2015 and #2016).
   *
   * `rebuildWeeklyLeaderboard` rewrites `/meta/leaderboardWeekly` seconds
   * after `incrementBiteCountOnBiteCreate` counts a Bite, and every member may
   * read it, so this keeps it listened to for the session and compares each
   * snapshot with the one before. That costs one read per rewrite of the board
   * per open app, the same posture as the user's own document in
   * `celebrateProfileProgress$`. The first snapshot after sign-in only sets the
   * baseline; signing out removes the listener. See `enteredTopTen` for what
   * counts as entering - a place freed by somebody else does not - and
   * `claimTopTenWeek` for why it plays at most once per week.
   *
   * The same listener celebrates passing somebody inside the top ten (issue
   * #2016) - see `overtookInTopTen` - and opens no second one. A snapshot that
   * celebrates entering never also celebrates a pass, and only the user who
   * climbed celebrates: being passed shows nothing. Only the **This week**
   * board celebrates; All time celebrates nothing.
   * `CelebrationService` lets a higher moment of the same Bite win.
   */
  celebrateLeaderboardTopTen$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(fromAuth.AuthActions.loadedUser),
        switchMap(({ user }) => {
          const uid = user?.uid;

          if (!uid) {
            return EMPTY;
          }

          return this.api.weeklyLeaderboard$.pipe(
            pairwise(),
            concatMap(([previous, current]) => {
              const rank = enteredTopTen(previous, current, uid);

              if (rank !== undefined) {
                return from(claimTopTenWeek(uid, current.week)).pipe(
                  filter(Boolean),
                  map(() => ({
                    moment: 'leaderboard-top-ten' as const,
                    params: { rank } as Record<string, unknown>,
                  })),
                );
              }

              const overtake = overtookInTopTen(previous, current, uid);

              return overtake
                ? of({
                    moment: 'leaderboard-overtake' as const,
                    params: { ...overtake } as Record<string, unknown>,
                  })
                : EMPTY;
            }),
          );
        }),
        tap(({ moment, params }) => {
          void this.celebration.celebrate(moment, params);
        }),
      ),
    { dispatch: false },
  );

  /**
   * Celebrates a weekly top-3 finish the first time the app opens after the
   * Monday reset awarded it (issue #2031). The badge is on the login
   * snapshot of the user's own document, so no listener is added for it; the
   * push already told the user at the reset.
   */
  celebrateWeeklyAward$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(AppActions.setPublicProfile),
        concatMap(({ profile }) => from(weeklyAwardToCelebrate(profile))),
        filter((badge): badge is WeeklyBadge => !!badge),
        tap((badge) => {
          void this.celebration.celebrate(
            badge.board === 'thisWeek'
              ? 'weekly-award-bites'
              : 'weekly-award-liked',
            { place: badge.place },
          );
        }),
      ),
    { dispatch: false },
  );

  reloadGpsOnPageChangeToCreateBite$ = createEffect(
    () => {
      return this.actions$.pipe(
        ofType(routerNavigatedAction),
        filter((action) =>
          action.payload.event.urlAfterRedirects.includes(`/${PATH.NEW_BITE}`),
        ),
        tap(() => this.storeService.reloadGPSPosition()),
      );
    },
    { dispatch: false },
  );

  /**
   * Dismisses the notifications about a surface once the user is looking at it.
   *
   * The OS only clears the notification that was tapped, so a Bite opened from
   * the feed leaves the notification announcing it in the drawer for good. That
   * is what lets a backlog build up rather than drain (issue \#1366).
   *
   * It runs on navigation rather than in each page so the rule stays one rule:
   * a page cannot forget to clear, and a new notification type only has to name
   * the surface its route already has.
   */
  clearNotificationsOnPageChangeToSurface$ = createEffect(
    () => {
      return this.actions$.pipe(
        ofType(routerNavigatedAction),
        map((action) =>
          toNotificationSurface(
            action.payload.event.urlAfterRedirects,
            this.storeService.user()?.uid,
          ),
        ),
        filter((surface): surface is string => !!surface),
        tap(
          async (surface) =>
            await clearNotificationsForSurface(this.platform, surface),
        ),
      );
    },
    { dispatch: false },
  );

  /**
   * Follows from a profile. The first person a user follows is celebrated
   * (issue #1799), and the follow suggestions celebrate theirs the same way.
   * Whether it is the first is asked before the write, which would count as
   * one; an answer that cannot be told is not taken for none.
   *
   * A private profile is followed by request instead (issue #2164): the rules
   * refuse the client its follow edges, and only the owner's accept writes
   * them. A request is not a follow, so it raises no celebration.
   */
  followUser$ = createEffect(
    () => {
      return this.actions$.pipe(
        ofType(AppActions.followUser),
        throttleTime(500),
        tap(async ({ user }) => {
          if (user.public !== true) {
            await this.requestFollow(user);

            return;
          }

          const followedAnybody = await this.api.followsAnyone();
          const followed = await this.api.followUser(user);

          this.store.dispatch(AppActions.followedUser());

          if (followed && followedAnybody === false) {
            void this.celebration.celebrate('first-follow', {
              user: user.displayName,
            });
          }
        }),
      );
    },
    { dispatch: false },
  );

  /**
   * Withdraws a pending request from the Requested button (issue #2164). A
   * second tap while the first is in flight is dropped.
   */
  withdrawFollowRequest$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(AppActions.withdrawFollowRequest),
      exhaustMap(({ user }) =>
        from(this.api.withdrawFollowRequest(user.userId)).pipe(
          map(() => {
            void this.toast.present({
              messageKey: 'follow-request-withdrawn',
              outcome: 'success',
            });

            return AppActions.withdrewFollowRequest();
          }),
          catchError(() => {
            void this.toast.present({
              messageKey: 'follow-request-withdraw-failed',
              outcome: 'failure',
            });

            return EMPTY;
          }),
        ),
      ),
    );
  });

  unfollowUser$ = createEffect(
    () => {
      return this.actions$.pipe(
        ofType(AppActions.unfollowUser),
        throttleTime(500),
        tap(async ({ user }) => {
          await this.api.unfollowUser(user);

          this.store.dispatch(AppActions.unfollowedUser());
        }),
      );
    },
    { dispatch: false },
  );

  /**
   * The signed-in user's block list, read once per login (GitHub issue #1609).
   * The block and unblock effects keep it current afterwards, so it needs no
   * listener of its own.
   */
  loadBlockedUsers$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(fromAuth.AuthActions.loadedUser),
      stopIfUserIsUndefined(),
      switchMap(() => from(this.api.fetchBlockedUserIds())),
      map((userIds) => AppActions.loadedBlockedUsers({ userIds })),
    );
  });

  /**
   * The store only learns of a block once the backend has written it, unlike
   * the optimistic follow: a block that silently failed would leave the user
   * believing an account is gone from their app while it is not. A second tap
   * while the first is in flight is dropped.
   */
  blockUser$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(AppActions.blockUser),
      exhaustMap(({ user }) =>
        from(this.api.blockUser(user.userId)).pipe(
          map(() => {
            void this.toast.present({
              messageKey: 'user-blocked',
              params: { username: user.displayName },
              outcome: 'success',
            });

            return AppActions.blockedUser({ userId: user.userId });
          }),
          catchError(() => {
            void this.toast.present({
              messageKey: 'user-block-failed',
              outcome: 'failure',
            });

            return EMPTY;
          }),
        ),
      ),
    );
  });

  unblockUser$ = createEffect(() => {
    return this.actions$.pipe(
      ofType(AppActions.unblockUser),
      exhaustMap(({ user }) =>
        from(this.api.unblockUser(user.userId)).pipe(
          map(() => {
            void this.toast.present({
              messageKey: 'user-unblocked',
              params: { username: user.displayName },
              outcome: 'success',
            });

            return AppActions.unblockedUser({ userId: user.userId });
          }),
          catchError(() => {
            void this.toast.present({
              messageKey: 'user-unblock-failed',
              outcome: 'failure',
            });

            return EMPTY;
          }),
        ),
      ),
    );
  });

  fetchFollowMetadata$ = createEffect(
    () => {
      return this.actions$.pipe(
        ofType(routerNavigatedAction, AppActions.reloadProfileMetadata),
        isProfilePage(),
        tap(async () => {
          const userId: string =
            this.userId() ?? this.storeService.user()?.uid ?? '';

          const metaData = await this.api.fetchFollowMetadata(userId);

          this.store.dispatch(AppActions.loadedProfileMetadata(metaData));
        }),
      );
    },
    { dispatch: false },
  );

  /**
   * Sends the request and tells the user it went out. A refusal reloads the
   * button's state, because the backend may know better than the page: the
   * profile turned public, or the owner already accepted an earlier request.
   */
  private async requestFollow(user: PublicUser): Promise<void> {
    try {
      await this.api.requestFollow(user.userId);
    } catch {
      void this.toast.present({
        messageKey: 'follow-request-failed',
        outcome: 'failure',
      });
      this.store.dispatch(AppActions.reloadProfileMetadata());

      return;
    }

    this.store.dispatch(AppActions.requestedFollow());
    void this.toast.present({
      messageKey: 'follow-request-sent',
      outcome: 'success',
    });
  }
}
