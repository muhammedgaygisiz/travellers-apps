# User

## Purpose

A User represents a person or creator participating in BiteTribe.

Users are the trust layer around Bites. They create Bites, follow each other, save food experiences, rate BiteTrails, and provide the social context that helps other people decide what to eat.

## Why It Exists

The goal of a User is to answer:

> Who shared this food experience, and can I trust their context?

A Bite without creator context is weaker because BiteTribe depends on human food experiences, not anonymous listings.

## Business Rules

- A User can create many Bites.
- A User can have a public or private profile.
- A public profile is visible to other BiteTribe users inside the app. It is not
  a shareable link: profiles have no share action and no deep link, by design.
  Sharing is a [Bite](bite.md) capability. See [issue-1190](../history/records/issue-1190.md).
- A private profile is readable by its owner alone. Other accounts receive nothing of
  it and render it as anonymous; switching visibility takes effect with the save. See
  the `Profile Visibility Contract` in
  [UC - Manage Profile And Social Graph](../use-cases/uc-manage-profile-and-social-graph.md).
- A User can follow and be followed by other users.
- A User can block another User, and lift that block. A block is the blocker's personal
  boundary, invisible to the blocked account, and distinct from the Operator's block that
  disables an account for everybody. Its behaviour is in
  [UC - Manage Profile And Social Graph](../use-cases/uc-manage-profile-and-social-graph.md).
- A User can report another User's profile to the Operator, once per profile. The reported
  account is never told who reported it. Its behaviour is in
  [UC - Manage Profile And Social Graph](../use-cases/uc-manage-profile-and-social-graph.md),
  and the Operator's queue for it in
  [UC - Operate BiteTribe In The Admin App](../use-cases/uc-operate-bitetribe-in-the-admin-app.md).
- A User can save Bites to bucket lists.
- A User can save a BiteTrail as a bucket list.
- A User can like and review Bites.
- A User can rate a BiteTrail once.
- Public profile quality affects trust in Bites and BiteTrails.
- Email/password users should verify their email address; linked Google or Apple provider accounts are treated as trusted for this lifecycle.

## Required Data

Current profile model fields:

