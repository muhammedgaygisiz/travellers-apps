# UC - Run Operational Migrations

## Status

**Level:** L1
Supported today. Every migration runs from its own surface in the admin app behind
`roleGuard('admin')`, and every callable behind one calls `requireAdmin`. Ten collection-wide
migrations are registered - `review-timestamps`, `menu-item-ids`, `menu-item-stats`,
`bite-image-status`, `bite-countries`, `restaurant-owner-ids`, `follower-acceptance`,
`dietary-disputes-only`, `image-moderation-backfill` and `timeline-backfill`, the last two run
in two passes - alongside the four per-Bite migrations, the new version announcement and, on the same surface, the opening of the year-end recap. The display-name claim backfill was
removed rather than carried over, for the reasons below.

## Goal

A BiteTribe Operator can repair or prepare data the product cannot fix from the inside, from
one place and without a deployment. This page owns which migrations exist, what registering one
means, and what an operator is shown when a run succeeds or fails.

## Actors

- **BiteTribe Operator** - the only actor, holding the `admin` role. Signs into the admin app,
  opens the migration's own surface from the dashboard, and runs it. No other role reaches any
  of this: the routes and the callables check the role separately.

## Flow

- The operator signs into the admin app and lands on the dashboard, which
  lists one entry per migration.
