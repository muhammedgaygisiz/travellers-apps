# UC - Receive App Notifications And Engagement Updates

## Status

**Level:** L1
Supported today. Every notification named in `Supported Evidence` ships, together with the
contracts below: how a tap resolves to a surface, how notifications collapse and clear,
the language they arrive in, how a release is announced, the country badge, the review-thread
fan-out, the tagged user, the follow request pushes, the restaurant follower, the dietary label
disputes, the year recap, and per-installation delivery. The release announcement is the only one a person
fires; everything else runs from a backend trigger or a schedule.

## Goal

An account learns that something happened around its Bites, its followers and its standing
without opening the app, and reaches the thing that happened in one tap. This page owns which
events produce a notification, what each says and in which language, how they collapse and
clear, and which installations they are delivered to.

## Actors

- **Bite Creator** - receives notifications about its Bites, its followers and its standing,
  taps them to reach the surface they name, and decides which of its installations are
  delivered to.
- **BiteTribe Operator** - fires the release announcement by hand once a store serves a new
  build. No other notification on this page is triggered by a person.

## Flow

- Backend functions react to new Bites, likes, reviews, followers, and weekly activity.
- Backend functions can notify users about meaningful leaderboard ranking changes.
- Notifications or shared-link behavior keep users connected to activity.
- Tapping a notification opens the surface it talks about: the Bite, the follower profile, the follow-requests page, the profile of an owner who accepted a request, the leaderboard (on the **Most liked** tab when the notification is about a Bite's move there, [#2028]; on **Last week** of the list a weekly top-3 award was won on, [#2031]), the weekly bites page, or the year recap.
- Notifications about the same thing replace one another instead of stacking, and
  the ones about a surface are cleared once the user opens it.
- The weekly summary counts one calendar week (Monday to Sunday, Europe/Zurich) and carries those bounds, so its landing page lists the Bites of exactly that week even when the user opens it days later.
- Notification text arrives in the language the user chose in settings, not in English.
- Users learn that a new app version is live from a notification, instead of waiting for TestFlight or Google Play to auto-update them.
- A Bite in a country the user has never covered congratulates them on the new country badge, and tells their followers when the profile is public.
- A user the creator tags in a Bite is told so with `BITE_TAGGED`, and tapping it opens the Bite. See the Tagged User Contract below.
- A private profile's owner is told of a new follow request, and its requester is told when the owner accepts it. See the Follow Request Contract below.
- A new Bite by a private author reaches the followers its owner accepted, and nobody else. See the Follow Request Contract below.
- Once a year, a member with a Bite in the year is told that their year in Bites is ready. See the Year Recap Contract below.

## Notification Navigation Contract

Issue [#1244]
made a tapped notification reliably open its own surface:

- A tap opens the surface the notification is about, whether the app was
  already open, backgrounded, or had to start from cold. Landing on Home is a
  failure, not a fallback.
- A tap that launched the app arrives mid-startup, before the app has decided
  where a returning user belongs. The target is therefore held, not navigated:
  first until startup navigation is released, then until the redirect chain it
  starts has come to rest. Only then is one navigation issued.
- Startup navigation resolves the address the app was launched at, which for a
  signed-in user is Home. It is the last navigation issued during startup, so
  anything routed before it is discarded — which is why a target may not be
  navigated on arrival.
- Both waits are bounded. A startup that never settles opens the target anyway
  rather than swallowing the tap without trace.
- One tap produces one navigation. Two notifications tapped during the same
  startup open only the later surface, because the user asked for that one and
  the first would only be passed through.
- A payload naming a type the app does not route, or missing the id its route
  needs, leaves the user where they are. Guessing a surface the notification
  never mentioned is worse than not moving.
- Route guards still decide. The target goes through the router, so incomplete
  onboarding or a lost session redirects a tapped notification exactly as it
  would redirect the same route reached by hand.

## Notification Collapse Contract

Issue [#1366]
stopped notifications accumulating in the OS drawer:

- Every notification carries a collapse key, shaped `<type>[:<surface>[:<variant>]]`.
  Without one, FCM gives each message its own notification id and the OS keeps all
  of them, which is how a device reached a backlog roughly 35 deep.
- Two notifications sharing a key are the same notification restated, so the later
  one replaces the earlier. The daily leaderboard notification is the clearest
  case: it has no id to name, its key is its type, and it can therefore never be
  present more than once.
- Type is always part of the identity. A like and a review on one Bite are
  different events with different copy, and collapsing them together would lose
  one of them.
- The surface is the second segment: the thing the notification opens. Every
  notification about one Bite shares it, whatever their type, which is what iOS
  groups on to render them under a summary.
- Android has no group or summary field in FCM's notification payload, so an
  app-authored summary is not expressible there. Android collapses per key and
  otherwise relies on the system's own bundling of an app's notifications.
- A payload missing the id its key needs is sent uncollapsed rather than
  collapsed on its type alone, which would merge likes on unrelated Bites into
  one notification.
- Opening a surface clears the delivered notifications about it. The OS only
  dismisses the notification that was tapped, so a Bite reached from the feed
  otherwise leaves the notification announcing it in the drawer for good.
- Clearing runs on navigation rather than in each page, so a page cannot forget
  to clear and a new notification type only has to name the surface its route
  already has. Pages nested under a Bite count as that Bite.
- The app matches on the collapse key alone, because that is all a delivered
  notification still carries: the `tag` on Android, the `id` on iOS. A
  notification carrying neither predates this contract and is left in the
  drawer rather than guessed at.
- Notification channels are deliberately not part of this. Collapsing and
  clearing need none, and a channel visible in system settings would need a
  localized name in every catalog.

## Localization Contract

Issue [#1200]
made notification copy follow the recipient:

- The language of a notification is the `language` the user saved in settings -
  the same choice the settings page shows them.
- The OS renders a push notification before the app runs, so the copy is
  translated in the backend when it is sent, not in the app when it arrives.
- Every installation of an account receives the same language, because language
  is an account preference while delivery is per installation.
- One trigger can go out in several languages at once: followers of the same
  Bite each read it in their own.
- An account that never chose a language, or chose one the app no longer offers,
  receives English rather than nothing.

## Release Announcement Contract

Issue [#1194]
added a manually triggered notification for a released app version:

- The trigger is manual. Nothing observable tells the backend when a TestFlight
  build or a Play Console review has actually gone live, so an operator fires it
  from its own surface in the admin app once the store serves the new build.
- iOS and Android are announced separately, because the two stores clear their
  review at different times.
- The announcement is addressed by installation platform, not by account: the
  same user can have an iPhone and an Android phone registered, and only the
  installation whose store already serves the release is told to update.
- An installation whose `platform` was never recorded receives nothing, because
  guessing would announce an App Store release to an Android device.
- The copy still follows the Localization Contract: every recipient reads it in
  the language they chose.
- The admin surface reports how far the announcement reached, since a broadcast
  leaves nothing else behind to verify it by.

## Country Badge Contract

Issue [#1212]
turned the profile's country badges into an engagement signal:

- The trigger is the badge, not the Bite. A country that enters a profile's
  `countryCodes` list for the first time is congratulated; every later Bite in
  the same country is silent, because only the first one is an achievement.
- Followers of a public profile are told about the achievement, so a badge is
  recognition in front of an audience rather than a private counter. That is
  what the feature is for on the follower side: the same motivation, borrowed.
- A private profile is congratulated but never announced. A private account's
  only activity that reaches anyone else is the new-Bite push to the followers
  its owner accepted ([#2167]), which names the Bite and not where it was eaten,
  and a badge notification must not become the place that leaks where someone
  has been.
- A tap opens the profile that carries the badge - their own for the achiever,
  the achiever's for a follower.
- The country is named in the recipient's language, following the Localization
  Contract. ICU supplies the country name from the same language the sentence is
  written in, so the catalog carries the sentence and not 200 country names per
  locale. The flag emoji travels with the name as one value, so a locale decides
  where the whole badge goes in its sentence.
- The one-time backfill that gave existing profiles their badge list stays
  silent. It reconstructs a history the user already lived through, so it is a
  migration, not an achievement.
- A new account starts with an empty badge list rather than no list at all, so
  its first Bite reads as a first country earned instead of as the
  never-ran-before signal that triggers the backfill.
- A failing send never marks the Bite's address as unresolved. Awarding the
  badge happens after the address is written and is contained on its own.

## Review Thread Contract

Issue [#1283]
extends review notifications from one recipient to a conversation. Implemented by
`notifyThreadParticipantsOnReviewReply`.

- A reply notifies everyone already in that thread except the person who just
  wrote it: the root review author, every reply author, and the Bite creator.
  Being in the conversation is what makes someone a recipient, not owning the
  Bite.
- A participant is notified once per reply however many messages they have in the
  thread, so joining a conversation early is not punished with duplicates.
- A new root review is a new conversation. It notifies the Bite creator alone,
  exactly as `notifyBiteCreatorOnReview` does today, and reaches no participant of
  any other thread on the same Bite. This is the one rule the issue stated
  outright, and it is the reason a reply cannot simply reuse the existing trigger.
- A reply carries its own type, `NEW_REVIEW_REPLY`, with its own copy. The
  existing `NEW_BITE_REVIEW` text says "X reviewed your Bite", which is false for
  every recipient who is a reviewer rather than the creator.
- A participant counts only through an item still visible in the thread. An account
  whose every item there was hidden by an operator or deleted by its author has left the
  conversation and is not notified (issue [#2118]); the Bite creator is a participant by
  owning the Bite and stays one. A new root review is read again just before its
  notification is sent, and one hidden or gone by then sends nothing.
- A participant whose review predates the `authorId` field is unreachable and is
  skipped. The rest of the fan-out still goes out; one unattributable document
  does not silence a conversation.
- A creator replying on their own Bite triggers no self-notification, consistent
  with the existing review and like triggers.
- A tap opens the Bite with the thread expanded and highlighted, so the payload
  carries `threadId` alongside `biteId`. Under the Notification Navigation
  Contract a payload missing the id its route needs leaves the user where they
  are.
- The copy follows the Localization Contract, so `newReviewReply` keys are added
  to every catalog rather than to English alone.

## Tagged User Contract

Issue [#1919], part of epic [#1915], tells a user they were tagged in somebody's
Bite, so they know and can take themselves off it:

- The type is `BITE_TAGGED`, carrying `biteId`. It opens the Bite under the
  Notification Navigation Contract, and its collapse key is `BITE_TAGGED:<biteId>`,
  so the Bite is its surface like every other notification about a Bite and
  opening the Bite clears it.
- It is sent by the trigger that validates the tags,
  `validateBiteTaggedUsersOnWrite`, after the validation: a uid the trigger
  removes is never told.
- Only the uids a write adds are told. Re-saving a Bite without adding anybody
  sends nothing, and the trigger's own correcting write tells nobody again.
- Nobody is told while the Bite is not listable, because it would open as a Bite
  that does not exist. When its photo finishes uploading, every tagged user who
  passes the tagging checks at that moment is told at once.
- The copy is `biteTagged` and follows the Localization Contract. It names the
  creator only when the creator's profile is public, and says "Someone" otherwise.

## Follow Request Contract

Issue [#2166], part of epic [#2144], tells both parties of a follow request what they would
otherwise have to keep checking for. The request itself is owned by `Follow Request
Contract` in [UC - Manage Profile And Social Graph](uc-manage-profile-and-social-graph.md).

- **A new request.** `notifyOwnerOnFollowRequest`, on the create of
  `/followRequests/{ownerUid}_{requesterUid}`, sends the owner `FOLLOW_REQUEST`, carrying
  `requesterUid`. It opens the `follow-requests` page, and its collapse key is
  `FOLLOW_REQUEST:FOLLOW_REQUEST:<requesterUid>`: the page is its surface, so opening it
  clears every request push, and a request withdrawn and sent again replaces the first
  instead of stacking. A document whose id does not name its own pair, or whose requester
  has no user document, sends nothing.
- **An accepted request.** `acceptFollowRequest` sends the requester
  `FOLLOW_REQUEST_ACCEPTED`, carrying `ownerUid`, once its transaction has committed. It opens
  the owner's profile, which is also its surface: the key is
  `FOLLOW_REQUEST_ACCEPTED:<ownerUid>`. It is the callable rather than a trigger because the
  follower edge cannot tell an accepted request from a public follow. A push that fails is
  logged and the acceptance still succeeds, because the follow stands either way.
- **A new Bite.** `notifyFollowersOnNewBite` sends `NEW_BITE` to a private author's
  followers whose edge carries `acceptedAt` ([#2167]). `acceptFollowRequest` writes it, and
  so does the switch to private, which stamps every follower the profile had ([#2168]); the
  followers of a profile that was already private are stamped by the `follower-acceptance`
  migration. A follow edge without it was never approved, and that follower gets nothing.
  The acceptances the switch to public makes send no `FOLLOW_REQUEST_ACCEPTED`. A public author's Bite still goes
  to every follower. Either way an account that blocks the author, or that the author
  blocks, is left out, and a private author is named by display name only, as below. The
  copy is the existing `newBite` keys. This push is all an accepted follower gets in epic
  [#2144]; reading the private profile, and other updates from followed users, are a later
  epic.
- **No second push.** The follower edge an acceptance writes still fires
  `notifyUserOnNewFollower`, which stays silent because the owner is private, so the owner who
  accepted gets no `New Follower!`. A decline and a withdrawal send nothing to anybody.
- **Who is named.** Each push names the other party by display name only, a private account
  too, and says "Someone" for an account without one. A real name is never read ([#1308]).
  This is the rule the owner's list follows, decided under `Follow Request Questions` in
  [Current State - Open Questions](../current-state/open-questions.md).
- The copy is `followRequest` and `followRequestAccepted` and follows the Localization
  Contract.

## Restaurant Follower Contract

Issue [#2318] gives a restaurant's owners the one push about following a restaurant
([#2132]). Followers themselves receive nothing: no push for a new Bite at the restaurant
and none for a changed menu.

- **What.** `notifyOwnersOnRestaurantFollow`, on the create of
  `/users/{uid}/followedRestaurants/{restaurantId}`, sends `RESTAURANT_NEW_FOLLOWER`,
  carrying `restaurantId`, to every account in the restaurant's `ownerUserIds`. Staff are
  not told. An owner following their own restaurant tells nobody about it.
- **How often.** At most one push per restaurant in 24 hours. The window is claimed in a
  transaction on `/restaurantFollowerPushes/{restaurantId}`, which the rules refuse to every
  client, so two follows landing together send one push. It is claimed only when there is
  an owner to tell, so a follow of an unheld restaurant does not use up the day.
- **Who is named.** The restaurant, never the guest: owners see how many follow, never
  who. The copy is `restaurantFollower` and follows the Localization Contract.
- **Where it lands.** The business app is web-only and registers no push, so the push
  reaches an owner through the BiteTribe phone app signed in with the same account. It
  opens the restaurant's own page, `restaurant/:restaurantId` ([#2320]), which is also its
  surface: the key is `RESTAURANT_NEW_FOLLOWER:<restaurantId>`, so the next day's push
  replaces the last and opening the restaurant clears it.

## Dietary Label Dispute Contract

Issue [#2198] tells a restaurant's owners when diners dispute one of its dietary labels.

- **What.** `removeDisputedDietaryLabels`, on every write of a menu's dietary counts, sends
  `DIETARY_LABEL_DISPUTED` at a label's first dispute and `DIETARY_LABEL_REMOVED` when the
  disputes remove it, each carrying `restaurantId`, `menuItemId` and `label`, to every account
  in the restaurant's `ownerUserIds`. A label removed by its first dispute - one "I got sick"
  on a high-risk label - is announced once, as removed.
- **Who is named.** The dish and the restaurant, never the diner. The copy is
  `dietaryLabelDisputed` and `dietaryLabelRemoved` and follows the Localization Contract.
- **Where it lands.** As the follower push: the BiteTribe phone app, on the restaurant's own
  page. The key is the type, the restaurant, the dish and the label, so two labels disputed on
  one dish both stay.
- **For a Bite's creator.** Since issue [#2414] the same trigger, when diners' disputes mark
  one of a Bite's labels as disputed, sends `BITE_DIETARY_LABEL_DISPUTED` with `biteId` and
  `label` to the Bite's creator, once per label, naming the Bite and the label and never the
  diner (`RD-DC-9`). The copy is `biteDietaryLabelDisputed` and follows the Localization
  Contract. It opens the Bite, and its key is the type, the Bite and the label.

## Year Recap Contract

Issue [#2540], part of epic [#2536], tells members once that their recap is open. The recap
itself is owned by [UC - Look Back On A Year In Bites](uc-look-back-on-a-year-in-bites.md).

- **When.** `sendYearRecapNotification` runs every day at 11:00 `Europe/Zurich` in December
  and January, and follows the opening rather than a date: it sends at the first run after an
  operator opened the recap ([#2551]) that is not a Monday, because the weekly summary goes out
  then. The operator opens it only once both stores serve the build, so there is no wait after
  the opening. It asks `/meta/yearRecap` as the app does, and sends nothing while no recap is
  open.
- **Who.** Every member with a Bite in the year whose `appBuildNumber` is 106 or higher, the
  first build that can open the recap. The number is the one the account last used on any
  device, the web included, so a member whose phone is older than their last web visit can get
  a push that their phone does not route.
- **Once.** The year is claimed in a transaction on `/yearRecapPushes/{year}`, which the rules
  refuse to every client, before anything is sent. A second run sends nothing. A send that
  fails halfway is not repeated either: the rest still have the card on the home page.
- **What.** `YEAR_RECAP_READY`, carrying `year`. The copy is `yearRecap` and follows the
  Localization Contract. It is about the member's own year and promotes nothing.
- **Where it lands.** It opens the recap at `/year-recap`, which is also its surface: the key is
  `YEAR_RECAP_READY:YEAR_RECAP_READY:<year>`, so opening the recap clears it.
- **Limit.** It counts as that week's re-engagement message, of which epic [#2000] allows one a
  week. A nudge built there must leave out the recipients of this push for that week.

## Installation Contract

Issue [#1184]
made notification delivery installation-specific:

- An FCM token is a delivery address for one signed-in user and app
  installation.
- A persistent installation UUID identifies the app installation across FCM
  token rotations; it is not a hardware identifier and naturally changes after
  reinstall.
- Each installation's token has its own `enabled` delivery state.
- Disabling one installation does not affect another installation on the same
  account.
- Login, app restart, metadata refresh, and token rotation preserve a disabled
  state instead of writing `enabled: true`.
- Token rotation transfers the installation's state and removes the superseded
  token and reverse index.
- OS permission controls whether the current device may receive notifications;
  BiteTribe's token state controls whether the backend sends to that
  installation. Both states must remain visible and distinct.
- An installation's token state is manageable from any signed-in surface, not
  only from the installation itself. OS permission gates registering the
  current device, never the management of the others.
- `Settings.pushNotifications` is not part of delivery eligibility.

## MVP Classification

**[MVP]** - the Installation Contract and the Notification Navigation Contract. If any
notification ships at all, an account has to be able to stop delivery to one installation, and
a tap has to open the surface it names rather than landing on Home.

**[Secondary]** - which notifications exist: followers on a new Bite, likes, reviews and
replies, the weekly summary, the daily leaderboard, the country badge, the follow request
pushes, the year recap, and the release announcement. Each drives engagement and none is required for the app to work. The Collapse,
Localization, Release Announcement, Country Badge, Review Thread, Follow Request and Year Recap contracts are secondary
with the notifications they shape.

Not on this page: the settings surface that lists installations and switches them. That is
[UC - Configure Personal Settings](uc-configure-personal-settings.md), which owns the UI this page's delivery state feeds.

## App Store Review Area

Relevant.

- Guideline 4.5.4 forbids marketing pushes without opt-in. The year recap push ([#2540]) is about
  the member's own year and carries no promotion or offer.
- The notification permission is a user-facing OS prompt on both platforms. iOS asks through
  `UNUserNotificationCenter`; Android 13 and later require `POST_NOTIFICATIONS`, which reaches
  the app by manifest merge from `@capacitor-firebase/messaging` rather than being declared in
  the app's own manifest. The contextual prompt, and the way back from a device the user has
  muted, belong to [UC - Configure Personal Settings](uc-configure-personal-settings.md).
- The FCM token and the installation UUID are device identifiers, covered by the `device IDs`
  entry in [Implementation - Store Declarations](../implementation/store-declarations.md). An identifier introduced here would have to
  be added there.

## Supported Evidence

- `notifyFollowersOnNewBite`
- `notifyBiteCreatorOnLike`
- `notifyBiteCreatorOnReview`, which returns early for a reply
- `notifyThreadParticipantsOnReviewReply`
- `notifyUserOnNewFollower`
- `notifyOwnerOnFollowRequest`, and `notifyRequesterOfAcceptedFollowRequest` called by
  `acceptFollowRequest`
- `sendWeeklyBiteNotification`
- `sendDailyLeaderboardNotification`
- `sendYearRecapNotification`, with its day in `isYearRecapPushDue` of `shared/utils/year-recap.ts`
- `sendNewVersionNotification`, guarded by `requireAdmin` and triggered from its own
  surface in the admin app
- `notifyOnNewCountryBadge`, awarded from `enrichBiteAddressOnWrite`
- `handleSharedLinkToBite`
- `loadWeeklyBites`
- `sendLocalizedNotification` and the notification catalog in
  `apps/bite-tribe-firebase/functions/src/functions/shared/i18n`
- `buildCollapseKey` and `toSurfaceKey` in
  `apps/bite-tribe-firebase/functions/src/functions/shared/utils/notification-collapse.ts`
- `toNotificationSurface`, `isNotificationForSurface` and
  `clearNotificationsForSurface` in `libs/common/push-notifications`
- `clearNotificationsOnPageChangeToSurface$` in `ConsumerAppEffect` of `bite-tribe/consumer-store`
- `weekly-bites` route, served by `WeeklyBitesContainer` in `libs/bite-tribe/home/page`

## Related GitHub Scope

- Issue [#1244] is the Notification Navigation Contract above - a tap reliably opens its own surface, cold start or not.
- Issue [#2118] leaves out of a reply's fan-out an account whose only items in the thread are hidden or deleted, part of epic-1284.
- Issue [#1366] is the Notification Collapse Contract above - a collapse key stops notifications piling up in the OS drawer.
- Issue [#1200] is the Localization Contract above - notification copy follows the recipient's saved language.
- Issue [#1194] is the Release Announcement Contract above - an operator-fired, per-platform new-version notification.
- Issue [#1212] is the Country Badge Contract above - a profile's first Bite in a new country becomes an engagement signal.
- Issue [#1283] is the Review Thread Contract above - a reply fans out to every thread participant, not just the Bite creator. Closed. Shared with [UC - Inspect Bite Details](uc-inspect-bite-details.md), which owns the thread UI this fan-out targets.
- Issue [#1919] is the Tagged User Contract above - `BITE_TAGGED` for a user tagged in a Bite, part of epic [#1915].
- Issue [#2166] is the Follow Request Contract above - a push for a new follow request and for its acceptance, part of epic [#2144].
- Issue [#2167] sends a private author's new-Bite push to their accepted followers, in the Follow Request Contract above, part of epic [#2144].
- Issue [#2168] marks a profile's followers accepted when it turns private and accepts its requests without a push when it turns public, part of epic [#2144].
- Issue [#2198] is the Dietary Label Dispute Contract above - a restaurant's owners are told about a label's first dispute and its removal, part of epic-2193.
- Issue [#2540] is the Year Recap Contract above - one push a year that the recap is ready, part of epic [#2536].
- Issue [#2551] makes the push follow the operator's opening of the recap instead of a fixed day.
- Issue [#1184] is the Installation Contract above - notification delivery becomes per-installation rather than per-account. Closed. Shared with [UC - Configure Personal Settings](uc-configure-personal-settings.md), which owns the settings surface this delivery state feeds.

## Related Domains

- [User](../domain/user.md)
- [Bite](../domain/bite.md)

## Related Pages

- [Personas](../product/personas.md) - the audiences this page serves: the food lover and the Bite creator, whose
  engagement these signals exist to return
- [UC - Configure Personal Settings](uc-configure-personal-settings.md) - the settings surface that lists installations and
  switches delivery, and where `Settings.pushNotifications` was retired
- [UC - Inspect Bite Details](uc-inspect-bite-details.md) - the surface a tapped Bite or review-reply notification opens
- [UC - Run Operational Migrations](uc-run-operational-migrations.md) - where the release announcement is fired
- [UC - Look Back On A Year In Bites](uc-look-back-on-a-year-in-bites.md) - the recap the yearly push opens
- [UC - Use Gamification Signals](uc-use-gamification-signals.md) - the leaderboard the daily notification reports on
- [Implementation - Store Declarations](../implementation/store-declarations.md)

[#1184]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1184
[#1194]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1194
[#1200]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1200
[#1212]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1212
[#1244]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1244
[#1283]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1283
[#1366]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1366
[#1915]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1915
[#1919]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1919
[#2028]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2028
[#2031]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2031
[#2118]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2118
[#1308]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1308
[#2144]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2144
[#2166]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2166
[#2167]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2167
[#2168]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2168
[#2132]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2132
[#2318]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2318
[#2198]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2198
[#2414]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2414
[#2320]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2320
[#2000]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2000
[#2536]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2536
[#2540]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2540
[#2551]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2551
