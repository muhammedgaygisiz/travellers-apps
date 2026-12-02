# UC - Operate BiteTribe In The Admin App

## Status

**Level:** L1
Supported today. The app exists, deploys, and is gated on the `admin` role as of issue [#1469].
Account management - roles, subscription tier and blocking - the report queues for Bites, profiles and reviews, Bite search and removal,
restaurant-candidate verification, restaurant ownership, the unmatched Bite places, the
public city landing pages and the operational migrations are its surfaces. Epic [#1471], which grew the app into the operations
tool, is closed with every issue under it complete.

## Goal

BiteTribe-internal operations live in an app only BiteTribe Operators can sign into, separate
from the app a restaurant maintains its own data in. This page owns which operator surfaces
exist and what each one may do; what an operator's action then means for the data it touches
belongs to the page that owns that data.

## Actors

- **BiteTribe Operator** - the only actor. Holds `admin`, signs in, and works from the
  dashboard.
- **Restaurant Owner** - does not act here, but is named because operator work grants and
  revokes the `business` role and the restaurants it holds.
- **Bite Creator** - does not act here either, and is named because an operator can block the
  account and remove its Bites without it being told.

## Flow

The workflow this app exists to make possible: a restaurant calls BiteTribe and asks to claim a
place; the operator verifies the claim on the call, and optionally identifies the Bites that
belong to that place; in the admin app the operator creates the verified restaurant, sets its
owner, and grants that owner the `business` role in one backend action; the restaurant then
signs into the business app and maintains its own opening hours, menu and profile. The third
and fourth steps are the point of the split - a restaurant never grants itself business access,
and an operator never needs the business app to do operator work.

What ships today:

1. An operator is granted `admin` through `grant-role.mjs`, run with service-account credentials.
2. They sign into the admin app with a normal BiteTribe account.
3. Sign-in verifies the `admin` role before it succeeds; an account without it gets the generic login failure. `roleGuard('admin')` backs that up on the routes for a restored session or a revoked role.
4. They land on the dashboard: the operator surfaces in two cards, the day-to-day work (account management, the report queues, Bite search, City pages, Blog posts, the restaurant surfaces) and, beside it, the migrations and backfills, which are run once and so are kept out of the daily list.
5. **User management** lists every BiteTribe account with the roles it holds, and grants or revokes them. It reads `listUsersWithRoles` and writes `setUserRoles`, both admin-only.

Only the roles, the subscription tier and the account's access are editable. The identity fields are read-only rather than offering a change nothing can save.

Blocking sits below both editable sections, separated by a rule and behind a confirmation that names the account. It is the one action on the form that takes something away, and it would otherwise be a misclick away from the role checkboxes.

6. **Restaurant candidates** lists the pending candidates with the Bite evidence behind each, and **Bite places** lists place names Bites carry that no verified restaurant answers to yet. Both open the new-restaurant form, which creates the verified restaurant. Both moved out of the business dashboard with issue [#1473]. A restaurant created without a candidate is written before its photo uploads, and the photo is published only once the image check passed it (issue [#2141]); the form waits for the verdict and says when the photo was refused, and why, or is still being checked. A photo chosen while verifying a candidate goes to `verifyRestaurantCandidate` as before.
7. **Restaurant ownership** assigns a verified restaurant to up to ten accounts holding `business`, and revokes any one of them ([#1753]). Both go through admin-only callables that write the fields on the restaurant document (issue [#1077]). The surface reuses the account list user management already loads rather than adding a second way to find an account, and offers only accounts holding the role.

A held restaurant lists every owner and offers "add owner", without the accounts that already hold it, until it has ten. Replacing an owner is revoke and then assign, so the operator log carries a reason for the removal and a reason for the grant. Each owner has its own revoke action, behind a confirmation naming the restaurant and the account, on the same terms as blocking. The confirmation says when other owners keep the restaurant.

8. **Bite search** finds a Bite by its name or one of its tags and shows what BiteTribe holds about it. It calls `searchBites`, the same callable the consumer app's search drives. Selecting a Bite is where deleting an improper one will attach (issue [#1475]).

The same card removes it. A required reason and a confirmation sit between the operator and `deleteBiteAsOperator`, below a rule, because the deletion is irreversible and reaches further than the Bite (issue [#1475]).

9. **Reported Bites** is the queue of Bites accounts have reported from the consumer app ([#1608]), most-reported first. It reads `listBiteReports`, which aggregates the open reports per Bite and joins the Bite and its author, and never returns who reported it. Selecting a Bite shows its image, why it was reported and how often, and three answers: dismiss the reports and keep the Bite (`dismissBiteReports`), block the author (`setUserBlocked`, as user management does), or delete the Bite (`deleteBiteAsOperator`, as Bite search does). Dismissing and deleting take a required reason; every answer sits behind a confirmation, and deleting sits last, below a rule.
10. **Reported profiles** is the same queue for accounts reported from their profile in the consumer app ([#1829]), most-reported first. It reads `listUserReports`, which aggregates the open reports per account and joins the profile's display name, photo and about text, its six newest Bites and whether the account is already blocked, and never returns who reported it. Selecting a profile shows those, why it was reported and how often, and two answers: block the account (`setUserBlocked`, as user management does) and close the reports (`dismissUserReports`). Closing takes a required reason; both sit behind a confirmation.
11. **Reported reviews** is the same queue for reviews and replies reported from a Bite's review thread in the consumer app ([#2117]), most recently reported first. It reads `listReviewReports`, which aggregates the open reports per item and joins its text, its author's display name, its Bite's name and, for a reply, the item it answers, and never returns who reported it. Selecting an item shows the item it answers above it, its text, why it was reported and how often, and three answers: block the author (`setUserBlocked`, as user management does), hide the review (`hideReviewAsOperator`, [#2118]) and keep it (`dismissReviewReports`). Hiding and keeping share one required reason, recorded in the operator log, and every answer sits behind a confirmation. Hiding takes the item out of its thread for everyone but its author, keeps its text in the operator-only `/hiddenReviews` store, leaves its replies in place and closes its open reports, so it leaves the queue; how a hidden item reads on the Bite is the Review Hide Contract in [UC - Inspect Bite Details](uc-inspect-bite-details.md). Hide is offered only on an item that still has its text. Un-hiding is not built.
12. **The operational migrations** are one dashboard entry each — new version notification, review timestamps backfill, Bite address backfill, restaurant clustering, image migration, geohash migration. See [UC - Run Operational Migrations](uc-run-operational-migrations.md).
13. **City pages** curates the public pages at `bitetribe.app/eat/<city>`, one per city, with optional alias names that redirect to it ([#1974]), ([#1490], epic [#1487]). The operator writes the details and an intro, picks three to five Bites with the same `searchBites` lookup as Bite search, orders them with up and down in the `bite-sequence` list a BiteTrail is built with too ([#2330]), previews the page as it will be served, and publishes or withdraws it. Every write goes through an admin-only callable that logs one operator action, and publishing copies the Bites into the page so a later change to a Bite cannot break it. The page itself is owned by [Implementation - Web Search And Social Metadata](../implementation/web-search-and-social-metadata.md#city-landing-pages), and what its readers do with it by [UC - Find BiteTribe Through A City Landing Page](uc-find-bitetribe-through-a-city-landing-page.md).
14. **Dietary label approvals** is the queue of dietary labels a restaurant at the strike limit asked to publish ([#2198], epic [#2193]): once diners' disputes have removed 3 of its labels within 12 months, a new one waits here. It reads `listDietaryLabelApprovals`, one card per restaurant and one row per waiting label, and each row is approved or refused on its own through `answerDietaryLabelApproval`, both admin-only and logged as operator actions. An approved label is published on the dish; a refused one is dropped; a label the owner withdrew, or diners removed meanwhile, is answered as no longer waiting. The rule is [UC - Find Dishes That Fit A Dietary Choice](uc-find-dishes-that-fit-a-dietary-choice.md)'s `R-8`.
15. **Removed dietary labels** is the queue of labels diners' disputes removed ([#2199], epic [#2193]), newest request or removal first. It reads `listDietaryLabelRemovals`: each label with its disputes - their reasons, notes and dates, never who - its confirmations, which issue [#2414] removes, and the owner's explanation and evidence photo once the image check passed it. The operator restores the label or confirms its removal through `answerDietaryLabelRemoval`, with a required reason the operator log keeps, whether or not the owner asked. Restoring brings the label back, discards its disputes and takes back the strike; confirming keeps both and takes the item off the queue until the owner asks again. The rules are [UC - Find Dishes That Fit A Dietary Choice](uc-find-dishes-that-fit-a-dietary-choice.md)'s `R-7` and `RD-DC-8`.
16. **Blog posts** lists the creators' live posts at `bitetribe.app/blog/<slug>`, newest first, with title, creator, date, View and Unpublish ([#2398], epic [#2393]). It reads the public copies directly, as anyone may. Unpublish asks first, naming the post and saying that the page goes offline and the creator keeps the draft. It calls `unpublishBlogPostAsOperator`, admin-only and logged as an operator action: the public copy becomes a tombstone, so the page answers 410, and the draft is kept and marked `unpublishedByOperatorAtTimestamp`. The creator sees the post as "Unpublished by BiteTribe" in the Bite Creator app and may publish it again, which clears the mark. What a post is belongs to [Blog Post](../domain/blog-post.md).

## Why It Is Needed

The privileged surface used to be one app. `bite-tribe-business` held both what a **restaurant** does to its own data and what **we** do to the platform, and the only check on it was "is signed in".

Two problems in one, both verified before issue [#1469]:

- No separation. `migrations` and restaurant-candidate verification are BiteTribe-internal operations sitting in the app we intend to give restaurants. Any restaurant that logged in could run our migrations. Issue [#1473] moved both.
- No gate. `authGuard` asks whether a user is signed in, never who they are, and `apps/bite-tribe-firebase/firestore.rules` still grants read and write on every document to every authenticated user.

## Key Behaviours

- Roles are Firebase Auth custom claims, written only by the backend.
- **A missing role fails the login rather than blocking a page.** An account signed in and then refused would learn that its password was right, that it exists, and which role guards the app. The generic failure tells it nothing. See [Architecture - Auth](../architecture/auth.md).
- `admin` and `business` are separate, not a hierarchy. An operator account holding `admin` does not thereby get restaurant maintenance rights.
- **The dashboard names operations, not pages.** An operator picks the thing they came to do; nothing is a section of something larger. That is why the one migrations page became six entries with issue [#1473].
- **An operator sees private profiles, and `searchUsers` was not touched to allow it.** Account search filters `listUsersWithRoles`, which reads Firebase Auth joined with `/users` and is already admin-only, so the `public === true` filter in the consumer-facing `searchUsers` never applies to an operator and never had to be relaxed. The alternative — a flag on `searchUsers` that only an admin caller may set — would have put an operator-only branch inside the callable the consumer app depends on, and any change to what it returns touches the privacy nutrition label. This way the consumer callable is untouched and nothing an operator can do changes what one BiteTribe user can find out about another (issue [#1476]).
- **Reading accounts from Firebase Auth is also what makes every account findable.** An account that never completed profile creation has no `/users` document, so `searchUsers` cannot see it at all; the Auth-backed list shows it with whatever name Auth holds and a `null` tier. The display name is joined in from `/users` because that is the only place BiteTribe writes it — `claimDisplayName` writes `/users` and `/displayNames` and never the Auth record, so `UserRecord.displayName` is empty for every email/password account.
- **Blocking is Firebase Auth's `disabled` flag, and a live session survives it for up to an hour.** Firebase refuses a blocked account's sign-in and refuses to mint it a new token, but it cannot recall an ID token already issued. The operator surface says so on the form and in the confirmation rather than implying the block is instant. The full contract — what `revokeRefreshTokens` does and does not buy, why an operator cannot block themselves, and why they can block another operator — is on [Architecture - Auth](../architecture/auth.md).
- **Blocking and content removal are two actions, and the log shows two entries.** An operator who wants both does both. One action with hidden consequences is harder to reason about and harder to undo, and it is the same reason roles, tier and access save through three buttons rather than one.
- **The account list loads every page.** `listUsersWithRoles` pages at up to 1000 and returns a token; the client follows it, bounded at twenty pages. It used to take the first 200 and drop the token, which is survivable for a list to scroll and not survivable for a list to search: a search over a prefix answers "no such account" for an account that exists.
- **A report is closed by what happens to the Bite, not by a status of its own.** Deleting the Bite deletes its reports, through `deleteBiteReportsOnBiteDelete`, which fires for the author's own deletion and the console's as well as the operator's. Dismissing keeps the reports as `dismissed`, so the accounts that filed them cannot put the Bite straight back in the queue. Blocking the author closes nothing: a block removes no content, so the Bite is still waiting for a decision (issue [#1608]).
- **A profile report is closed by the operator, whatever they decided.** Blocking the account leaves its reports open, because a block can be lifted and the queue should not forget an account until someone says they are done with it; the profile stays in the queue marked as blocked. Closing marks the reports `dismissed`, for the same reason a Bite's are kept: the accounts that filed them cannot put the profile straight back. A profile's reports are deleted only with one of the two accounts, per [UC - Use Account And Legal Flows](uc-use-account-and-legal-flows.md) (issue [#1829]).
- **A review report is closed by keeping the review, by hiding it, or by the review going.** Blocking the author leaves its reports open, for the reason a profile's stay open; the item stays in the queue marked as blocked for the rest of the visit. Keeping marks the reports `dismissed`, so the accounts that filed them cannot report it again; hiding marks them `dismissed` in the same transaction that hides the item, and a hidden item takes no new report. Deleting the item - by its author, with its author's account, or from the console - deletes its reports through `deleteReviewReportsOnReviewDelete`. An item its author withdrew while somebody's reply held it up stays as a tombstone with no text, and is listed without it so it can be kept and cleared (issue [#2117]); so is a hidden item a report reached before the hide (issue [#2118]).
- **Removing a Bite is a delete, and the reason is what makes it auditable.** The Bite, its image in Storage, its reactions and its whole review thread are gone, and the stale id is dropped from every restaurant candidate, bucket list and BiteTrail that named it. Nothing is restorable and the author is not told, so `deleteBiteAsOperator` requires a short reason and refuses without one — Cloud Logging is the only record the action leaves, and the entry also keeps the Bite's name, its author and the Storage objects that were removed, because the Bite itself no longer holds them. The full contract, including why removing the reference from a bucket list and a BiteTrail is part of it, is on [Bite](../domain/bite.md).
- **Bite search is the consumer callable, limits included.** `searchBites` matches name and tags, needs two characters and returns at most twenty results. Those are consumer-facing choices, so a change to them moves the consumer app's search with it, as issue [#1882] did for the minimum. The operator surface states both rather than hiding them: a term that is too short says so instead of showing an empty list, and a result set that fills the cap says it was capped. Searching Bites by id, by place or by author is not possible. A report filed in the app no longer needs it, because the report queue opens the reported Bite directly; a report that reaches BiteTribe some other way carrying only an id still cannot be resolved through this surface.
- The admin app is English-only. Its audience is BiteTribe Operators, and four locale lists kept in step for no reader is a cost with no reader.
- The app is `noindex, nofollow` at both the meta tag and the hosting header. It is an internal tool that must never appear in a search result.
- It shares the Firebase project with the other two apps, because it operates on the same Firestore, Auth and Functions. It has its own hosting site and its own `authDomain`.

## Success Criteria

- An account without `admin` cannot sign into the admin app, and the refusal is indistinguishable from a wrong password.
- An account without `business` cannot sign into the business app, on the same terms.
- A rejected sign-in leaves no session behind, so a deep link cannot skip the login page.
- A role granted through the backend takes effect in the client within one token refresh.
- An operator locked out of every admin account can recover through `grant-role.mjs` without an existing admin.

## Risk

The role gate is a lockout change, and the tool that grants roles is behind it. The bootstrap script is the recovery path and has to keep working after the gate is live; `setUserRoles` refusing to let an admin drop their own `admin` role is the cheaper half of the same protection.

Issue [#1078] replaced the Firestore rules, so this gate is no longer alone: a caller that goes around the admin app is now scoped by the account named on the document, and the `admin` role is a clause the rules read for themselves. Two things still hold. The gate stops an account from reaching a page and the rules stop it from writing a document, and they are independent — a change to one is not a change to the other. The rules themselves are live on merge: they deploy from CI on every push to `develop` since [#1567], so the gate is no longer a client-side gate over an open database. `storage.rules` is scoped the same way since [#1350], with the operator admitted by name.

## Operational Notes

Bringing the app up needed three domain allowlists edited by hand that creating the Hosting site did not touch. See Adding A Web App To The Project in [Architecture - Firebase](../architecture/firebase.md) — that checklist exists because this app was silently unable to sign anyone in until all three were done.

The first `admin` role was granted through the Identity Toolkit REST API from Cloud Shell rather than through `grant-role.mjs`, because Cloud Shell already holds the caller's credentials and no service-account key has to be downloaded to a workstation. User credentials need an `x-goog-user-project` header there; without it the call fails with `SERVICE_DISABLED`.

## MVP Classification

**[MVP]** - the `admin` gate itself, and the three moderation surfaces: blocking an account
([#1474]), removing an improper Bite ([#1475]), and the report queues for Bites ([#1608]), profiles ([#1829]) and reviews ([#2117]). An app that publishes what its users write
cannot ship without someone able to take content down.

**[Secondary]** - the rest of the tooling: role and subscription-tier editing, restaurant
candidates and Bite places, restaurant ownership, Bite search as a lookup, and the migrations.
Each saves operator effort rather than being required for a first release.

## App Store Review Area

Relevant, and the gap is larger than this page. BiteTribe publishes user-generated content, and
Apple's user-generated-content guideline asks for four things: content filtering, timely
reporting, user-to-user blocking, and published contact details. Google Play has an equivalent
policy, and [Implementation - Store Declarations](../implementation/store-declarations.md) declares the **Social Media** data-use
category at a **13+** age rating.

**This page owns the operator half, and it ships**: an operator works the report queues
for Bites ([#1608]), profiles ([#1829]) and reviews ([#2117]), removes a Bite ([#1475]) and blocks an account
([#1474]), with the contact address delivered by [#1429].

**The user-facing half ships for Bites, for profiles, for reviews and for blocking**, and `RD-UR-7` classes
the set `[MVP]`. Reporting a Bite is on the Bite detail page ([#1608]), and so is reporting
a review or reply, in its thread ([#2117]); reporting a profile
([#1829]) and user-to-user blocking ([#1609]) are on another account's profile, in
[UC - Manage Profile And Social Graph](uc-manage-profile-and-social-graph.md). Content
filtering ships too ([#1610]): published text is checked before another account can read it,
per [Architecture - AI](../architecture/ai.md), and every refusal is recorded in Cloud
Logging under `content refused`, which is where an operator sees what is being attempted -
there is no admin-app view of it. Reporting is not this page's behaviour, but this page is
where the queues the reports arrive in live.

## Supported Evidence

- `libs/bite-tribe-admin/shell/src/lib/routes.ts` - every route behind `authGuard` and `roleGuard('admin')`: `dashboard`, `user-management`, `bite-reports`, `profile-reports`, `review-reports`, `bite-search`, `blog-posts`, `restaurant-candidates`, `restaurant-ownership`, `bite-places`, `new-restaurant`, and the six migration routes.
- `roleGuard` in `libs/common/ta-firestore/src/lib/role.guard.ts`, the client-side backstop for a restored session or a revoked role.
- `requireAdmin` in `apps/bite-tribe-firebase/functions/src/functions/shared/roles.ts`, the server-side gate `listUsersWithRoles`, `setUserRoles`, `setUserBlocked`, `setUserSubscriptionTier`, `assignRestaurantOwner`, `revokeRestaurantOwner`, `deleteBiteAsOperator`, `listBiteReports`, `dismissBiteReports`, `listUserReports`, `dismissUserReports`, `listReviewReports`, `dismissReviewReports`, `hideReviewAsOperator` and `unpublishBlogPostAsOperator` all import.
- `apps/bite-tribe-firebase/scripts/grant-role.mjs`, the bootstrap script that grants the first `admin` role.
- `searchBites`, the same callable the consumer app's search drives.
- The six operational-migration routes and their callables are [UC - Run Operational Migrations](uc-run-operational-migrations.md)'s own evidence.

## Related GitHub Scope

- Epic [#1471] - grew the admin app into the BiteTribe operations tool; closed, with every issue
  under it complete
- Issue [#1469] - introduce the admin app, deploy it, and gate both privileged apps on roles
- Issue [#1473] - move the migrations and restaurant-candidate verification out of the business app
- Issue [#1472] - require the `admin` role on every operator callable, which moving the UI does not do; done, and the classification of every endpoint is now a test
- Issue [#1474] - block and unblock an account, the first operator action that takes something away
- Issue [#1475] - delete an improper Bite, and the cascade that keeps the derived state correct
- Issue [#2141] - publish a new restaurant's photo only once the image check passed it; part of epic [#2137]
- Issue [#1485] - see and change an account's subscription tier for a support case
- Issue [#1608] - a user reports a Bite, and the report queue an operator works it from
- Issue [#1829] - a user reports a profile, and the reported-profiles queue an operator works it from, part of epic [#1823]
- Issue [#2117] - a user reports a review or reply, and the reported-reviews queue an operator works it from, part of epic [#1284]
- Issue [#2118] - an operator hides a reported review or reply from its thread, from the same queue, keeping its text for operators and its author, part of epic [#1284]
- Issue [#1490] - curate and publish a city landing page, part of epic [#1487]
- Issue [#1974] - let a city page answer under alias names with a redirect, part of epic [#1487]
- Issue [#2398] - an operator unpublishes a creator's blog post, part of epic [#2393]
- Epic [#1069] - stage 0 of epic [#735], restaurant ownership, claiming and authorization
- Issue [#1075] - business roles as verified identity
- Issue [#1077] - assign and revoke restaurant ownership, and the admin-app surface for it; done
- Issue [#1078] - ownership-scoped Firestore rules
- Issue [#2198] - approve or refuse the dietary labels of a restaurant at the strike limit, part of epic-2193
- Issue [#2199] - restore a removed dietary label or confirm its removal, part of epic-2193

## Related Domains

- [User](../domain/user.md)
- [Restaurant](../domain/restaurant.md)
- [Bite](../domain/bite.md)
- [Blog Post](../domain/blog-post.md)

## Related Pages

- [UC - Own And Claim Restaurants](uc-own-and-claim-restaurants.md)
- [UC - Verify Restaurant Candidate](uc-verify-restaurant-candidate.md)
- [UC - Run Operational Migrations](uc-run-operational-migrations.md)
- [UC - Find BiteTribe Through A City Landing Page](uc-find-bitetribe-through-a-city-landing-page.md)
- [User Roles](../product/user-roles.md)
- [Architecture - Auth](../architecture/auth.md)
- [Architecture - Nx Workspace](../architecture/nx-workspace.md)
- [Personas](../product/personas.md) - the audiences the `Actors` mapping displaced
- [Implementation - Store Declarations](../implementation/store-declarations.md)

[#735]: https://github.com/muhammedgaygisiz/travellers-apps/issues/735
[#1069]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1069
[#1075]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1075
[#1077]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1077
[#1078]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1078
[#1284]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1284
[#1350]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1350
[#1429]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1429
[#1469]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1469
[#1471]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1471
[#1472]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1472
[#1473]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1473
[#1474]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1474
[#1475]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1475
[#1476]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1476
[#1882]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1882
[#1485]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1485
[#1567]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1567
[#1608]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1608
[#1609]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1609
[#1610]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1610
[#1823]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1823
[#1829]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1829
[#1753]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1753
[#1487]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1487
[#1490]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1490
[#1974]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1974
[#2117]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2117
[#2118]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2118
[#2141]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2141
[#2193]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2193
[#2198]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2198
[#2199]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2199
[#2414]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2414
[#2137]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2137
[#2330]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2330
[#2393]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2393
[#2398]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2398
