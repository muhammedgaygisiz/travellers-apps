/**
 * Every piece of copy the backend can put in front of a user.
 *
 * The keys are the backend equivalent of a Transloco key: the sender names the
 * message, never the English sentence, so the same trigger can go out in the
 * recipient's language (issue \#1200).
 *
 * Push notifications were the first surface, transactional email the second:
 * both are rendered outside the running app, so neither can reach Transloco and
 * both read from this one catalog rather than a second list that drifts
 * (issue \#1264).
 */
export type NotificationMessageKey =
  | 'common.someone'
  | 'emailVerification.subject'
  | 'emailVerification.body'
  | 'emailVerification.linkLabel'
  // The visit summary mail (GitHub issue #1111). Named for what it is: a
  // summary of what was ordered, never a receipt, because BiteTribe never took
  // the money (`ADR-0004`).
  | 'visitSummary.subject'
  | 'visitSummary.heading'
  | 'visitSummary.intro'
  | 'visitSummary.total'
  | 'visitSummary.settled'
  | 'visitSummary.unsettled'
  | 'visitSummary.footnote'
  // The one reminder, the morning after (GitHub issue #1112). It asks about a
  // dish rather than announcing a feature, because the guest ate it last night
  // and that is the only reason the push is welcome.
  | 'visitReminder.title'
  | 'visitReminder.body'
  | 'newBite.title'
  | 'newBite.body'
  | 'newBite.bodyWithName'
  | 'newFollower.title'
  | 'newFollower.body'
  // A follow request to a private profile and its acceptance (GitHub issue
  // #2166). Each names the other party by display name only.
  | 'followRequest.title'
  | 'followRequest.body'
  | 'followRequestAccepted.title'
  | 'followRequestAccepted.body'
  // A guest started following the restaurant (GitHub issue #2318). Sent to
  // its owners, and never names the guest: owners see how many follow, never
  // who (#2132).
  | 'restaurantFollower.title'
  | 'restaurantFollower.body'
  // A diner disputed one of the restaurant's dietary labels for the first
  // time, or diners' disputes removed one (GitHub issue #2198). Sent to its
  // owners, and never names the diner.
  | 'dietaryLabelDisputed.title'
  | 'dietaryLabelDisputed.body'
  | 'dietaryLabelRemoved.title'
  | 'dietaryLabelRemoved.body'
  | 'biteDietaryLabelDisputed.title'
  | 'biteDietaryLabelDisputed.body'
  | 'biteTagged.title'
  | 'biteTagged.body'
  | 'newLike.title'
  | 'newLike.body'
  | 'newReview.title'
  | 'newReview.body'
  | 'newReviewReply.title'
  | 'newReviewReply.body'
  // A Bite whose text failed the content check after it was written (issue
  // #1610): an edit is put back, a new Bite is removed.
  | 'biteContentRefused.title'
  | 'biteContentRefused.bodyReverted'
  | 'biteContentRefused.bodyDeleted'
  | 'weeklyBites.title'
  | 'weeklyBites.bodyOne'
  | 'weeklyBites.bodyMany'
  // The year-end recap is open (GitHub issue #2540). It is about the member's
  // own year and promotes nothing, which App Store guideline 4.5.4 requires.
  | 'yearRecap.title'
  | 'yearRecap.body'
  | 'leaderboard.title'
  | 'leaderboard.enteredTop'
  | 'leaderboard.droppedOut'
  | 'leaderboard.climbed'
  | 'leaderboard.dropped'
  | 'leaderboard.mostLikedEnteredTop'
  | 'leaderboard.mostLikedDroppedOut'
  | 'leaderboard.mostLikedClimbed'
  | 'leaderboard.mostLikedDropped'
  | 'weeklyAward.title'
  | 'weeklyAward.bodyMostBites'
  | 'weeklyAward.bodyMostLiked'
  | 'countryBadge.title'
  | 'countryBadge.body'
  | 'countryBadge.followerTitle'
  | 'countryBadge.followerBody'
  | 'newTableOrder.title'
  | 'newTableOrder.body'
  | 'newTableOrder.bodyWithoutTable'
  | 'newVersion.title'
  | 'newVersion.bodyIos'
  | 'newVersion.bodyAndroid'
  // The one follow-up mail the day after sign-up (GitHub issue #1707): three
  // Bites and three people picked by hand, the same for every new account.
  | 'newUserFollowUp.emailSubject'
  | 'newUserFollowUp.emailIntro'
  | 'newUserFollowUp.bitesHeading'
  | 'newUserFollowUp.peopleHeading'
  | 'newUserFollowUp.openBite'
  | 'newUserFollowUp.openProfile'
  | 'newUserFollowUp.footer'
  | 'newUserFollowUp.unsubscribeLabel'
  // The day-7 mail to new users who did not come back (GitHub issue #1874).
  // Its open and unsubscribe labels are the day-1 mail's.
  | 'newUserWeekFollowUp.emailSubject'
  | 'newUserWeekFollowUp.emailIntro'
  | 'newUserWeekFollowUp.followingHeading'
  | 'newUserWeekFollowUp.moreHeading'
  | 'newUserWeekFollowUp.footer'
  // The day-30 mail to new users who are not active (GitHub issue #1894),
  // the day-7 mail's layout with its own copy.
  | 'newUserMonthFollowUp.emailSubject'
  | 'newUserMonthFollowUp.emailIntro'
  | 'newUserMonthFollowUp.followingHeading'
  | 'newUserMonthFollowUp.moreHeading'
  | 'newUserMonthFollowUp.footer'
  // The page the mail's unsubscribe link opens.
  | 'emailUnsubscribe.title'
  | 'emailUnsubscribe.confirm'
  | 'emailUnsubscribe.button'
  | 'emailUnsubscribe.done'
  | 'emailUnsubscribe.invalid';

/**
 * One locale's full catalog. `Record` is deliberate: a locale that forgets a
 * key fails the build instead of silently sending English to that language.
 */
export type NotificationMessages = Record<NotificationMessageKey, string>;
