# User Roles

## Purpose

The binding definition of **who may do what** in BiteTribe. This page owns the
authorization vocabulary; other pages reference it rather than repeating it.

Three pages, three questions - do not merge them:

| Page                    | Answers                                                 |
| ----------------------- | ------------------------------------------------------- |
| **This page**           | _What may this account do?_ Roles, claims, capabilities |
| [Personas](personas.md) | _Who is this change for?_ Audiences, goals, needs       |
| [Glossary](glossary.md) | _What does this word mean?_ Domain terms                |

They do not map one to one, which is the reason for the split: five of the seven
personas have no distinct permission set, and two roles have no persona.

**Verified against the code on 7 September 2026**, branch `develop` at `d015d6fa`,
read-only. Decisions recorded after that reading are dated and are not re-verified.

## Roles

A role is a **Firebase Auth custom claim**, written only by the backend and carried in
the ID token. A client that lies about it changes nothing: every privileged callable
re-reads the claim from the verified token.

| Role (EN)              | Role (DE)              | Claim        | Definition                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Persona                                 |
| ---------------------- | ---------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| **BiteTribe Operator** | BiteTribe-Betreiber    | `admin`      | BiteTribe-internal superuser administering the entire application: verifies RestaurantCandidates, grants and revokes roles, assigns and revokes Restaurant ownership ([#1077]), runs the operational migrations. Required to sign into the Admin App.                                                                                                                                                                                                                                                                                                                                                            | _none_                                  |
| **Restaurant Owner**   | Restaurant-Inhaber     | `business`   | A verified owner of a Restaurant, one of up to ten with equal rights (`RD-UR-10`), responsible for that Restaurant's own data: Menu, opening hours, address, description, image, social links. Required to sign into the Business App.                                                                                                                                                                                                                                                                                                                                                                           | Restaurant owner or business maintainer |
| **Bite Creator**       | Bite-Ersteller         | _none_       | A registered user allowed to create a Bite. Carries **no** claim: in the code this role is the absence of a role _on a member session_, so it is neither grantable nor revocable. The second half is not decoration - an anonymous session also carries no claim, and is not a Bite Creator. See Table Guest below.                                                                                                                                                                                                                                                                                              | Bite creator                            |
| **Restaurant Staff**   | Restaurant-Mitarbeiter | `staff`      | A member of a restaurant's team, acting on the restaurants its Restaurant Owner holds. **Grantable since [#1537]**: the Restaurant Owner grants and revokes it for the restaurants it holds, not an Operator. What it may then _do_ is the service floor of those restaurants — see the matrix below.                                                                                                                                                                                                                                                                                                            | _none_                                  |
| **BiteTrail Creator**  | BiteTrail-Ersteller    | `creator`    | An account an Operator made a publisher of BiteTrails (`RD-UR-12`, [#2328]). Granted and revoked in the Admin App, and combinable with every other grantable role. Required to sign into the Bite Creator App, and to create a `/biteTrails` document. It gates creation only: an owner keeps its trails, and the right to edit and delete them, whatever it holds.                                                                                                                                                                                                                                              | Food curator or vlogger                 |
| **Table Guest**        | Tischgast              | `tableGuest` | A guest holding the anonymous session a scanned table code mints ([#1101]). A role since issue [#1629], and the only one **nobody grants**: `startTableSession` writes the claim on the account it has just admitted, `setUserRoles` refuses it outright, and the admin app's picker offers the three an operator can actually give. It grants nothing - every gate reads the sign-in provider rather than this claim (`RD-TS-40`) - and what it buys is that a table guest is nameable: in the session lists of the business and admin apps, and in the `Actors` of the use case, which admits roles. `RD-UR-9` | Table guest                             |

How they compose: **Bite Creator is the base every member account holds**, because the
consumer app has no role gate - only `authGuard`, which admits a member and refuses an
anonymous session (`getMember()`, not `getUser()`). Roles are additive rather than exclusive (one
account may hold `admin` and `business` at once), but holding one role does **not** imply
holding another: `admin` and `business` are deliberately not a hierarchy in the code.
`staff` is the exception to additivity - it _is_ the narrowed set, so holding it together
with `business` is contradictory and `setUserRoles` refuses the combination.

**Hierarchy in two senses, and only one of them holds.** In _capability_ the Operator is
above the Restaurant Owner: `RD-UR-6` gives it maintenance of every Restaurant, claimed or
not. In _claims_ it is not: `admin` does not confer `business`, an Operator never signs
into the Business App and never appears in `Restaurant.ownerUserIds`. The superset is
delivered by the Operator's own surfaces and an `admin` allowance in the rules, which is
what keeps the Business App owner-scoped (issue [#1079]) and the ownership record
truthful.

_Operator_ is the accepted short form in prose, matching
[UC - Operate BiteTribe In The Admin App](../use-cases/uc-operate-bitetribe-in-the-admin-app.md); the other two are used in full.

Ownership is **written, enforced and visible**. The restaurant's owner field and `claimStatus` got an
operator writer in [#1077] (`assignRestaurantOwner`, `revokeRestaurantOwner`), `firestore.rules` began
reading it in [#1078], and [#1079] scoped the business dashboard and its edit routes to it.
Since epic [#1614] that field is the set `Restaurant.ownerUserIds`, holding up to ten equal
owners (`RD-UR-10`).
Since [#1537] the same field decides which restaurant's staff an account may change. One
caveat: nothing in production is assigned today. The rules themselves bind on
merge - they deploy from CI on every push to `develop` since [#1567]. There is **no self-service claim** - [#1076] was closed as not planned and
[#1077] removed the `RestaurantClaim` model with it. See [UC - Own And Claim Restaurants](../use-cases/uc-own-and-claim-restaurants.md).

## What each role may do

Granted today: yes. Target state, not implemented: **target**. Not granted: no.

| Capability                                                                                  | Operator                  | Restaurant Owner         | Bite Creator             |
| ------------------------------------------------------------------------------------------- | ------------------------- | ------------------------ | ------------------------ |
| Consumer app: create and edit own Bites, browse, search, bucket lists, follow, like, review | yes                       | yes                      | yes                      |
| Sign into the Admin App                                                                     | yes                       | no                       | no                       |
| Sign into the Business App                                                                  | no ¹                      | yes                      | no                       |
| Verify a RestaurantCandidate                                                                | yes                       | no                       | no                       |
| Grant and revoke roles                                                                      | yes                       | no                       | no                       |
| Grant and revoke `staff` on a Restaurant                                                    | yes, any Restaurant ⁶     | yes, own only ⁶          | no                       |
| Run the operational migrations                                                              | yes                       | no                       | no                       |
| Cluster a Bite into a Candidate on demand                                                   | yes                       | no                       | no                       |
| Maintain a Restaurant's menu, hours, address, links                                         | **target**, all of them ¹ | yes, own only ²          | no                       |
| Sign into the Bite Creator App                                                              | yes ³                     | yes ³                    | yes ³                    |
| **Create and publish a BiteTrail**                                                          | yes ³                     | yes ³                    | yes ³                    |
| Acquire a BiteTrail as a Bucketlist                                                         | yes                       | yes                      | yes                      |
| Write `bite.restaurantId`                                                                   | yes, via verification     | own mobile vendor only ⁴ | yes, via the Bite form ⁴ |
| Report a Bite                                                                               | yes ⁵                     | yes ⁵                    | yes ⁵                    |
| Report a Review, a reply or a profile                                                       | yes ⁵                     | yes ⁵                    | yes ⁵                    |
| Block another user                                                                          | yes ⁵                     | yes ⁵                    | yes ⁵                    |
| Act on a report: dismiss it, block the author, delete the Bite                              | yes ⁵                     | no                       | no                       |

¹ `RD-UR-6`: the Operator maintains **every** Restaurant, claimed or unclaimed, from the
Admin App - where verification already creates them - and never through the Business App,
which requires `business` and is owner-scoped since [#1079]. [#1078] delivered the rules half:
`admin` is an explicit clause rather than an implied `business`, carried in the suite as its
own allow case alongside epic [#1069]'s deny case for a business account writing a restaurant it
does not hold. **The maintenance surface itself does not exist and no issue owns it**, so a
Restaurant is today maintainable by nobody once created - the Operator corrects data during
verification, or edits in the Firebase console. The remaining gap is attributability: an
operator write from the admin app lands as a plain client write and leaves nothing in the
operator log, unlike the ownership callables. That half of [#1164] is [#1546], open. Supersedes
the three-way hierarchy question in [UC - Verify Restaurant Candidate](../use-cases/uc-verify-restaurant-candidate.md) `S-10` and [#1164].

² Assigned, enforced and visible per the ownership note above. One consequence worth naming:
the write is authorised by ownership alone rather than by ownership _and_ the `business` role,
so an account whose role was revoked while it still held a restaurant keeps write access
through the API. [#1539] removes that state at the source.

³ `RD-UR-12`: BiteTrails are created in the Bite Creator App ([#2130]) by an account holding
`creator` ([#2328]), whatever else it holds - and by no other. The yes in this row is therefore
"yes, when also a BiteTrail Creator": no role in this table implies `creator`. The Business App
no longer creates them. `RD-UR-5` still describes how the launch content was seeded.

⁴ Set when the creator picks a verified nearby Restaurant, on create **and** on edit.
This puts the Bite Creator behind two of the five writers of that field, the create and
the edit path; see
[UC - Verify Restaurant Candidate](../use-cases/uc-verify-restaurant-candidate.md), rule `R-8`.
The Restaurant Owner is behind a third since [#2346]: on a held Restaurant that is
`mobile`, Guest Bites links an earlier Bite that names it and is linked to no Restaurant,
through the `linkBiteToRestaurant` callable. A fixed Restaurant's owner writes no
`bite.restaurantId`; its Bites count by position and name.

⁵ `RD-UR-7` fixes the required set and classes it `[MVP]`. Bite Creator carrying no claim
means there is no grant to revoke either. **The operator half shipped**: block an account
([#1474]) and delete a Bite ([#1475]) with epic [#1471], the contact address with [#1429].
**Reporting a Bite ships** ([#1608]): any account reports somebody else's Bite from the Bite
detail page, and the operator works the reports from the admin app's report queue, where they
dismiss them, block the author or delete the Bite. **User-to-user blocking ships** ([#1609]):
any account blocks another from its profile, per
[UC - Manage Profile And Social Graph](../use-cases/uc-manage-profile-and-social-graph.md). **Reporting a profile ships** ([#1829]): any account
reports another from its profile, and the operator works the reports from the admin app's
reported-profiles queue, where they block the account or close the reports. **Reporting a
Review ships** ([#2117]): any account reports somebody else's review or reply from its
thread on the Bite detail page, and the operator works the reports from the admin app's
reported-reviews queue, where they block the author, hide the review from its thread
([#2118]) or keep it. With it **the user-facing half is complete**. **Content
filtering ships** ([#1610]): text a member publishes - reviews and replies, display names,
profile text, and a Bite's name, tags and description - is checked before another account
can read it and refused with a message when it fails, per `RD-UR-11` and
[Architecture - AI](../architecture/ai.md). A Bite photo is checked before it is published
([#2139]), and so are a profile photo ([#2140]) and a restaurant or Bite Trail
photo ([#2141]). Photos stored before the check are checked once by the
`image-moderation-backfill` migration ([#2143]), which an operator runs from the admin app;
until it has run in production they are not, as
[Current State - Known Issues](../current-state/known-issues.md) records. Reporting a Review was the
last piece of the user-facing half, under epic [#1284]. Store requirement rather than product
polish:
[Implementation - Store Declarations](../implementation/store-declarations.md) declares the **Social Media** data-use category
at a **13+** age rating, and Apple's user-generated-content guideline asks for filtering,
timely reporting, blocking and published contact details, with an equivalent Google Play
policy.

⁶ Issue [#1537]. The Restaurant Owner is authorised by `Restaurant.ownerUserIds` rather than
by holding `business`, so the role alone reaches no restaurant. The Operator is authorised
by `RD-UR-6` and reaches every one, which is the way back when a Restaurant removes its
last account with access. Neither can grant `admin` or `business` through these callables,
and neither can act on an account that holds one.

**What the stores have done about footnote ⁵, checked 8 September 2026 against public data
only.** Google Play published the build with none of the four safeguards present, so Play
raised no objection. Apple's position is unread - it lives in App Store Connect, and the iOS
app not being findable is consistent with awaiting review rather than evidence of rejection.
[Current State - Release State](../current-state/release-state.md) owns the release position itself.

**The gates above are route guards and callable checks; since [#1078] the data layer backs
them too.** `firestore.rules` scopes every **write** by the account named on the document;
most **reads** it does not, and `bites` still allows read to any signed-in account. The
ruleset is live - confirmed in the Firebase console on 11 September 2026, ending in a
default-deny. `storage.rules` is scoped by owner too since [#1350], and both rulesets deploy
from CI on every push to `develop` since [#1567]. The detail is owned by [Current State - Known Issues](../current-state/known-issues.md).

## Not roles

| Concept                       | What it actually is                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Food lover                    | A subset of Bite Creator's permissions. There is no read-only role - any authenticated account may create                                                                                                                                                                                                                                                                                                           |
| Traveler                      | A subset of Food lover                                                                                                                                                                                                                                                                                                                                                                                              |
| New user                      | A lifecycle state (`onboardingCompletedAt`, `onboardingVersion`), not a permission                                                                                                                                                                                                                                                                                                                                  |
| Privacy-conscious participant | A settings choice (`PublicUser.public`), not a permission                                                                                                                                                                                                                                                                                                                                                           |
| **Public / Private Profile**  | The same visibility choice, not a capability                                                                                                                                                                                                                                                                                                                                                                        |
| **BiteTribe Pro**             | An entitlement on `PublicUser.subscriptionTier`: `0` = Free, `>= 1` = Pro. Orthogonal to every role. No purchase path exists. See [Subscription](../domain/subscription.md)                                                                                                                                                                                                                                         |
| **Moderator**                 | Does not exist. There is no moderation role: content reports are acted on by the Operator under `RD-UR-7`. Stated here rather than in [Glossary](glossary.md), which carries the terms the product _has_                                                                                                                                                                                                            |
| **Table Guest**               | **Moved into the roles table above by issue [#1629].** It was listed here for as long as it carried no claim; it now carries `tableGuest`, written by the scan that mints the session. What has not changed is everything else about it: it leaves no `/users` document, it passes no route guard, and it opens nothing - which is why the decision that made it a role also narrowed what a role means (`RD-UR-9`) |
| **Unauthenticated visitor**   | Reaches the open routes and nothing else: the privacy policy, the account-deletion notice, support, a scanned table code and the order screen behind it, a published menu, and a published city landing page under `/eat/**`                                                                                                                                                                                        |
| **The backend itself**        | Cloud Functions act with admin credentials and no role. It is the actual writer in most flows, which is why the open Firestore rules matter - see the note above the table                                                                                                                                                                                                                                          |

The first four are personas: audiences, not authorization concepts, and they must not
become roles.

**Three categories, and the test between them is mechanical.** A **persona** carries no
authorization: remove it and nothing an account may do changes. A **role** is a custom
claim: it gates surfaces and callables, and it is grantable and revocable. An
**entitlement** is a server-owned record of what an account is allowed: it gates features
rather than surfaces, is orthogonal to every role, and is not written by `setUserRoles`.
BiteTribe Pro is the entitlement - which is why it sits in the table above without being a
persona either. See `RD-UR-1`.

**A fourth thing the three categories did not cover, and the reason the third was narrowed
on 20 September 2026: the kind of session.** The table guest of issues [#1101] to [#1108] is
not a persona, because removing it changes what the table callables admit, and not an
entitlement, because nothing is recorded about it anywhere. It was not a role either while a
role meant something an operator grants - and issue [#1629] decided the other way round: it
_is_ a role, and what a role means now admits one the system writes and nobody hands out
(`RD-UR-9`).
It is the session's own kind - anonymous or member - and the two layers read it differently.
`authGuard` asks `getMember()` rather than `getUser()`, so an anonymous session opens no
authenticated route: without that distinction a guest who scanned a table would be handed the
feed, the gallery and a profile page with nobody behind it. `firestore.rules` asks `isMember()` on
every general read clause since issue [#1565], and asks only `signedIn()` on the clauses
written for the guest itself, which then match the document against the caller's own uid -
which is what the anonymity actually buys: a stable identity to name a session after,
upgraded in place by `linkWith*` when the guest registers during the meal ([#1657]).

| Capability                                                       | Table Guest                     |
| ---------------------------------------------------------------- | ------------------------------- |
| Resolve a scanned table code, read the menu behind it            | yes, **without any session** ¹¹ |
| Start or leave a table session                                   | yes, own session ¹²             |
| Send an order, ask for a waiter or the bill                      | yes, own session ¹²             |
| Read back its own session, orders and assistance requests        | yes, own uid only ¹³            |
| Read another party's session, orders or the room's state         | no ¹³                           |
| Read a `/users` document, a Bite, a review, a BiteTrail, a menu  | no ¹³                           |
| Every authenticated route: feed, gallery, profile, Bite creation | no ¹⁴                           |

¹¹ `resolveTableQrToken` and `loadPublicMenu` are the two `public` callables of the flow
([#1100], [#1102]), reachable with no session at all. Both assemble their answer field by
field rather than handing back the documents they read, because the restaurant document
carries ownership and ordering configuration a reader is not entitled to.

¹² `startTableSession`, `leaveTableSession`, `submitTableOrder` and `requestTableAssistance`
are the four callables written for an anonymous session. None of them takes a `guestUserId`:
each writes against the one session named after the caller's own uid, and the restaurant,
table and visit all come off a scanned token. **Four by enforcement since issue [#1565]**,
which is the part that used to be missing: `callable-authorization.spec.ts` classified 23
callables as `authenticated`, meaning "carries a uid" and nothing more, so an anonymous token
reached `searchUsers`, `loadBitesByLocation` and the billed Google Maps calls as well. The
class is now split - `member`, guarded by `requireMember` and asserted per endpoint, and
`anySession`, which is exactly these four - so a twentieth callable has to say which of the
two it is. `RD-TS-38`.

¹³ The documents are `allow write: if false` throughout; the guest's read clauses match
`guestUserId == uid()` on `tableSessions` and `orders`, and `requestedByUserIds` on
`assistanceRequests`. `list` on a session or an assistance request is `readsFloorPlan` only,
so a guest reads its own documents and cannot enumerate the room. Everything else a signed-in
account may read now asks `isMember()` instead of `signedIn()` (`RD-TS-37`), so the guest
reads what is named after it and nothing else - not a `/users` document, not a Bite, not the
restaurant or menu document behind the code it scanned, which it reads through the two public
callables of footnote 11 instead.

¹⁴ The **routes** refuse it - `authGuard` turns an anonymous session away, and the table
routes sit outside `gateAuthenticatedRoutes` as well, so a guest who never signed up is not
asked to finish an onboarding they never started. The callables behind those routes do not
refuse it, per footnote ¹².

**The upgrade the design rests on is built, as of [#1657].** A guest who registers during the
meal is _linked_ rather than created: `registerWithUsernameAndPassword`,
`signInWithGoogleAccount` and `signInWithAppleAccount` all reach `linkWith*` when the session
in hand is anonymous, so the uid does not change and the session, the orders and the visit
stay where they are. Two things follow the link that Firebase does not do by itself. The
token still says `anonymous` until it is refreshed, and `isMember()` and `requireMember` both
read that (`RD-TS-40`), so the link forces a refresh. And `createUserOnAuthCreate` is a
`beforeUserCreated` blocking trigger, so linking fires nothing and the account would have no
`/users` document: `upgradeGuestAccount` writes the one the trigger would have written, from
the same builder, so a created and a linked member start life identically. `RD-TS-41`.

**It only ever applied to the guest who arrived with no account.** `signInAsGuest` returns the
existing user rather than signing in again, so a member who scans a table code holds their own
uid throughout and never meets the link at all. The guest who _has_ an account takes the other
path, as of [#1658]: Firebase refuses to link a credential that belongs to somebody else, so
registering is refused and the refusal becomes an offer - sign in, and `claimTableVisit` moves
the session, the orders and the signals onto that account, authorised by an ID token of the
anonymous session taken before the sign-in that ends it. The anonymous account is deleted
after the move, and declining the offer leaves the guest ordering exactly as they were.
`RD-TS-42`.

**Restaurant Staff has a column, as of [#1097].** It had none for as long as its permission
set was undecided (`RD-UR-8`), because a column of guesses would state a boundary nobody had
taken. The set below is decided, enforced and under test; what was fixed from the start, and
still is, is that staff acts on the restaurants its granting Restaurant Owner holds and on no
others.

| Capability                                                    | Restaurant Staff       |
| ------------------------------------------------------------- | ---------------------- |
| Consumer app: create and edit own Bites, browse, search, etc. | yes                    |
| Sign into the Business App                                    | yes ⁷                  |
| Read the **published** floor plan                             | yes, own restaurant ⁸  |
| Read the owner's unpublished floor-plan draft                 | no ⁸                   |
| Read live table state, the audit trail and visits             | yes, own restaurant    |
| Change live table state, open and close visits                | yes, own restaurant ⁹  |
| Read the table sessions, orders and assistance signals        | yes, own restaurant ¹⁰ |
| Move an order along its lifecycle, clear an assistance signal | yes, own restaurant ¹⁰ |
| Edit the floor plan, or print its QR codes                    | no                     |
| Maintain the restaurant profile, menu, hours, address, links  | no                     |
| Grant or revoke `staff`, or see the staff list                | no                     |
| Create and publish a BiteTrail                                | yes ³                  |

⁷ And lands in the room it works at rather than on the owner dashboard ([#1097]):
`staffEntryGuard` reads `/restaurantStaff/{uid}` on `/dashboard` and redirects to
`restaurant/{restaurantId}/tables`. The dashboard lists restaurants by
`Restaurant.ownerUserIds`, so without the redirect a staff account arrives at an empty page and
the surfaces its role has are reachable only by typing a URL.
A staff account that opens an owner route by URL - the restaurant, a section, the menu,
Guest Bites, staff, the floor plan - is refused by the same `ownedRestaurantGuard` as anyone
else, but sent back to its own `restaurant/{restaurantId}/tables` with "Only the restaurant's
owner can open this page.", not to `/restaurants` and the owner's "not assigned to this
account" ([#2232]). An owner refused a restaurant it does not hold still lands on
`/restaurants`.

⁸ The split is what made the read safe to open at all ([#1088]). The published arrangement is
the room document and the table documents; the owner's half-finished one lives at
`rooms/{roomId}/drafts/current`, which has no staff clause. Scoped by `worksAt()` - the claim
**and** the association naming that restaurant - never by the `staff` role alone, which would
make the role a key to every restaurant's interior in BiteTribe.

⁹ Not through `firestore.rules`: every client write to `tableStates`,
`tableStateTransitions` and `visits` is refused, and the change is made by calling
`transitionTableState` or `moveTableVisit` ([#1092], [#1095]). A callable rather than a rule
because two hosts seating one table at the same second has to resolve to one outcome.

¹⁰ The pass beside the room ([#1105], [#1106]). The reads follow the same `readsFloorPlan` as
the tables, their live state and the visits, because two lists of readers for one dining room
would drift apart; the restaurant-wide queue is a collection-group `list` on `orders` that the
query must prove with `where('restaurantId', '==', ...)`, and
`restaurant/:restaurantId/orders` is the second route in the business app a staff account is
meant to reach. The writes are callables again - `transitionTableOrderStatus` and
`acknowledgeTableAssistance`, classified `staffAuthority` beside the two in footnote ⁹ - and
the documents stay `allow write: if false`, because a client able to write an order could
rewrite its lines after the guest agreed to them.

**Revocation is immediate at the data layer, and lags by up to an hour in the app.**
`removeRestaurantStaff` drops the claim and deletes the association together, and every rule
above requires both, so the deleted association ends the access even while the account's
unrefreshed ID token still carries `staff`. What the token's remaining life still costs is the
sign-out: the account keeps the app open, reading nothing, until `roleGuard` sees a refreshed
token without the claim. The rules suite covers both halves.

**The set arrived one issue at a time, and the dashboard was never part of it.** [#1537]
shipped the grant rather than the permission on 10 September 2026, so for a day a staff
account could sign in and do nothing. [#1088] gave the role its first read, [#1092] its first
write, [#1093] and [#1094] the room and the actions, [#1097] the entry that leads to them, and
[#1105] and [#1106] the order queue and the assistance signals. Throughout, the dashboard has
scoped by the restaurant's owners and listed a staff account nothing: the fix was never to
widen that list but to stop sending the account to it.

## Recorded Decisions

The decisions binding this page are `RD-UR-1` to `RD-UR-8`. They are held in
[Recorded Decisions](../decisions/recorded-decisions.md) with every other decision in the graph.

## Related Pages

- [User](../domain/user.md)
- [Personas](personas.md)
- [Glossary](glossary.md)
- [UC - Operate BiteTribe In The Admin App](../use-cases/uc-operate-bitetribe-in-the-admin-app.md)
- [UC - Verify Restaurant Candidate](../use-cases/uc-verify-restaurant-candidate.md)
- [UC - Own And Claim Restaurants](../use-cases/uc-own-and-claim-restaurants.md)
- [Architecture - Auth](../architecture/auth.md)
- [Implementation - Store Declarations](../implementation/store-declarations.md)
- [Current State - Known Issues](../current-state/known-issues.md)
- [Current State - Open Questions](../current-state/open-questions.md)
- [Current State - Release State](../current-state/release-state.md)

[#1069]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1069
[#1076]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1076
[#1077]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1077
[#1078]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1078
[#1079]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1079
[#1088]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1088
[#1092]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1092
[#1093]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1093
[#1094]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1094
[#1095]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1095
[#1097]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1097
[#1100]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1100
[#1101]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1101
[#1102]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1102
[#1105]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1105
[#1106]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1106
[#1108]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1108
[#1164]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1164
[#1284]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1284
[#1350]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1350
[#1429]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1429
[#1471]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1471
[#1474]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1474
[#1475]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1475
[#1537]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1537
[#1539]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1539
[#1546]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1546
[#1567]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1567
[#1608]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1608
[#1609]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1609
[#1610]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1610
[#1615]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1615
[#1657]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1657
[#1658]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1658
[#1565]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1565
[#1629]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1629
[#1829]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1829
[#1614]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1614
[#2117]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2117
[#2118]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2118
[#2139]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2139
[#2140]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2140
[#2141]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2141
[#2143]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2143
[#2232]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2232
[#2130]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2130
[#2328]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2328
[#2346]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2346