- The operator opens the migration they came for and runs it. There is no
  combined migrations page: each migration is its own surface, so reaching one
  never means scrolling past the others (issue [#1473]).
- **New version notification** announces a released app version to iPhone or
  Android users once the matching store serves the new build, and reports how
  far the announcement reached. See the Release Announcement Contract in
  [UC - Receive App Notifications And Engagement Updates](uc-receive-app-notifications-and-engagement-updates.md).
  The same surface shows whether the year-end recap is open and since when, and opens it
  with `openYearRecap` after a confirmation, once the build that shows it is in both stores
  ([#2551]). What opening means is owned by
  [UC - Look Back On A Year In Bites](uc-look-back-on-a-year-in-bites.md).
- **Review timestamps backfill** starts the collection-wide rewrite and reads
  back what it did.
- **Menu item ids backfill** gives every stored category, menu item and variant
  the stable id an order line references, and reports how many of each it had
  to fill.
- **Restaurant owner ids migration** moves each restaurant's owner from
  `ownerUserId` into the `ownerUserIds` set, and reports how many it migrated,
  skipped and found conflicting.
- **Follower acceptance** marks every follower of every private profile as
  accepted, and reports how many users it looked at, how many were private and
  how many followers it stamped.
- **Bite image status backfill** marks every Bite that predates the upload
  states `uploaded` or `failed` from what Storage holds, and reports how many it
  inspected, set each way and skipped.
- **Stored photo check** checks once every photo published before the image
  check existed, in two passes on one surface: a report that changes nothing
  and lists the refused documents in the operator log, then an apply pass that
  takes those photos down. It reports how many it checked, passed, refused,
  could not get an answer for, and skipped.
- **Timeline backfill** fills the timeline of every follow made before the
  timeline existed, in two passes on one surface: a dry run that counts the
  follow edges and the entries a run would write and writes none, then the run
  that writes them. Both report how many accounts they walked, how many follow
  edges they found and how many entries they wrote or would write, after every
  page of accounts as well as at the end.
- **Bite address backfill**, **Restaurant clustering**, **Image migration** and
  **Geohash migration** each act on one Bite the operator picks from a table.

### Why this is not one page any more

It was one page in the business app, which put every migration in front of an
operator who wanted one of them, and put all of them in front of every
restaurant that signed in. Issue [#1473] moved them behind the `admin` role and
split them by what they do, so the dashboard names the operation rather than the
mechanism.

Registering a migration is therefore a name, a runner, its copy, **and its
dashboard entry**.

## Collection Migration Contract

The per-Bite migrations each take a target the operator picks from a table. A
collection-wide migration takes none: one press, and the callable walks the
collection itself.

- Every collection migration is idempotent, so a second press is safe and
  changes nothing that is already correct. That is what makes a plain button
  enough, with no confirmation step in front of it.
- A run reports counts, and the shared collection-migration card renders
  whatever counts it is given rather than markup written per migration. A
  migration that spans several calls reports its counts so far after each one,
  and the card shows them beside `Running…`. A rewrite leaves nothing on the page to
  look at, so pressing the button again must not be the only way to find out
  whether the first press worked — the same reasoning as the release
  announcement.
- A failure is shown on the page instead of being rethrown. The admin app is the
  only place these are triggered from, so a rejected call has nowhere else to
  surface.
- Each migration holds its own state, so one long run does not block starting
  another.
- Adding a migration means adding a name, its runner, its copy and its dashboard
  entry — not another copy of the state handling.

Registered today: `review-timestamps` ([issue-1283](../history/records/issue-1283.md)), `menu-item-ids`
(issue [#1099]), `menu-item-stats` (issue [#1113]), `bite-image-status` (issue [#1717]),
`bite-countries` (issue [#1893]), `restaurant-owner-ids` (issue [#1752]),
`follower-acceptance` (issue [#2168]), `image-moderation-backfill` (issue [#2143]),
registered as two names, `image-moderation-report` and `image-moderation-backfill`, one per
pass, `timeline-backfill` (issue [#2386]), registered as `timeline-backfill-dry-run` and
`timeline-backfill`, and `dietary-disputes-only` (issue [#2414]).

`image-moderation-backfill` checks once every Bite, profile, restaurant and Bite Trail
photo published before the image check existed (epic [#2137]). It lists `images/bites/`,
`images/users/`, `images/restaurants/` and `images/biteTrails/`, and checks each object
its document publishes - the one `imagePath`, or `photoUrl` on a profile, names. Any other
object there, an earlier photo of an edited Bite or an upload still waiting for its own
check, is counted as skipped and not sent. The check is [Architecture - AI](../architecture/ai.md)'s.

It was the first migration that **looks before it writes**, by the maintainer's decision in
[Current State - Open Questions](../current-state/open-questions.md):

- The **report** pass writes nothing to any photo or document. Its counts are on the page,
  and its operator log entry lists the refused documents as `{collection}/{id}`, up to 500.
- The **apply** pass is refused until a report has finished. It deletes each refused
  object, removes the document's published URL and writes `refused` with the category - the
  state a refused upload leaves, so the uploader is told and can choose another photo. A
  refused stored photo was the one shown, so unlike a refused upload there is no earlier
  photo to keep: the Bite is shown to its creator alone, and a profile, restaurant or Bite
  Trail has no photo until its owner chooses one. A Bite's `updatedAt` is not touched. A
  document whose newer upload still waits for its check loses only the URL, and keeps the
  status that upload will settle.
- Both passes answer from the kept verdicts, so the apply pass and every later run ask the
  model about nothing already judged. A photo the check could not answer for is left as it
  is, counted, and checked again by the next run; a stored photo is never marked `failed`.

It was also the first migration that **spans several calls**. A run is one model call per
photo, so one call works for at most five minutes and keeps its place - the prefix and the
Storage page token - in the server-only `migrationRuns`, and the next call carries on from
there. The admin app calls until the run is complete, so one press is one run; a press after
a failed call or a closed tab continues the run rather than starting it again. A run logs
one operator action, `started` when it begins and `succeeded` with its counts when it
completes, however many calls it took.

Idempotence holds as the contract asks: a second apply press takes down nothing the first
did not, since a photo it took down is gone and the photos it passed answer from their kept
verdicts. The exception is a photo the first could not get an answer for, which the second
checks again. Nothing runs it on deploy. Both passes ran in production on 21 November 2026;
the three profile photos it could not reach are in
[Current State - Known Issues](../current-state/known-issues.md).

How an operator runs it, as learnt on that first run:

- **Keep the device awake.** One call works for up to five minutes, and the page waits up to
  600 seconds for it, past the function's 540. A machine that locks or sleeps drops the call
  it is waiting on, and the page shows the run as failed while the function finishes that
  call. Nothing is lost: the next press continues the run.
- **Review the refusals before apply.** The report's operator log entry and its
  `migrationRuns/image-moderation-report` document list the refused documents. Apply
  follows the verdict kept in `contentChecks` for each photo's hash, not the report's list,
  so a refusal the operator overrules is set to category `none` there before apply, and
  apply then passes it. On the first run the model refused four photos and the operator
  kept three of them that way.
- **Settle what the report could not answer.** A photo the check could not answer for has
  no kept verdict, so apply asks the model about it and takes it down at once if refused,
  without a review. Run the report again, or settle each such photo's verdict, before apply.

`dietary-disputes-only` deletes the dietary label confirmations stored before diners could
only dispute a label (`RD-DC-9`). It deletes every `confirm` entry in `dietaryLabelVotes`,
and a vote document left with none, and rewrites each `dietaryLabelTallies` document without
its confirmation counts. Dispute counts and removal state stay as they are, so a run changes
no label a reader sees. It is safe to run again: a second run finds nothing. The page shows
how many vote documents, confirmations, emptied documents and tallies it touched, and the
run leaves an operator-log entry. See
[UC - Find Dishes That Fit A Dietary Choice](uc-find-dishes-that-fit-a-dietary-choice.md).

`timeline-backfill` fills the timelines of follows made before the timeline
existed (epic [#2384]). The timeline triggers of issue [#2385] write entries from
their deploy on, on a new Bite and on a new follow, so without it nearly every
member's tribe would open empty while they follow people who post. It walks
`/users` as authors and gives every follower who receives an author's Bites the
author's 20 most recent listable Bites - the receiving rule and the writer
`backfillTimelineOnFollow` uses on a new follow, so a private author's Bites go
only to accepted followers and no pair blocked either way gets any. See the
timeline in [User](../domain/user.md). It is **run once after the timeline triggers
deploy**; nothing runs it on deploy.

- The **dry run** writes no entry. It counts every follow edge, receiving or
  not, and the entries a run would write.
- The **run** writes an entry by its Bite's id, so a second run rewrites the same
  entries with the same content and adds none. It removes nothing: an entry the
  triggers wrote for an older Bite stays.
- Like the stored photo check it **spans several calls**: one call works through
  one page of 25 authors and keeps the last author it finished in
  `migrationRuns`, under `timeline-backfill-dry-run` or `timeline-backfill`, and the
  next call carries on after it. A call that fails halfway leaves its page to the
  next call, which writes it again whole. The admin app calls until the run is
  complete, so one press is one run, and a press after a complete run starts a
  new one. A run logs `started` and `succeeded` once each, as the stored photo
  check does.

`follower-acceptance` stamps `acceptedAt` on both follow edges of every
follower of every private profile that lacks it (epic [#2144]). A private
author's new Bite is pushed only to followers whose edge carries it, and the
followers a profile had before follow requests existed followed in one tap and
were never approved. A profile that turns private now gets the same stamping
from `applyFollowVisibilityOnUserUpdate`, so this covers the profiles that were
private before it, and is **run once after that trigger deploys**. A profile
without the `public` flag is private, as everywhere else. An edge that already
carries `acceptedAt` is never touched, which is what makes a second press write
nothing, and a missing `following` edge is not created, because the
follow-count triggers would count it as a new follow. See `Follow Request
Contract` in [UC - Manage Profile And Social Graph](uc-manage-profile-and-social-graph.md).

`restaurant-owner-ids` moves restaurant ownership from the single `ownerUserId`
field to the `ownerUserIds` set (epic [#1614]). For each restaurant that still
carries `ownerUserId`, it writes the set and deletes the single field in one
write. A restaurant without the single field is skipped. A restaurant whose set
already contains the single owner only loses the redundant field, and an empty
`ownerUserId` is dropped without inventing an owner. A restaurant whose two
fields name different accounts, or whose set is not a list, is **counted as
conflicting and left unchanged**. The page shows the counts, and the
conflicting restaurant ids are in the operator log entry of the run.

It is the one collection migration that decides **inside a transaction per
document** rather than in batched writes. A batch decides from a read taken
before the commit, so a `revokeRestaurantOwner` landing in between would be
undone: the revoked owner written back into the set. It also has an **ordering
constraint after it**: issue [#1754] removed the `ownerUserId` read fallback
from the rules, the functions and both apps, which is only safe once this has
run in production and reported zero conflicts. After [#1754] a restaurant this
has not reached is held by nobody until it runs. See
[UC - Own And Claim Restaurants](uc-own-and-claim-restaurants.md).

**It stays registered after [#1754], deliberately.** It is idempotent, so a
press writes nothing once every restaurant is in the new shape. It is the only
tool that repairs a leftover single field. And removing a deployed function
blocks the CI functions deploy until it is deleted by hand. It and its spec
are the only code that still names `ownerUserId`, outside the rules'
locked-field list.

`bite-countries` rebuilds `meta/biteCountries`, the countries the About page's globe
lights up, from every Bite's `countryCode`, and reports how many it lists. Like
`menu-item-stats` it **replaces rather than merges**: the triggers that keep the list
add and remove one country at a time and cannot notice what they missed, so the
rebuild is both the first fill and the repair. See `Platform Countries Globe` in
[UC - Manage Profile And Social Graph](uc-manage-profile-and-social-graph.md).

`menu-item-ids` is the second registration, and it is the first evidence that
the contract above holds: it added a name, a runner, its copy and its dashboard
entry, and no markup at all. The shared card renders its five counts without
knowing what a menu is.

Its idempotence carries more weight than most. An id that already exists is
never replaced, because replacing one would move the target of every order line
already pointing at it - see [UC - Order At The Table Through A QR Code](uc-order-at-the-table-through-a-qr-code.md).

`bite-image-status` is the one registration with an **ordering constraint on
the deploy**. A Bite is listed to anybody but its poster only once its
`imageStatus` is `uploaded` (see [Bite](../domain/bite.md)), and Bites written
before issue [#1168] have no status at all, so the listing rule hides every one
of them until this has run. It runs before that rule ships. It lists the
`images/bites/{biteId}/` prefix rather than trusting `imagePath`, because an
edited Bite leaves an earlier object there under a fresh UUID and a download URL
can outlive its object, and checks the path `imagePath` names as well, for a
photo migrated into place from elsewhere. A Bite that already carries any status
is never touched, which is what makes a second press write nothing, and it
writes `imageStatus` alone - not `updatedAt`. A Bite whose photo is still inline
in `image` has no Storage object and is marked `failed`; the per-Bite image
migration moves such a photo into Storage, and the finalize trigger then marks it
`uploaded`.

`menu-item-stats` is a **repair rather than a backfill**, and it is the reason a
migration surface exists at all for an aggregate. A dish's Bite count and rating
are kept by Firestore triggers with `increment`: one write, atomic across two
people at one table rating the same Margherita in the same second, and unable to
fix anything it has already got wrong. A missed event, an exception halfway
through, or a Bite written by another migration leaves a number that is wrong and
stays wrong, because nothing ever reads that dish's Bites again. This walks them
and writes the answer.

It is the one registered migration that **replaces rather than merges**: a
recompute is the authority, and merging would leave a drifted count in place
wherever the recount happened to agree about the other two fields. It writes one
document per dish that has a Bite, and **does not zero a dish whose Bites have
all gone** - it walks the Bites, so a dish with none left keeps what it last had.
Deleting those is a separate sweep and not what "consistent with the underlying
Bites" asks for. It is a button and not a schedule for the reason this whole page
exists: a nightly recount would pay the full cost every night to fix something
that should not drift, and a number that is wrong is wrong until somebody notices
either way (`RD-TS-52`).

### Why There Is No Display Name Backfill

`backfillDisplayNameClaimsCallable` existed and was removed rather than surfaced
here. It claimed every existing user's display name so uniqueness enforcement
could be switched on "with existing users protected", and that justification does
not hold:

- Nothing needs a claim to exist. `/displayNames` is read only by
  `claimDisplayName`, `checkDisplayNameAvailability`, and `deleteOwnAccount`
  releasing a claim. No route, search, or render depends on one.
- Unclaimed names are already protected. Both uniqueness checks scan `/users`
  for a matching `displayName`/`normalizedDisplayName` alongside the claim
  collection, so enforcement never needed the backfill to be switched on.
- Active users claim their own name. `onboardingGuard` gates every authenticated
  route on `onboardingCompletedAt`, which no pre-existing user has, so a
  returning user is routed through the assistant and `persistIdentityStep`
  claims for them.

What the backfill actually did was close a narrower gap: a legacy user has no
`normalizedDisplayName`, so only the exact case-sensitive scan matches them, and
a case variant of their name could be claimed by someone else. Closing it also
froze the names of accounts that may never return — squatting on behalf of
dormant users. Between protecting a dormant name forever and freeing it, the
decision is to free it. A returning user whose case variant was taken picks a new
name in onboarding.

## Authorization

Every migration callable calls `requireAdmin` (issue [#1472]). Moving the UI into
the admin app did not secure them: the callable runs with admin credentials, so
the only thing that stops a consumer account from posting a crafted payload to
it is the callable reading the role out of the verified token itself. The
classification of every endpoint lives in
`apps/bite-tribe-firebase/functions/src/__specs__/callable-authorization.spec.ts`,
which fails the build for a new one nobody has classified.

## MVP Classification

**[Secondary]** - the whole page. These are operator tools that repair or prepare data behind
the product, not surfaces a user reaches, and the app works at release whether or not any of
them has been run. The one with release-day timing is the new version announcement, and that is
a convenience over the stores' own update prompts rather than a release gate.

## App Store Review Area

Not relevant to the store surfaces, because nothing here reaches one. Every migration runs from
the admin app, which is a web surface, and each callable is operator-only. The stored photo
check is part of the filtering App Store Review Guideline 1.2 asks for: it extends the image
check to photos stored before it ([#2143]), with no new permission, plugin capability or store
listing change. The one thing on this page that
reaches a device is the new version announcement, whose store considerations belong to
[UC - Receive App Notifications And Engagement Updates](uc-receive-app-notifications-and-engagement-updates.md).

## Supported Evidence

- `libs/bite-tribe-admin/migrations/{page,data-access}`, routed in the admin
  shell behind `authGuard` and `roleGuard('admin')`.
- `sendNewVersionNotification`.
- `openYearRecap`, started from the same surface as the new version notification.
- `backfillReviewTimestampsCallable`, started from the review-timestamps
  backfill surface.
- `backfillMenuItemIdsCallable`, started from the menu item ids backfill
  surface.
- `backfillBiteImageStatusCallable`, started from the Bite image status
  backfill surface.
- `rebuildBiteCountriesCallable`, started from the Bite countries surface.
- `migrateRestaurantOwnerIdsCallable`, started from the restaurant owner ids
  migration surface.
- `backfillFollowerAcceptanceCallable`, started from the follower acceptance
  backfill surface.
- `imageModerationBackfillCallable`, started in either pass from the stored photo
  check surface (`ImageModerationBackfill`), and its emulator spec
  `image-moderation-backfill.emulator-spec.ts`.
- `migrateDietaryVotesToDisputesOnlyCallable` in
  `functions/dietary/migrate-dietary-votes-to-disputes-only.ts`, started from the dietary
  disputes only surface (`DietaryDisputesOnlyMigration`).
- `backfillTimelinesCallable` in `functions/users/backfill-timelines.ts`, started
  in either pass from the timeline backfill surface (`TimelineBackfill`).
- `recomputeMenuItemStatsAsOperator`, started from the menu item Bite stats
  surface. It leaves an operator-log entry on both sides of the work - `started` and `succeeded` - because it reads every linked
  Bite and can time out halfway, and a `started` with no `succeeded` is exactly
  what an audit trail should show.

## Related GitHub Scope

- Epic [#1471] is the epic that grew the admin app into the BiteTribe operations tool,
  migrations included. Closed, with every issue under it complete.
- Issue [#1473], part of [#1471], split the migrations page by what each migration does and
  gave the dashboard one entry per migration instead of one shared page - new version
  notification, review timestamps backfill, Bite address backfill, restaurant clustering,
  image migration, geohash migration.
- Issue [#1472] requires the `admin` role on every operator callable, migrations included, so
  moving the UI did not secure them on its own; the classification of every endpoint is now a
  test. Done.
- Issue [#1194] added the new version notification (`sendNewVersionNotification`). Closed; see
  the Release Announcement Contract in
  [UC - Receive App Notifications And Engagement Updates](uc-receive-app-notifications-and-engagement-updates.md).
- Issue [#2551], part of epic [#2536], added the opening of the year-end recap
  (`openYearRecap`) to the new version notification surface.
- Issue [#1283] delivered `backfillReviewTimestampsCallable` alongside review threading, to be
  run once after deploying from the review-timestamps backfill surface. Closed - see
  [issue-1283](../history/records/issue-1283.md).
- Issue [#1099] added the stable menu-item ids `backfillMenuItemIds` fills in for menus written
  before it, delivered by pull request [#1593].
- Issue [#1717] added `backfillBiteImageStatusCallable`, which has to run before the rule that
  lists only Bites with an uploaded photo goes live.
- Issue [#1893] added `rebuildBiteCountriesCallable`, the first fill and repair of the
  About page's country list.
- Issue [#1752], part of epic [#1614], added `migrateRestaurantOwnerIdsCallable`, which moves
  restaurant ownership into the `ownerUserIds` set.
- Issue [#2168], part of epic [#2144], added `backfillFollowerAcceptanceCallable`, which marks
  the followers of profiles that were private before follow requests as accepted.
- Issue [#2143], part of epic [#2137], added `imageModerationBackfillCallable`, which checks
  once every photo stored before the image check and takes down the refused ones after a
  report.
- Issue [#2386], part of [epic-2384][#2384], added `backfillTimelinesCallable`, which fills the
  timelines of follows made before the timeline of issue [#2385] existed.
- Issue [#2414], part of [epic-2193][#2193], added
  `migrateDietaryVotesToDisputesOnlyCallable`, which deletes the stored dietary label
  confirmations once diners only dispute a label.
- Issue [#945] added `backfillBiteAddress`, delivered by pull request [#1005].
- Issue [#939] added `clusterRestaurantCandidateForBite`, the restaurant-clustering migration,
  delivered by pull request [#948].
- Issue [#447] added the geohash migration (`addGeohashToBite`), delivered by pull request
  [#453].
- Pull request [#432] built the image-migration tooling (`migrateBiteImage`); it carries no
  linked issue of its own.

## Related Domains

- [User](../domain/user.md)
- [Restaurant](../domain/restaurant.md)
- [Bite](../domain/bite.md)
- [Bite Trail](../domain/bite-trail.md)

## Related Pages

- [User Roles](../product/user-roles.md) - the `admin` role every route and callable here checks
- [Architecture - AI](../architecture/ai.md) - the image check the stored photo check runs
- [UC - Receive App Notifications And Engagement Updates](uc-receive-app-notifications-and-engagement-updates.md) - the Release Announcement Contract,
  which owns what the announcement says and to which installations
- [UC - Order At The Table Through A QR Code](uc-order-at-the-table-through-a-qr-code.md) - the order lines that point at the menu item
  ids `menu-item-ids` fills
- [issue-1283](../history/records/issue-1283.md)

[#432]: https://github.com/muhammedgaygisiz/travellers-apps/issues/432
[#447]: https://github.com/muhammedgaygisiz/travellers-apps/issues/447
[#453]: https://github.com/muhammedgaygisiz/travellers-apps/issues/453
[#939]: https://github.com/muhammedgaygisiz/travellers-apps/issues/939
[#945]: https://github.com/muhammedgaygisiz/travellers-apps/issues/945
[#948]: https://github.com/muhammedgaygisiz/travellers-apps/issues/948
[#1005]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1005
[#1099]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1099
[#1113]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1113
[#1168]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1168
[#1194]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1194
[#1283]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1283
[#1471]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1471
[#1614]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1614
[#1752]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1752
[#1754]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1754
[#1472]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1472
[#1473]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1473
[#1593]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1593
[#1717]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1717
[#1893]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1893
[#2144]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2144
[#2168]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2168
[#2137]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2137
[#2143]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2143
[#2384]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2384
[#2385]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2385
[#2386]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2386
[#2414]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2414
[#2536]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2536
[#2551]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2551
[#2193]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2193