| Field        | Current name in code | Description                                                                                                              |
| ------------ | -------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| User id      | `userId`             | Auth/user identifier and profile document id.                                                                            |
| Display name | `displayName`        | Public display identity.                                                                                                 |
| Email        | `email`              | Account email, also used in search.                                                                                      |
| Photo        | `photoUrl`           | Profile image URL, written only by `setUserPhotoUrlOnUpload` once the image check passed it ([#2140]); empty until then. |

## Optional Data

- `fullName`
- `pronouns` - free text, at most 40 characters, absent rather than empty. What it is
  and who sees it is in [UC - Manage Profile And Social Graph](../use-cases/uc-manage-profile-and-social-graph.md) ([#1826]).
- `city`
- `about`
- `public`
- `photoStatus` (`pending`, `uploaded`, `failed` or `refused`) and `photoUploadStartedAtTimestamp` - where a newly chosen profile photo stands while `photoUrl` still holds the previous one. `refused` means the image check refused the new photo, which was deleted; `photoRefusalCategory` then names why. Only the finalize trigger writes `uploaded`, `refused` and the category; the device writes `pending` and `failed`. A photo whose check could not run stays `pending` with `imageCheckAttempts`, `imageCheckNextAt` and `imageCheckPath`, written by the backend alone, until `recheckPendingImages` publishes it, refuses it, or writes `failed` after the last attempt ([#2142]). A photo stored before the image check and refused by the `image-moderation-backfill` migration is `refused` too, with `photoUrl` emptied, since it was the one shown ([#2143]). See the Profile Photo Upload Contract in [UC - Manage Profile And Social Graph](../use-cases/uc-manage-profile-and-social-graph.md) ([#1953], [#2140]).
- `biteCount`
- `countryCodes`
- `postingStreak` - `{ weeks, lastPostingWeek }`, the weekly posting streak, backend-owned. What it counts, and that only its owner sees it, is in [UC - Use Gamification Signals](../use-cases/uc-use-gamification-signals.md) ([#2146], [#2148]).
- `subscriptionTier`
- `createdAt`
- `createdAtTimestamp`
- `updatedAt`
- `updatedAtTimestamp`
- `lastSeen`
- `lastSeenTimestamp`
- `appVersion`
- `appBuildNumber`
- `emailVerified`
- `emailVerificationRequired`
- `emailVerificationProvider`
- `emailVerificationReminderCount`
- `emailVerificationLastSentAt`
- `emailVerificationLastSentAtTimestamp`
- `emailVerificationManualLastSentAt`
- `emailVerificationManualLastSentAtTimestamp`
- `onboardingCompletedAt`
- `onboardingCompletedAtTimestamp`
- `onboardingVersion`

## Relationships

```text
User
|-- Bites (creator)
|-- Bucket Lists
|-- Likes
|-- Reviews
|-- Followers
|-- Following
|-- Blocked accounts
|-- BiteTrails (owner or curator)
|-- BiteTrail ratings
```

## Lifecycle

```text
Authenticated
|
Profile created
|
Public/private profile chosen
|
Profile maintained
|
Creates or discovers Bites
|
Follows, likes, reviews, saves, or curates
|
Last seen and contribution signals updated
|
Account deleted (profile removed, Bites survive without an author)
```

Current implementation notes:

- A public user document is stored in `/users/{userId}`.
- `saveUser` initializes profile data from the authenticated user.
- Profile images can be uploaded and mirrored into Firebase-backed URLs.
- `updateLastSeen` remains available as the legacy backend callable for older app versions.
- `updateUserMetadata` records the latest activity timestamp plus reported app version/build number for current app versions.
- Email verification metadata is stored on the public user document so the app can show non-blocking prompts and other users can see whether the profile email is verified.
- Email verification reminders are only required for email/password accounts without a trusted linked provider.
- The shared public test account `public_test_user@test.com` is exempt: it never requires verification, so it gets neither the in-app prompt nor the reminder mail, and the manual resend refuses it ([#2079]). The exempt list lives in `email-verification-utils.ts`.
- Onboarding completion is stored on the public user document (`onboardingCompletedAt`, `onboardingCompletedAtTimestamp`, `onboardingVersion`). The absence of the flag routes an authenticated user into the blocking onboarding assistant; the finish step writes it. `onboardingVersion` leaves room for future re-onboarding.
- An auth-scoped entry gate (`onboardingGuard`) redirects users without the completion flag to the onboarding route and blocks every other authenticated route until completion; `onboardingCompletedGuard` keeps completed users out of the route. See [epic-850](../history/records/epic-850.md).
- Display names are unique, enforced case-insensitively (normalized by trim + lowercase; original casing preserved for display). A claim document `/displayNames/{normalizedDisplayName}` is written transactionally by the `claimDisplayName` callable so two users cannot take the same normalized name concurrently; renaming releases the old claim and takes the new one in the same transaction and keeps `/users/{uid}.displayName` plus `normalizedDisplayName` in sync. `checkDisplayNameAvailability` is a read-only advisory check. The profile edit flow claims the name before saving and shows a localized error when it is taken. Users who registered before claims existed have none; both checks also scan `/users`, so their name is protected anyway, and onboarding claims it when they next return. There is deliberately no backfill - see [UC - Run Operational Migrations](../use-cases/uc-run-operational-migrations.md). See [epic-850](../history/records/epic-850.md).
- `subscriptionTier` is currently written as `1` by `createUserOnAuthCreate` for every new account and is only read for display in the profile and settings pages. Nothing enforces it, and `firestore.rules` still allows any authenticated user to write any document, so it is not a trustworthy access signal today. [epic-1122][#1122] makes the entitlement server-owned and turns this field into a backend-written display mirror. See [Subscription](subscription.md).
- Follow relationships are stored under `/users/{targetUserId}/followers/{currentUserId}` and `/users/{currentUserId}/following/{targetUserId}`. A client writes both edges itself only onto a public profile: the rules refuse creating or rewriting either edge onto a private one, whose edges only `acceptFollowRequest` writes, and let the follower delete their own edges onto either ([#2164]).
- A request to follow a private profile is one top-level document, `/followRequests/{ownerUid}_{requesterUid}`, holding `ownerUid`, `requesterUid` and `createdAt` ([#2163], epic [#2144]). It sits outside both follow subcollections, so no reader of `followers` or `following` takes it for a follow and the four follow-count triggers never count it. Only callables write it: `requestFollow` creates it and refuses the caller's own uid, an account that does not exist, a public profile, a pair where either account blocks the other, and a pair that already follows, and answers `requested: false` for a duplicate; `withdrawFollowRequest` deletes the caller's own; `acceptFollowRequest` and `declineFollowRequest` act only on a request addressed to the caller. Accepting deletes the request and writes both follow edges in one transaction, each carrying `acceptedAt` beside `createdAt`, `followerUid` and `followedUid`. `acceptedAt` marks a follower a private owner approved, and a client-written edge never has it; `notifyFollowersOnNewBite` sends a private author's new Bite only to followers whose edge carries it ([#2167]). A change of `public` is acted on by `applyFollowVisibilityOnUserUpdate` ([#2168]): turning private stamps `acceptedAt` on both edges of every follower that lacks it, and turning public accepts every request addressed to the profile as `acceptFollowRequest` does, without its push. The `follower-acceptance` migration stamps the followers of every profile that was already private. The rules let either party `get` a request by its id, so the requester can read one that does not exist, and `list` the ones whose `ownerUid` or `requesterUid` is theirs, and let no client write one. `blockUser` deletes a request in either direction, and `deleteOwnAccount` deletes every one the account sent or received. The follow button of a private profile sends and withdraws a request through the first two callables and reads `Requested` while one is pending ([#2164]). The owner counts their pending requests with a count query on `ownerUid`, and reads them through `listFollowRequests`, which answers the caller's requests newest first with each requester's display name, and photo only for a public requester, and leaves out an account the owner blocks ([#2165]).
- User blocks are a mirrored edge like the follow relation, stored under `/users/{blockerId}/blocked/{blockedId}` and `/users/{blockedId}/blockedBy/{blockerId}` ([#1609]). Only the `blockUser` and `unblockUser` callables write them: blocking also deletes the follow edges in both directions, and the tagged users between the two accounts on each other's Bites ([#1916]), and the blocked account's `following` entry for the blocker is not one any client may delete. The rules let the blocker read their own `blocked` list and nobody read `blockedBy`, which exists so the deletion cascade can find the edges an account appears on. The feed, weekly, search and user-search callables drop blocked authors server-side, and the consumer app filters the same set out of everything it already holds - the store, the weekly Bites, the follower lists and search results on screen - so a block applies at once. Search Bites carry their author's `userId` for that reason.
- A member's timeline, `/users/{uid}/timeline/{biteId}`, holds one entry per Bite of every account they follow and receive Bites from: `biteId`, `authorUid`, the Bite's `createdAt` and `createdAtTimestamp`, and its `latitude`, `longitude`, `geohash` and `city` where it has them ([#2385], epic [#2384]). Who receives a Bite is one rule, `receivesBitesOf` in `functions/users/bite-receivers.ts`, which the new-Bite push reads too: every follower of a public author, a private author's followers only through an edge with `acceptedAt`, minus every pair blocked either way. Triggers keep it: `keepTimelinesOnBiteWrite` fans a Bite out when it becomes listable, removes its entries when it is deleted, stops being listable or loses its author, and updates their position when it moves; `backfillTimelineOnFollow` writes the author's 20 most recent listable Bites when a `followers` edge is created, by a one-tap follow or `acceptFollowRequest`; `pruneTimelineOnUnfollow` removes the author's entries when the edge goes. `blockUser` removes each account's entries from the other's timeline, and `deleteOwnAccount` deletes the account's timeline and its entries in every other. The member reads their own timeline, and no client creates or removes an entry. The `Your tribe` page is its reader ([#2387]): it joins each entry to its Bite and leaves out, at read time, an entry whose Bite is gone or no longer listable, or whose author the member no longer follows, so neither waits on the trigger that removes the entry. Follows made before the timeline existed are filled once by the `timeline-backfill` migration ([#2386]), through the same receiving rule and writer as `backfillTimelineOnFollow`; see [UC - Run Operational Migrations](../use-cases/uc-run-operational-migrations.md). The tribe slot on home is its other reader ([#2388], [#2470]), through the same join, and the one writer a member has on their timeline: `viewedAt`, the server time the member opened that Bite's detail page, on an entry that already exists. The rules let the member update that one field of their own entries and nothing else, and refuse a client creating or deleting an entry; the triggers merge when they rewrite an entry, so `viewedAt` survives a move or a back-fill. A timeline Bite under 24 hours old without `viewedAt` is in the slot's rail.
- A profile report is one document per reporter per reported account, `/userReports/{reportedUid}_{reporterUid}`, holding both uids, the reason, `status` (`open` or `dismissed`) and when it was filed ([#1829]). Only `reportUser` writes it, through the Admin SDK: the name is the duplicate check, a `create` that Firestore refuses on an existing document, so a second report from the same account is refused even after the Operator closed the first. The rules let an Operator read the collection and nobody write it, so neither the reported account nor the reporter can read a report. `listUserReports` and `dismissUserReports` are the Operator's reads and writes; listing a user's newest Bites for the queue uses the `bites` composite index on `userId` and `createdAtTimestamp`. The reasons are a fixed list repeated in `libs/bite-tribe-common/model/src/lib/user-report.ts` and `functions/users/user-report.ts`, which change together.
- A User can delete their own account from the app. `deleteOwnAccount` removes the public user document, its follow and push-token subcollections, the mirrored follow edge on other users, both sides of every block it placed or received, every follow request it sent or received ([#2163]), the display-name claim, settings, reviews (one somebody else answered stays as a tombstone without its text, name or uid, [#2116]), likes, the photo positions kept privately under its own Bites ([#1290]), bucket lists, BiteTrail ratings and profile images, then deletes the Firebase Auth account last. Bites are kept with `userId` removed so the shared content graph survives, and a Bite without a `userId` renders like a private user's Bite. The full per-category contract is in [UC - Use Account And Legal Flows](../use-cases/uc-use-account-and-legal-flows.md); the reasoning is in [issue-1182](../history/records/issue-1182.md).
- A member's dietary choices live on the private `settings/{uid}`, never on `/users/{uid}`, as `dietaryChoices` with `dietaryConsentAt` beside any religion or health choice ([#2196]). Only the account reads them, and the rules refuse a sensitive choice without consent. See [UC - Find Dishes That Fit A Dietary Choice](../use-cases/uc-find-dishes-that-fit-a-dietary-choice.md).
- Bite count and country-code aggregates support leaderboard rank, profile contribution display, and profile badges.
- There is no organisation or restaurant profile type. `isOrganisation` and `isRestaurant` were declared on `PublicUser` but never written by any client, callable, or migration - only by hand onto a few seeded emulator documents - so no account could ever become one from inside the app. `isOrganisation` nevertheless changed the profile page (Bite Trails instead of Bites, no subscription badge, no follow or edit action, no visibility status) and drove the business dashboard's Organisations list, and `isRestaurant` was read by nothing at all. Both are removed, along with the `organisationId` field the business app queried without ever declaring it. Business capability is planned as an additional role on a normal user instead. See [UC - Own And Claim Restaurants](../use-cases/uc-own-and-claim-restaurants.md) and [issue-1371](../history/records/issue-1371.md).

## Permissions

- Guest
  - Guest behavior is not the main authenticated app flow today.
- Registered user
  - Create and update own profile.
  - Choose public/private profile state.
  - Follow and unfollow users.
  - Create Bites.
  - Like, review, and save food experiences.
  - Create bucket lists and save BiteTrails.
- Admin
  - Moderation and user administration are future or operational capabilities, not clearly modeled in the current User domain code.

## Use Cases

Supported today:

- Create public/private user profile.
- Edit profile.
- Upload profile image.
- View own profile.
- View public profile.
- Follow and unfollow users.
- View followers and following.
- Block and unblock another user.
- State optional pronouns on the profile.
- Search users by display name, full name, or email.
- Update last seen.
- Track latest reported app version and build number.
- Show and resend email verification prompts for eligible email/password accounts.
- Show bite count in leaderboard.
- Show contribution badges on profile.
- Receive ranking-change notifications.

  Related future or expanding use cases:

- Onboarding assistant.
- Better privacy guidance.
- Restaurant ownership through an additional role on a normal user.
- Creator credibility and badges.

## Related Epics

- Onboarding assistant
- Search
- Marketplace
- BiteTrail gamification
- BiteTrail packages
- [epic-1122][#1122] entitlement foundation and Pro gating

## Technical Implementation

Firestore:

```text
/users/{userId}
/users/{userId}/followers/{followerUserId}
/users/{userId}/following/{followedUserId}
/users/{userId}/blocked/{blockedUserId}
/users/{userId}/blockedBy/{blockerUserId}
/users/{userId}/timeline/{biteId}
/followRequests/{ownerUserId}_{requesterUserId}
/userReports/{reportedUserId}_{reporterUserId}
/displayNames/{normalizedDisplayName}
/biteTrails/{biteTrailId}/ratings/{userId}
```

Frontend and shared model:

```text
libs/bite-tribe-common/model/src/lib/public-user.ts
libs/bite-tribe-common/model/src/lib/follow-request.ts
libs/bite-tribe-common/model/src/lib/user.ts
libs/bite-tribe/api/src/lib/profile-api.service.ts
libs/bite-tribe/profile/page
libs/bite-tribe/followers/page
libs/bite-tribe/follow-suggestions/data-access
libs/bite-tribe/follow-suggestions/ui
libs/bite-tribe-common/model/src/lib/tribe-slot.ts
libs/bite-tribe/store/src/lib/tribe-slot
libs/bite-tribe/tribe-slot/ui
libs/bite-tribe/store/src/lib/app
```

Cloud Functions:

```text
createUserOnAuthCreate
deleteOwnAccount
blockUser
unblockUser
requestFollow
withdrawFollowRequest
acceptFollowRequest
declineFollowRequest
listFollowRequests
reportUser
listUserReports
dismissUserReports
claimDisplayName
checkDisplayNameAvailability
countUsers
syncDisplayNameCopiesOnUserUpdate
updateLastSeen
updateUserMetadata
syncEmailVerificationStatus
resendEmailVerification
sendEmailVerificationReminders
sendNewUserFollowUps
sendNewUserWeekFollowUps
sendNewUserMonthFollowUps
handleEmailUnsubscribe
searchUsers
suggestPeopleToFollow
loadLeaderboard
incrementBiteCountOnBiteCreate
resyncBiteCounts
sendDailyLeaderboardNotification
notifyUserOnNewFollower
```

Storage:

```text
images/users/{userId}/{filename}
```

## Current Limitations

- There is no profile type. Every User is an individual profile; business capability is planned as an additional role on a normal user rather than a separate kind of profile. See [UC - Own And Claim Restaurants](../use-cases/uc-own-and-claim-restaurants.md).
- Public/private visibility needs clearer user-facing guidance.
- Admin moderation is not clearly modeled.
- Profile trust and creator credibility are mostly implicit.
- Onboarding after registration is not complete.

## Future Ideas

- Guided onboarding for username, public profile, currency, and first actions.
- Creator profile completeness score.
- Creator badges.
- Clearer public/private profile controls.
- Better trust signals for search and Bite ranking.

## Sources Used

- [Mission](../product/mission.md)
- [Principles](../product/principles.md)
- [Glossary](../product/glossary.md)
- Use Cases section in [SSOT](../README.md)
- [Personas](../product/personas.md)
- [Bite](bite.md)

[#1122]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1122
[#1609]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1609
[#1826]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1826
[#1829]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1829
[#1916]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1916
[#1953]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1953
[#1290]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1290
[#2079]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2079
[#2116]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2116
[#2146]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2146
[#2148]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2148
[#2144]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2144
[#2163]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2163
[#2167]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2167
[#2168]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2168
[#2164]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2164
[#2165]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2165
[#2140]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2140
[#2142]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2142
[#2143]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2143
[#2196]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2196
[#2385]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2385
[#2386]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2386
[#2384]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2384
[#2387]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2387
[#2388]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2388
[#2470]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2470
