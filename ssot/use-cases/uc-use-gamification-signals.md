# UC - Use Gamification Signals

## Status

**Level:** L1
Supported today. The leaderboard - a weekly ranking that resets every Monday 00:00 UTC, last
week's frozen final standings, and the all-time ranking - with its persisted `/meta` documents,
the bite counts behind it, the daily ranking notification and the country badges all ship. What is still ahead
is BiteTrail gamification, which is [UC - Add BiteTrail Gamification](uc-add-bitetrail-gamification.md)'s rather than this
page's.

## Goal

Someone who contributes sees that it counted - a rank, a count on their profile, a badge for a
country they are the first to record. This page owns which signals exist and what each is
computed from; what a notification about one of them says, and to whom, belongs to
[UC - Receive App Notifications And Engagement Updates](uc-receive-app-notifications-and-engagement-updates.md).

## Actors

- **Bite Creator** - opens the leaderboard, earns the badges, and is ranked by the count of
  Bites it created.

## Flow

- User opens the leaderboard. It opens on **This week**: the public users ranked by the Bites
  they created since Monday 00:00 UTC, the same moment for everyone, so a new user can reach
  the top in their first week. A countdown names when the week ends. The week tab has a
  **This week / Last week** switch; **Last week** shows the previous week's final standings,
  frozen at the reset and dated. **All time** keeps the ranking by every Bite a user created.
  See GitHub issue [#2027].
- The **Most liked** tab ranks Bites, not users, by the likes they received this week - any
  Bite, however old - and has the same week switch, countdown and frozen last week. A row shows
  the photo, the dish, its creator and the like count, and opens the Bite. One creator may hold
  several places. A like counts for the week the backend saw it in (the like trigger), never
  the `createdAt` the client wrote; removing it takes it off that week only while the week is
  still running. A deleted Bite, one whose photo is not uploaded, and one whose creator is
  private or gone are left out. There is no all-time most-liked ranking. See GitHub issue
  [#2028].
- The Monday reset hands the final top 3 of **This week** and of **Most liked** a badge,
  `weeklyBadges` on the user document (backend-owned, so a client cannot award itself one).
  It is held for one week and moves to the next week's top 3; nothing is kept. A Most liked
  creator with several top-3 Bites gets one badge for the best place, a user on both lists gets
  both, and places 4 to 10 and All time get nothing. The profile shows each badge as an outline
  button under **Show on globe** - a trophy coloured gold, silver or bronze and "#1 Most Bites
  last week" - that opens the leaderboard on **Last week** of that list. Each winner gets one
  push at the reset naming the better place, and the app plays the celebration once per won
  week on each device, the first time it opens after the reset. See GitHub issue [#2031].
- The backend keeps a weekly posting streak, `postingStreak` on the user document
  (backend-owned): `weeks`, the consecutive calendar weeks, Monday to Sunday in
  `Europe/Zurich`, in which the user created a Bite that still exists, and `lastPostingWeek`,
  that run's newest Monday as `YYYY-MM-DD`. The run ends with the current week, or with the
  previous one while the current week has no Bite yet. A Bite's `createdAtTimestamp` decides
  its week, so a Bite about an old meal counts for the week it was posted in. Each new Bite
  updates it in `incrementBiteCountOnBiteCreate`; a Bite older than the stored week, and a
  user with no value yet, are recomputed from all of their Bites. `resyncBiteCounts` recomputes
  every user's on Monday at 03:00 Zurich, which is how a deleted Bite and a missed week reach
  it. See GitHub issue [#2146]. The same run writes its counts to `/meta/postingStreakStats`
  for the daily analytics digest: users at 2 weeks or more, and streaks it took from 1 or more
  to 0. The document holds no user id or per-user value, and no app can read it. See GitHub
  issue [#2150].
- The user's own profile shows the streak from 2 weeks up, as a chip beside **Show on globe**:
  a small filled orange flame and "6 weeks in a row" on a light orange tint, as tall as the
  button and not itself a button. Another account never sees it, public profile or not. The
  stored value is read as 0 when its last posting week is older than last week, so a streak
  that broke since the Monday resync is never shown; at 0 or 1 there is no chip. The flame is
  the epic's amended Tone rule: static, never animated, and hidden from screen readers. See
  GitHub issue [#2148].
- The post that takes the streak to 4, 12, 26 or 52 weeks is celebrated once, with that
  milestone's own toast, read from the same listener as the Bite-count milestones a few seconds
  after the post. An ordinary week is never celebrated, and a streak already past a milestone at
  sign-in, or built from history on its first computation, is not replayed. A first Bite, a first
  country and a Bite-count milestone of the same post play instead; a streak milestone outranks
  the leaderboard moments. See GitHub issue [#2149].
- Every tab shows its top 3 on a podium: #1 in the middle and highest with a trophy, #2 left,
  #3 right, each ringed gold, silver or bronze, with the avatar, name and Bite count (or on
  **Most liked** the Bite's photo, dish, creator and like count). The steps are an image,
  `assets/leaderboard/podium.webp`, in the brand characters' style; each place is placed over
  its step. Places 4 to 10 follow as the list, and the signed-in user's own entry is
  highlighted. On a running week (**This week**, **Most liked**) an empty place is drawn open
  with "Your spot?" and an invitation to post or like; an empty running week shows that open
  podium instead of the empty text. **Last week** and **All time** show only the places that
  exist. See GitHub issue [#2032].
- A globe button beside the leaderboard title opens the country ranking, a page of its own
  rather than a fourth tab: countries ranked by the Bites posted in them, every listable Bite
  counting for its country whoever posted it, since the page shows only countries and counts.
  **This week** (with the **Last week** switch, frozen at the Monday reset) and **All time**,
  the top 3 on the podium with their flags, the rest as the list; tapping a country opens its
  Bites in the country search (`/search?country=BA`). A Bite counts once its country is
  resolved and its photo uploaded. The running week and all time are computed on read and
  cached in `/meta/leaderboardCountries` (5 minutes) and `/meta/leaderboardCountriesAllTime`
  (an hour), the all-time one with `count()` aggregations per country listed in
  `/meta/biteCountries`; last week is frozen in `/meta/leaderboardCountriesLastWeek`. No
  badge, push or celebration goes with it. See GitHub issue [#2043].
- Backend functions maintain Bite counts. The weekly board is built from the Bites whose
  `createdAtTimestamp` falls in the week, so it needs no per-user weekly counter and a deleted
  Bite drops out of its week by itself. A tie is decided by who reached the count first.
- `resetWeeklyLeaderboard` runs every Monday 00:00 UTC: it freezes the week that ended into
  `/meta/leaderboardLastWeek`, which nothing rebuilds afterwards, and starts the new week empty.
  A read of a week that has not been reset or frozen yet does it on the spot, so the board never
  shows last week as this week.
- Leaderboard displays users by contribution signals.
- Leaderboard rank and profile contribution display are persisted.
- Profile badges show lightweight contribution recognition.
- Ranking-change notifications can nudge users when their position changes. They follow the
  weekly ranking, and a creator is also told when one of their Bites enters, climbs, falls on
  or drops out of the Most liked top 10 - one notification per Bite, opening the **Most liked**
  tab. The first daily run of a week only takes a new baseline: the reset would
  otherwise read as every ranked user dropping out.
- A first Bite in a new country earns a country badge, which congratulates the
  user and, for a public profile, is announced to their followers.
- The badge is also celebrated in the app while it runs: a short confetti burst
  and `First Bite in a new country: {{country}}!`, with the country named in the
  user's language. The phone does not know the country when the post succeeds -
  `enrichBiteAddressOnWrite` derives it a few seconds later - so the store's
  `celebrateProfileProgress$` keeps the user's own document listened to for the
  session and celebrates when a snapshot adds a code to `countryCodes`. The first
  snapshot after sign-in only sets the baseline, a snapshot that adds several
  codes celebrates once, and a move into a new country counts like a post. Going
  from no codes to one celebrates nothing: that Bite is the user's first, and the
  first-Bite celebration already played (epic [#1741]). The celebration plays
  about 3 s after the snapshot, once a settling window has closed, because one
  Bite can earn several celebrations and only the highest plays; a new country
  outranks a Bite milestone and every leaderboard moment (issue [#2013]). The user's own push for
  the badge is not shown on top while the app is in the foreground, because
  neither app configures `presentationOptions` for `PushNotifications`, so the
  plugin presents nothing there. See GitHub issue [#1797] and the Celebration
  Rule in [Implementation - Ionic Patterns](../implementation/ionic-patterns.md).
- A Bite-count milestone is celebrated in the app while it runs: the user's 5th,
  10th, 50th and 100th Bite, and every further hundredth, play a short confetti
  burst and `{{count}} Bites! That's a lot of good food.`, with the count written
  in the user's language. Every thousandth plays the grand burst and
  `{{count}} Bites! You're a true foodie legend.` instead. `biteCount` is raised
  by `incrementBiteCountOnBiteCreate` seconds after the post, so the milestone is
  read from the same listener as the country badge, never a second one: a
  milestone is reached when one snapshot's `biteCount` is below it and the next
  is at or above it. The first snapshot after sign-in only sets the baseline, a
  snapshot that crosses several milestones celebrates the highest once, and a
  drop celebrates nothing; deleting Bites and posting across a milestone again
  replays it (epic [#2012]). The copy looks back at what the user reached and
  never names the next milestone. It defers to a first Bite and a first country
  by the precedence above. See GitHub issue [#2014].
- Entering the weekly top ten is celebrated in the app while it runs, next to
  the daily ranking push that reports it the day after: a short confetti burst
  and `You're in the top ten, at #{{rank}}!`. `rebuildWeeklyLeaderboard`
  rewrites `/meta/leaderboardWeekly` seconds after the Bite is counted, and any
  member may read it, so the store's `celebrateLeaderboardTopTen$` keeps it
  listened to for the session and compares each snapshot with the one before.
  It celebrates when a snapshot newly lists the signed-in user and their own
  weekly count has risen - above the last place's count on a full board,
  above none on a board with places left or in a new week - so a place freed
  by someone else deleting Bites, deleting their account or going private
  celebrates nothing. A private profile is never listed, so it never
  celebrates. The first snapshot after sign-in only sets the baseline, staying
  in the top ten or dropping out celebrates nothing, and entering is celebrated
  at most once per user per week on a device, so dropping out and coming back
  in the same week does not replay it. Only **This week** celebrates; **All
  time** celebrates nothing. Right after the Monday reset one Bite can be
  enough, which rewards being among the first to post that week. It defers to
  a first Bite, a first country and a Bite milestone by the precedence above.
  See GitHub issue [#2015].
- Passing another user inside the weekly top ten is celebrated in the same way,
  from the same listener, never a second one: a short confetti burst and
  `You passed {{user}} and are now #{{rank}}!`, naming the user directly below
  them now by the name the board shows. It celebrates when both snapshots of
  the week list the signed-in user, their rank improved and their own weekly
  count rose, and the user now below them was above them before and now has
  strictly fewer Bites. A tie celebrates nothing, and so does a climb that
  somebody else's lost Bites made. Only the user who climbed celebrates: the
  user passed is shown no celebration, toast or notification, and neither is
  anyone who drops or falls out of the top ten. A snapshot that celebrates
  entering the top ten never also celebrates a pass, and passing someone
  outside the top ten celebrates nothing. Only **This week** celebrates; **All
  time** celebrates nothing. It defers to every other moment of the same Bite
  by the precedence above. See GitHub issue [#2016].

## MVP Classification

**[Secondary]** - the whole page. Every signal here is motivation rather than function: the app
records and discovers food without a leaderboard, a rank or a badge, and nothing else depends on
them.

## App Store Review Area

Not relevant, because nothing here is a permission, a store declaration or a review
surface. The notifications these signals trigger are
[UC - Receive App Notifications And Engagement Updates](uc-receive-app-notifications-and-engagement-updates.md)'s, and the permission behind
them is collected in onboarding.

## Supported Evidence

- `leaderboard`
- `loadLeaderboard`
- `incrementBiteCountOnBiteCreate`
- `resyncBiteCounts`
- `computePostingStreak`, `applyBiteToPostingStreak`, `recomputeUserPostingStreak`
- `sendDailyLeaderboardNotification`
- `resetWeeklyLeaderboard`, `rebuildWeeklyLeaderboard`, `freezeLastWeek`
- `recordLike`, `removeLike`, `rebuildMostLiked`, `freezeMostLikedLastWeek`
- `awardWeeklyBadges`, `celebrateWeeklyAward$`, profile weekly badges
- Profile country badges
- `displayedPostingStreak`, the profile's posting-streak chip
- `reachedPostingStreakMilestone` in `celebrateProfileProgress$`
- `tallyPostingStreak`, `/meta/postingStreakStats`, `tools/analytics/streaks.mjs`
- `notifyOnNewCountryBadge`
- `celebrateProfileProgress$` in `ConsumerAppEffect` of `bite-tribe/consumer-store`, with `newCountryCode` and
  `reachedBiteMilestone`
- `celebrateLeaderboardTopTen$` in the same `ConsumerAppEffect`, with `enteredTopTen` and
  `claimTopTenWeek`, and `overtookInTopTen`, listening through `weeklyLeaderboard$` of
  `LeaderboardApiService`. It costs one read per rewrite of `/meta/leaderboardWeekly` per open
  app, for both moments

## Related GitHub Scope

- Issue [#966] resyncs the per-user bite count and the aggregate weekly.
- Issue [#968] persisted the leaderboard as the `/meta/leaderboard` document. That document
  caches an entry per ranked account, and any member can read it through the client SDK. Issue
  [#1611] removed the email address from those entries: an entry holds the user id, display
  name, photo, city, public flag and Bite count, and a snapshot written by an older build is
  rebuilt the first time it is read.
- Issue [#2027] made the leaderboard weekly: `/meta/leaderboardWeekly` (the running week, rebuilt
  on every Bite create or delete in that week) and `/meta/leaderboardLastWeek` (frozen at the
  Monday reset), with `loadLeaderboard` taking a `board` of `thisWeek`, `lastWeek` or `allTime`.
  A call without one still gets the all-time ranking as a bare array, so builds from before the
  change keep working.
- Issue [#2028] added the Most liked board: `/weeklyBiteLikes/{week}_{biteId}` counts each
  Bite's likes per week and `/likeWeeks/{biteId}_{likerUid}` remembers the week each like was
  counted in, both server-only; `/meta/leaderboardMostLiked` and
  `/meta/leaderboardMostLikedLastWeek` hold the two boards, and
  `/meta/leaderboardMostLikedDaily` the daily notification baseline. `loadLeaderboard` takes
  `mostLiked` and `mostLikedLastWeek`. The board query needs the `weeklyBiteLikes` (`week`,
  `likes` descending) composite index.
- Issue [#2031] added the weekly top-3 badges: `users/{uid}.weeklyBadges` and
  `/meta/weeklyAwards` (the awarded week and its holders, so the next reset takes the badges
  back and a retried reset awards nothing twice), the `WEEKLY_AWARD` push and the
  `weekly-award-bites` and `weekly-award-liked` celebrations.
- Issue [#954] added the ranking notifications, delivered by pull request [#971].
- Issue [#975] added the country badges; [#1212] turned a new badge into a notification for the
  user and their followers, and that contract lives in
  [UC - Receive App Notifications And Engagement Updates](uc-receive-app-notifications-and-engagement-updates.md).
- Issue [#1797] celebrates a new country badge in the app, part of epic [#1741].
- Issue [#2013] holds the celebrations one Bite earns for a settling window and plays only the
  highest, and adds the grand burst for every thousandth Bite, part of epic [#2012].
- Issue [#2014] celebrates the Bite-count milestones, part of epic [#2012].
- Issue [#2015] celebrates entering the weekly top ten, part of epic [#2012].
- Issue [#2016] celebrates passing another user inside the weekly top ten, part of epic [#2012].
- Epic [#2034] specifies a weekly posting streak. On 19 November 2026 the maintainer settled
  the three questions it left open: epic [#1741]'s "no streaks" line now reads "no
  loss-framed streaks", the streak is shown on its owner's profile only, and its week runs
  Monday to Sunday in `Europe/Zurich` for every user, as the weekly summary does.
- Issue [#2146] computes and stores the weekly posting streak, story 1 of epic [#2034].
- Issue [#2148] shows the streak on the user's own profile, story 2 of epic [#2034].
- Issue [#2149] celebrates 4, 12, 26 and 52 weeks in a row, story 3 of epic [#2034].
- Issue [#2150] reports the streak in the daily analytics digest, story 4 of epic [#2034]. On
  19 November 2026 the maintainer chose the Firestore stats document over a GA4 or BigQuery
  export as the source of the two weekly counts.
- Issue [#1837] lets the sharer name a first Bite or a first country on that Bite's share
  image, part of epic [#1741]; the contract is `R-34` of
  [UC - Share A Bite To Social Media](uc-share-a-bite-to-social-media.md).
- Issue [#770] is the **BiteTrail** gamification epic and is owned by
  [UC - Add BiteTrail Gamification](uc-add-bitetrail-gamification.md), not by this page.

## Related Domains

- [User](../domain/user.md)
- [Bite](../domain/bite.md)
- [Bite Trail](../domain/bite-trail.md)

## Related Pages

- [Personas](../product/personas.md) - the audiences the `Actors` mapping displaced: the Bite creator and the food
  lover
- [UC - Receive App Notifications And Engagement Updates](uc-receive-app-notifications-and-engagement-updates.md) - the daily ranking notification and
  the country-badge notification
- [UC - Add BiteTrail Gamification](uc-add-bitetrail-gamification.md) - the unbuilt BiteTrail half, which owns [#770]
- [UC - Manage Profile And Social Graph](uc-manage-profile-and-social-graph.md) - the profile the badges and the contribution count
  are rendered on
- [UC - Use Account And Legal Flows](uc-use-account-and-legal-flows.md) - the deletion cascade that prunes a deleted account from
  both leaderboard documents

[#770]: https://github.com/muhammedgaygisiz/travellers-apps/issues/770
[#954]: https://github.com/muhammedgaygisiz/travellers-apps/issues/954
[#966]: https://github.com/muhammedgaygisiz/travellers-apps/issues/966
[#968]: https://github.com/muhammedgaygisiz/travellers-apps/issues/968
[#971]: https://github.com/muhammedgaygisiz/travellers-apps/issues/971
[#975]: https://github.com/muhammedgaygisiz/travellers-apps/issues/975
[#1212]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1212
[#1611]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1611
[#1741]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1741
[#2034]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2034
[#1837]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1837
[#1797]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1797
[#2027]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2027
[#2028]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2028
[#2031]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2031
[#2032]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2032
[#2012]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2012
[#2013]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2013
[#2014]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2014
[#2015]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2015
[#2016]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2016
[#2043]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2043
[#2146]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2146
[#2148]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2148
[#2149]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2149
[#2150]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2150
