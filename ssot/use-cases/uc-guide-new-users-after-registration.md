# UC - Guide New Users After Registration

## Status

**Level:** L1
Supported today. Delivered through [epic-850](../history/records/epic-850.md) (issue [#850] closed 17 July 2026; all nine
sub-issues complete). The blocking assistant, its seven steps, the funnel analytics and the
coach-mark sequence all ship. Onboarding is the app's first-run permission surface, which is
what makes `App Store Review Area` below the substantial section on this page.

## Goal

Someone who has just registered reaches a usable app: named, with a visibility choice made, a
currency and language set, and the two permissions the product depends on either granted or
knowingly declined. This page owns what the assistant asks, in what order, and what it does
with an answer - including a declined one.

## Actors

- **Bite Creator** - completes the assistant once, on first entry. Every account passes through
  it: an existing account without the completion flag is routed back into it rather than
  exempted.

## Flow

- User registers or logs in without the onboarding completion flag.
- Only a user document that was read and has no completion flag holds the
  gate. A read that fails (refused, offline) releases it for that navigation,
  and the next navigation reads again. A failed read is not evidence that an
  account never finished onboarding, and treating it as one sent finished
  accounts back into the assistant (issue [#1903]).
- Registration acknowledges the submit immediately and stays blocked until the assistant is on screen or a localized error is shown, because sign-up, the verification mail, and the onboarding gate are three round-trips that would otherwise look like a dropped tap (issue [#1185]).
- A blocking assistant guides the user through:
  - a unique display name (case-insensitive) with an optional profile photo
  - the public/private profile decision (private preselected, benefits of public explained)
  - default currency (mandatory) and favorite currencies (optional)
  - app language
  - location priming before the OS permission prompt, followed by the optional home city shown on the profile
  - push notification priming before the OS permission prompt
- The **Back** and **Next** step navigation stays pinned to the bottom of the
  screen, except while the on-screen keyboard is open: then it follows the step,
  so it never covers the field being typed into, and it is pinned again as soon
  as the keyboard closes. A field that would end up under the keyboard, such as
  the home city, is scrolled into view above it (issue [#1883], see
  `Keyboard Resize Rule` in [Architecture - Capacitor](../architecture/capacitor.md)).
- Onboarding is the primary first-run permission surface. Permission prompts
  may also follow an explicit later setup or recovery action, such as **Receive
  notifications on this device** in Settings; they never appear cold from
  login, startup, or passive loading.
- A notification grant registers the current installation and token. Denial is
  accepted without saving an account-level notification preference;
  `Settings.pushNotifications` is retired by issue [#1184].
- Every permission step reads the live OS state when the assistant starts and
  skips its question where the permission is already granted. The assistant does
  not ask what the platform has already answered, and no stored account flag may
  gate that: the grant is a fact about this installation, while
  `settings.location` is what a user once chose on some install (issue [#1412],
  the assistant's half of [#1386]). A denial still leaves the choice on screen,
  because the step is where a user who changed their mind gets back to it.
- The home city is the `PublicUser.city` the profile header displays next to the
  display name. It shares the location step because it is the same question in
  the user's mind, while the copy keeps it apart from the device position: one
  is a place the user identifies with, the other is where the phone happens to
  be. It is entered by hand at city granularity, without reverse-geocoding the
  device position, so the region misreading in issue [#1262] is not repeated
  (issue [#1271]).
- The home city is optional and never gates the step. Leaving it empty is a
  decline, and the profile renders no location line at all rather than a
  missing-data placeholder (issue [#1270]). The step states who can see the field,
  based on the public or private choice made two steps earlier, because it is
  displayed publicly and carries a privacy weight that currency and language do
  not.
- The finish step offers a few people to follow (issue [#1708]). It stays optional and
  never holds Finish back; who is offered, and why, is `Follow Suggestions` in
  [UC - Manage Profile And Social Graph](uc-manage-profile-and-social-graph.md).
- For a member with no Bite yet, the finish step is also the first-Bite prompt
  (issue [#2496]). It asks for a first Bite instead of listing what the app
  offers, and **Share my first Bite** sits above **Back** and **Explore first**.
  Both complete onboarding the same way; Share then opens Create Bite, and
  Explore enters the app as Finish does. A member who has already posted, such
  as an existing account sent through a later onboarding release, keeps the
  plain Finish. Between 30 November and 13 December 2026, 13 of 15 new members
  never opened Create Bite, and the assistant ended without asking them to.
- Completion is marked on the user profile; the assistant never shows again.
- Arriving is celebrated: once the completion write succeeds, `finish()` celebrates
  `onboarding-finished` - a short confetti burst and `Welcome to the tribe!` - and
  enters the app without waiting for it. The burst is drawn on the document body, so it
  keeps playing across the root navigation to Home, to the shared Bite the user came
  in through, or to Create Bite from the first-Bite prompt. A failed write keeps the user on the finish step and celebrates nothing.
  See GitHub issue [#1798] and the Celebration Rule in
  [Implementation - Ionic Patterns](../implementation/ionic-patterns.md).
- After the assistant, must-dismiss coach marks teach the essential features on first visit: home feed, home menu, home feed controls, create-Bite button, Bite details, map, bucket lists, bucket list swipe, leaderboard.
- The home menu mark introduces the header menu as the route to the profile, bucket lists, leaderboard, gallery, marketplace, and settings.
- The home feed controls mark explains Search and Bitemap, and distinguishes Distance (closest Bites) from Date (newest Bites from anywhere).
- The Bite details introduction explains creator attribution for public profiles, distance from the user's current position, and preferred-currency pricing after the Bite has loaded.
- The next Bite details mark highlights sharing through the device share sheet, including WhatsApp when available.
- The Bite details navigation mark then highlights opening directions to the Bite's place in the platform navigation experience.
- The Bite details bucket-list mark finishes the sequence by highlighting how to save a Bite to an existing or new bucket list.
- The bucket list swipe mark (issue [#812]) teaches the swipe-to-tick gesture inside a bucket list. It is anchored to the first Bite of the list and stays back while the list is empty, because there is nothing to swipe yet.
- The assistant reports its own funnel. `onboarding_assistant_started` is logged when it
  opens, `onboarding_step_completed` as each step is finished, and
  `onboarding_assistant_completed` at the end (issue [#1017]). The first-Bite prompt adds
  `first_bite_prompt_shown`, `first_bite_prompt_accepted` and
  `first_bite_prompt_skipped` (issue [#2496]). These are app-interaction
  events, declared with the rest in [Implementation - Store Declarations](../implementation/store-declarations.md).

## Follow-Up Mail Contract

Registration is where a new user arrives; the follow-up mail is the one reason
BiteTribe gives them to come back the next day (issue [#1707]). D1 retention was
5% when it was specified: new users liked what they saw and had nothing that
brought them back.

- **Trigger.** `sendNewUserFollowUps` runs daily at 18:00 Europe/Zurich and reads
  the profiles whose `createdAtTimestamp` lies 24 to 49 hours before the run. The
  window is an hour wider than a day, so a late scheduler leaves no gap between
  two runs; the claim below absorbs the overlap.
- **Channel.** Email only. A push would open whichever app build the device has,
  and routing its tap would need an app release; a mail link opens the web app,
  which already serves every page the mail points at. It also keeps one journey
  for every new user, whether they signed up on a phone or the web.
- **Who gets it.** A verified email address on an enabled account with a sign-in
  provider, which Firebase Auth decides, and no opt-out of product mail.
  Anonymous table guests have no profile and are never read. Everyone else gets
  nothing.
- **Exactly once.** `newUserFollowUps/{uid}` is created with `create`, which fails
  when it exists, before the mail is sent, and ends as `sent` or `failed`. A
  failed send is not retried: the claim-before-send order chooses silence over
  a second mail, the same choice the visit reminder makes.
- **Content.** Fixed, not ranked: three Bites and three people, chosen by hand in
  `config/newUserFollowUp` (`biteIds`, `userIds`) from the Firebase console, the
  same for every recipient and in the recipient's `settings/{uid}.language`. A
  pick is dropped at send time when its Bite is gone or its profile is not
  public, and a recipient is never suggested to themselves. While no pick
  resolves, a run sends nothing and claims nobody, so accounts are not burnt on
  an empty mail - there is no separate on switch.
- **Monitor copy.** Every uid in `config/newUserFollowUp.monitorUids` (at most
  five) gets the mail after every run, rendered from the full picks, with the
  run's counts in an English subject such as
  `[Follow-up monitor] 2 sent, 1 skipped, 0 failed of 3 - ...`. A run whose
  picks resolve to nothing sends the monitor an alert instead. The copy ignores
  the claim and the product-mail opt-out, and a failed copy never fails the
  run. A day without it means the job did not run. The uids live in the config
  document rather than in code, so the operator can change them without a
  deploy.
- **Opt-out.** The footer and an RFC 8058 `List-Unsubscribe` header both point at
  `https://bitetribe.app/unsubscribe/{token}`, rewritten to
  `handleEmailUnsubscribe`. The token is random and maps to the account in
  `emailOptOuts`; a uid in the link would let anybody opt anybody out. A GET only
  shows a confirmation, because mail scanners open every link; the POST sets
  `settings/{uid}.productEmails` to `false`. That setting covers every
  non-transactional mail - verification mail and a guest's visit summary ignore
  it. The consent decision itself stays with issue [#989].
- **Measurement.** Every link carries
  `utm_source=bitetribe&utm_medium=email&utm_campaign=new_user_follow_up`, which
  the web app's GA4 tag attributes to the session with no app code. Sends are
  counted from the `status` of `newUserFollowUps` and the run's log summary,
  not from a GA4 event: the functions have no GA4 transport. The effect is read
  as D1 and D7 from `retention-cohorts` for the cohorts before and after the
  release.
- **Deletion.** Account deletion removes the claim and every opt-out token the
  account was issued; see [UC - Use Account And Legal Flows](uc-use-account-and-legal-flows.md).

## Day-7 Mail Contract

The day-1 mail brings new users back the next day; nothing did after that. The
day-7 mail is one more reason, sent only to the ones who drifted off after day 1
(issue [#1874]). D1 was 20.8% and D7 10% when it was specified, from the
2026-11-03 analytics check on [#914].

- **Trigger.** `sendNewUserWeekFollowUps` runs daily at 18:00 Europe/Zurich, the
  same slot as the day-1 mail, and reads the profiles whose `createdAtTimestamp`
  falls on the Zurich calendar day seven days before the run. It is a calendar
  day, not 6 to 7 times 24 hours, because the digest counts D7 as active on the
  seventh calendar day: with a rolling window a morning sign-up would be mailed
  on day 6, and a return that evening would count for nothing. A late scheduler
  reads the same day, and the claim stops a second run from sending twice.
- **Channel.** Email only, for the reason the day-1 mail gives.
- **Who gets it.** The day-1 audience - a verified address on an enabled account
  with a sign-in provider, and no opt-out of product mail - minus anyone who came
  back. Coming back is being seen from the start of day 2 (Zurich midnight two
  days after sign-up) on: the profile's `lastSeenTimestamp`, which the app writes
  at most once a day, or Firebase Auth's `lastRefreshTime`, which moves while a
  session is open. A visit on day 1 does not count, because day 1 is what the
  day-1 mail asks for.
- **Exactly once.** `newUserWeekFollowUps/{uid}`, created before the send and
  ending as `sent` or `failed`, exactly as `newUserFollowUps` is for day 1.
- **Content.** Up to three listable Bites that the recipient's followed accounts
  posted in the last seven days, newest first, each with the poster's display
  name. A followed account that is not public is left out: the mail is read
  outside the app. The places left are filled from a hand-picked list in
  `config/newUserWeekFollowUp.biteIds` (at most ten), leaving out the Bites the
  day-1 mail's `config/newUserFollowUp.biteIds` names, the recipient's own
  Bites, and any Bite that is gone or not listable. A recipient with nothing to
  show is skipped without a claim. The mail is in the recipient's language; its
  open and unsubscribe labels are the day-1 mail's.
- **Monitor copy.** As for day 1, through
  `config/newUserWeekFollowUp.monitorUids`: the mail a recipient who follows
  nobody would get, with the run's counts in a
  `[Week follow-up monitor] ...` subject, or an alert when the fallback resolves
  to nothing, because then such a recipient gets no mail at all.
- **Opt-out.** The same token, endpoint and `productEmails` setting as the day-1
  mail.
- **Measurement.** Every link carries
  `utm_source=bitetribe&utm_medium=email&utm_campaign=new_user_week_follow_up`.
  Click-through - sessions with that campaign over the `sent` records - is the
  fast signal. The outcome is D7 from `retention-cohorts` for the four weeks of
  cohorts after the release against the four before; about 20 users a week
  reach day 7, so it reads as a direction rather than a result.
- **Deletion.** Account deletion removes `newUserWeekFollowUps/{uid}` with the
  day-1 claim.

## Day-30 Mail Contract

After day 7 nothing reached a new user, and D30 had no lever. The day-30 mail
is the day-7 mail a month in (issue [#1894]): the same run, layout, opt-out and
monitor copy, and only these differences.

- **Trigger.** `sendNewUserMonthFollowUps` runs daily at 18:00 Europe/Zurich and
  reads the profiles created on the Zurich calendar day thirty days before the
  run - the day `retention-cohorts` counts as D30.
- **Who gets it.** The day-7 audience rules, except what counts as active: an
  account seen from the start of day 23 (Zurich midnight seven days before the
  run) on is left alone. The question is whether the account is active now, not
  whether it ever came back, so one that returned after the day-7 mail and
  drifted off again still gets this one.
- **Exactly once.** `newUserMonthFollowUps/{uid}`, `sent` or `failed`.
- **Content.** Up to three listable Bites the recipient's followed public
  accounts posted in the last thirty days, newest first. The fallback is
  `config/newUserMonthFollowUp.biteIds` (at most ten), leaving out every Bite the
  day-1 and day-7 configs name, so no fallback pick is shown twice.
- **Monitor copy.** Through `config/newUserMonthFollowUp.monitorUids`, under a
  `[Month follow-up monitor] ...` subject.
- **Measurement.** Every link carries
  `utm_campaign=new_user_month_follow_up`. Click-through over the `sent` records
  is the fast signal; the outcome is D30 from `retention-cohorts`, which stays
  out of the digest until the export has matured D30 cohorts.
- **Deletion.** Account deletion removes `newUserMonthFollowUps/{uid}` with the
  other claims.

## MVP Classification

**[MVP]** - the blocking assistant and its steps: the unique display name, the public/private
choice, currency, language, and the priming in front of each OS permission prompt. No account
reaches the app without completing it, so it is on the path of every first session.

**[Secondary]** - the coach-mark sequence and the funnel analytics. Both ship; neither is
required for a first release, and the coach marks are ten must-dismiss interruptions that the
product could tune afterwards.

## App Store Review Area

Relevant, and more of it is exercised here than anywhere else: this is the app's first-run
permission surface, so the purpose strings are read here before any other screen shows them.

- The steps are backed by `NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription` and
  `NSLocationWhenInUseUsageDescription`, which are the only purpose strings `Info.plist`
  declares. Each one has a native request behind it: `Camera.requestPermissions()` asks for
  the camera and read-write photo access, and `@capacitor/geolocation` asks for when-in-use
  location only. [#1607] removed `NSLocationAlwaysAndWhenInUseUsageDescription` and
  `NSPhotoLibraryAddUsageDescription`, because nothing requests always-on location and
  nothing adds to the photo library (`saveToGallery` is never set, and sharing sends text and
  a URL, not an image). A new purpose string belongs in `Info.plist` and every
  `InfoPlist.strings` only together with the code path that requests it.
- Android reaches the gallery through the system Photo Picker ([#1394]), which needs no storage
  permission, and `POST_NOTIFICATIONS` arrives by manifest merge from
  `@capacitor-firebase/messaging` rather than being declared in the app's own manifest.
- The priming rule is the review-facing one: a prompt follows an explicit step or a later
  recovery action and never appears cold from login, startup or passive loading. A reviewer
  sees each prompt in the context that explains it.
- The data these steps collect is declared in [Implementation - Store Declarations](../implementation/store-declarations.md).

## Supported Evidence

- `libs/bite-tribe/onboarding/{page,guards,data-access}`.
- The step components: `identity-step`, `photos-step`, `visibility-step`, `currency-step`,
  `language-step`, `location-step`, `notification-step`, `finish-step`.
- `onboardingCompletedAt` and `onboardingCompletedAtTimestamp` on the user profile, written by
  `completeOnboarding`.
- `AnalyticsEvent.OnboardingAssistantStarted`, `OnboardingStepCompleted` and
  `OnboardingAssistantCompleted`, logged from `OnboardingService`, with
  `FirstBitePromptShown`, `FirstBitePromptAccepted` and `FirstBitePromptSkipped`
  for the first-Bite prompt.
- The follow-up mail: `users/send-new-user-follow-ups.ts`,
  `users/new-user-follow-up-picks.ts`, `users/new-user-follow-up-email.ts`,
  `users/email-opt-out.ts` and `users/handle-email-unsubscribe.ts` in
  `apps/bite-tribe-firebase/functions`, with the `newUserFollowUp.*` and
  `emailUnsubscribe.*` keys of the backend catalog.
- The day-7 mail: `users/send-new-user-week-follow-ups.ts`,
  `users/new-user-week-follow-up-picks.ts` and
  `users/new-user-week-follow-up-email.ts`, with the `newUserWeekFollowUp.*`
  keys of the backend catalog.
- The day-30 mail: `users/send-new-user-month-follow-ups.ts`, running through
  `users/send-lapsed-new-user-follow-ups.ts` with the day-7 mail, with the
  `newUserMonthFollowUp.*` keys of the backend catalog.

## Related GitHub Scope

- Epic [#850] (supersedes closed [#841])
- Issues [#1011], [#1012], [#1013], [#1014], [#1015], [#1023], [#1016], [#1017]
- Issue [#1271] (home city collected in the location step), with [#1270] for the
  profile display of the same field
- Issue [#1412] (the location step reads the live OS grant), following [#1394] for
  the photos step and [#1184] for notifications
- Issue [#1707] (the follow-up mail the day after sign-up), with the consent
  decision in [#989]
- Issue [#1708] (people to follow on the finish step)
- Issue [#2496] (the finish step asks a member with no Bite for a first one),
  building on [#2382]
- Issue [#1874] (the day-7 mail to new users who did not come back), part of
  epic [#907], from the analytics check on [#914]
- Issue [#1894] (the day-30 mail to new users who are not active), part of epic
  [#907]
- Issue [#1798] (finishing onboarding is celebrated), part of epic [#1741]
- Issue [#1883] (the step navigation no longer covers a focused input while the
  keyboard is open, and a field low on a step is scrolled into view)
- Issue [#1903] (a failed read of the completion state no longer routes a
  finished account into the assistant)

## Related Domains

- [User](../domain/user.md)
- [Bite](../domain/bite.md)

## Related Pages

- [Personas](../product/personas.md) - the audiences the `Actors` mapping displaced: the new user, the existing user
  without a completed onboarding, and the privacy-conscious participant
- [UC - Manage Profile And Social Graph](uc-manage-profile-and-social-graph.md) - the display name, photo and visibility this step
  collects, and where the home city is rendered
- [UC - Configure Personal Settings](uc-configure-personal-settings.md) - where currency, language and notification delivery are
  changed afterwards
- [UC - Receive App Notifications And Engagement Updates](uc-receive-app-notifications-and-engagement-updates.md) - the installation the notification
  grant registers
- [UC - Create And Maintain Personal Bites](uc-create-and-maintain-personal-bites.md) - where the camera and photo permissions are then
  used
- [Implementation - Store Declarations](../implementation/store-declarations.md)
- [epic-850](../history/records/epic-850.md)

[#812]: https://github.com/muhammedgaygisiz/travellers-apps/issues/812
[#841]: https://github.com/muhammedgaygisiz/travellers-apps/issues/841
[#850]: https://github.com/muhammedgaygisiz/travellers-apps/issues/850
[#1011]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1011
[#1012]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1012
[#1013]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1013
[#1014]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1014
[#1015]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1015
[#989]: https://github.com/muhammedgaygisiz/travellers-apps/issues/989
[#1016]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1016
[#1017]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1017
[#1023]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1023
[#1184]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1184
[#1185]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1185
[#1262]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1262
[#1270]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1270
[#1271]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1271
[#1386]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1386
[#1394]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1394
[#1412]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1412
[#1607]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1607
[#1707]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1707
[#1708]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1708
[#1741]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1741
[#1798]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1798
[#907]: https://github.com/muhammedgaygisiz/travellers-apps/issues/907
[#914]: https://github.com/muhammedgaygisiz/travellers-apps/issues/914
[#1874]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1874
[#1883]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1883
[#1894]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1894
[#1903]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1903
[#2382]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2382
[#2496]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2496
