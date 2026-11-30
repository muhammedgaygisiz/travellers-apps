# Architecture - Auth

## Purpose

Auth establishes user identity for app access, profile creation, user-scoped data, analytics identity, and backend callable authorization.

## Main Flow

```text
User authenticates
|
AuthService tracks current user
|
Routes are guarded
|
Profile data is created or loaded
|
Store and API services use user identity
|
Backend callables validate request.auth where required
```

## Auth Surfaces

- `AuthService` wraps Capacitor Firebase Authentication, and reports when the
  persisted session has been restored so nothing decides on the current user
  before that answer exists. Since issue [#1101] it answers **two** questions
  rather than one: `getUser()` is "is somebody signed in", which every caller
  that writes a document for the current account needs, and `getMember()` is "is
  a BiteTribe member signed in", which the route guards need. See Anonymous
  Guests below.
- `signInAsGuest()` signs in anonymously, and only from the table-scan flow. It
  keeps an existing session rather than replacing it, so a member who scans a
  code orders as themselves.
- `withAuthRoutes` provides shared auth routes. `{ registration: false }` drops
  the registration route and the login page's Sign Up button; the Admin,
  Business and Bite Creator apps all pass it, so an account is made in the
  BiteTribe app only (`RD-UR-13`, [#2330]).
- `authGuard` protects authenticated routes.
- `REQUIRED_ROLES` is the set of roles an app admits, any one of which is enough
  to sign in; sign-in fails generically when the account holds none of them.
- `roleGuard(...roles)` backs that up on the routes for restored sessions and
  revoked roles.
- `setUserRoles` is the admin-only callable that writes roles, and
  `grant-role.mjs` is the service-account bootstrap behind it.
- `documentOwnerGuard({...})` admits only the account named on the document a
  route addresses. `roleGuard` answers _which app is theirs_; this answers
  _which document is theirs_, which the role cannot: every restaurant holds
  `business`, so the role alone opens every restaurant's edit form. The
  business app puts it on `restaurant/:restaurantId` and its menu route
  (issue [#1079]). It fails closed - a read that is rejected, empty, or missing
  the owner field is a refusal - and it refuses with a toast and a redirect
  rather than an error screen, naming nothing about who does hold the document.
- `startGuard` controls the start route. Like `authGuard` it asks for a member:
  a guest holding an anonymous session belongs on the welcome page, and bouncing
  them to Home would be bouncing them into an account they do not have.
- `RequestedUrlService` holds the URL a visitor asked for while auth redirected
  them, so signing in returns them to it instead of to Home.
- `createUserOnAuthCreate` initializes profile-related backend behavior.
- `updateLastSeen` records activity through a legacy callable for older app versions.
- `updateUserMetadata` records current app activity and client version/build metadata through a callable.
- `syncEmailVerificationStatus` mirrors Firebase Auth verification state into the public user document on app start/resume.
- `resendEmailVerification` lets eligible email/password users request a Firebase email verification link through the backend.
- `sendEmailVerificationReminders` sends monthly backend reminders for eligible unverified email/password accounts.

## Cold Start Rules

- On the web, `getCurrentUser()` answers from `auth.currentUser`, which is still
  null while the persisted session is read out of IndexedDB. A cold load
  therefore starts with a signed-in visitor looking signed out.
- The conclusive answer is the first `authStateChange` event, which arrives for
  a signed-out visitor too. Guards and gates wait on that, bounded, rather than
  on a fixed delay. Native SDKs answer from an already-restored session, so
  their first answer is taken as final and startup timing is unchanged there.
- Angular runs a route's `canActivate` guards alongside each other, not one
  after the other. Every guard that reads the current user has to wait for
  restoration itself; waiting in `authGuard` alone does not protect the guards
  running next to it.
- **Stuck browser storage gets a screen of its own** ([#2253]). On the web the
  session lives in IndexedDB (`firebaseLocalStorageDb`), and an open of that
  database that never finishes - another tab of the app holding it through a
  pending delete or upgrade - leaves Firebase Auth unanswered for good: no
  session is restored, every sign-in waits behind it, and nothing fails or
  logs. When Auth has not answered within the restore bound
  (`AUTH_RESTORE_TIMEOUT_MS`, 5 s), or an email sign-in hits its 30 s bound,
  `AuthStorageHealthService` opens that database itself with a 3 s timeout. If
  it does not answer, every web app replaces its pages with
  `AuthStorageGateComponent` - what is wrong, close the other tabs, a reload -
  in the same place the App Check gate takes. The gate lifts by itself when
  Auth answers after all. A slow start whose storage answers changes nothing.
  The probe never creates the database and closes any connection it gets.
  Native apps are skipped: their web view has no second tab to hold it.
- A guard that redirects away from a requested URL remembers it, and a guard
  that resolves a visitor into the app hands it back. That keeps a shared Bite
  link alive across the whole entry chain. See the Shared Link Entry Contract in
  [UC - Inspect Bite Details](../use-cases/uc-inspect-bite-details.md).

## Anonymous Guests

A guest who scans the QR code on a restaurant table signs in anonymously
(issue [#1101], `RD-TS-4`). This is the one place in the product where a session
exists without anybody having decided to join BiteTribe, and three things follow
from that.

**The uid is the point, not the anonymity.** A table session has to belong to
somebody: it is what `firestore.rules` matches the session document against, so
the guest's phone can subscribe to its own session directly instead of polling a
callable, and it is what `linkWith*` upgrades in place ([#1657]), so the guest who decides
at the end of the meal to keep the Bite they just ate does not lose the session
that knows what they ordered. The alternative - a server-issued secret the
client replays - was refused for exactly that: with no uid, every guest read
needs a callable.

**An anonymous account is not a member.** `authGuard` and `startGuard` ask
`getMember()`, which answers `null` for one, so an anonymous session cannot
carry a guest into the feed, the gallery or a profile page with nobody behind
it. `isLoggedIn$` is the same answer. The table route is public and carries no
auth guard, so the scan itself is unaffected. `getUser()` deliberately keeps its
old meaning, because its twenty-odd callers are asking the other question and
are right to: an anonymous guest does have a uid, and their session is written
against it.

**No profile document is written.** `createUserOnAuthCreate` returns early for
an account with no identity provider, so a scan does not put a member with no
name, no email and no photo into the collection every count, every search and
every follower list reads - one per scan, including the scans that are somebody's
script. The document is deferred rather than lost: upgrading the account keeps
the uid and takes the ordinary sign-up path. An absent email is **not** the
signal used, because an account created with a phone number has none either and
is a member.

What is left behind is a Firebase Auth record per guest who never registers.
That is the accepted cost of the decision, and it is recorded rather than solved.

## Roles And Authorization

Authentication answers _who is signed in_. Authorization answers _which app is
theirs_, and until issue [#1469] nothing answered it: `authGuard` was the only
check on either privileged app, so any BiteTribe account could open the business
app and run the operational migrations in it.

- A role is a Firebase Auth **custom claim** carried in the ID token. Claims are
  written only by the backend, so a client cannot forge one.
- The authorization vocabulary is three roles, defined in [User Roles](../product/user-roles.md). Two of
  them are claims in the code today; Bite Creator is the absence of a claim.
- Two claims exist: `admin` for BiteTribe Operators, `business` for a restaurant
  that has been granted maintenance rights. They are separate rather than a
  hierarchy — an operator account is not a restaurant, and granting it
  restaurant rights by implication would defeat the ownership gate for exactly
  the accounts most able to break it. **Settled, not open**: issue [#1164] asked
  which of three ways out to take, and `RD-UR-6` answers it. The answer now
  holds in all four places the issue named — the claim checks in the callables,
  the sign-in gate, the route guards, and the Firestore rules of [#1078], where
  the Operator appears as an explicit `admin` clause.
  **This is about claims, not capability.** By `RD-UR-6` in [User Roles](../product/user-roles.md) the
  Operator does maintain every Restaurant, claimed or not — through the Admin App
  and an `admin` allowance in the rules, never by holding `business`.
- They live in one array under one claim key, `roles`, because Firebase caps the
  whole custom-claim payload at 1000 bytes and reserves a fixed set of names.
- `setUserRoles` writes them for an operator, and it requires the caller to
  already hold `admin`. It is no longer the _only_ writer: `addRestaurantStaff`
  and `removeRestaurantStaff` write `staff` for a restaurant owner acting on a
  restaurant it holds (issue [#1537], below). Those two write nothing else, and
  the split is deliberate — widening `setUserRoles` to a business caller would
  let one write `admin`, because it replaces the whole role set. `listUsersWithRoles` is its read counterpart,
  also admin-only, and reads Firebase Auth rather than the `/users` collection
  because a claim is not a document — `searchUsers` cannot answer "who is an
  admin" at all. Both back the admin app's user management. It replaces the whole role set, so revoking is
  granting with the role left out, and it refuses to let an admin drop their own
  `admin` role.
- `grant-role.mjs` is the way in and the way back. The first operator account
  has no admin to grant it one, and if every `admin` were lost the tool that
  grants roles would be unreachable. The script runs on service-account
  credentials and deliberately checks nothing, because holding those credentials
  already means holding the project.
- **The role is checked at sign-in, and a missing role fails the login.** The
  sign-in effects verify `REQUIRED_ROLES` before dispatching `loginSucceeded`,
  end the session, and report the same generic
  `something-went-wrong-please-try-again` a wrong password produces. Signing an
  account in and then refusing it a page would tell whoever is trying that the
  password was right, that the account exists, and which role guards the app. A
  generic failure tells them nothing.
- `REQUIRED_ROLES` is an injection token bound per shell: `business` and `staff`
  in the business app, `admin` in the admin app, `creator` in the Bite Creator
  app (issue [#2328]), **unbound in the consumer app**. An unbound token, and a bound-but-empty list, both mean "no role
  required" rather than "no role granted", which is what keeps the consumer app
  ungated.
- **The roles an app admits are alternatives, not a hierarchy.** The business
  app takes two because a staff account holds `staff` and **not** `business`.
  Any one of the listed roles admits the account; what it may then _do_ is
  narrower and belongs to the rules of issue [#1078] and the scoped dashboard of
  [#1079], not to the door. Both have landed. [#1078] gives `staff` **no write
  authority at all**, and [#1079] scopes the list and the edit routes by
  `Restaurant.ownerUserIds` \- which never names a staff account.
  **A staff account still opens the business app to an empty list**, and
  [#1537] did not change that. It wrote the record of which restaurant a staff
  account works at, which was the thing that did not exist; it deliberately did
  not make anything read it, because what a staff account may see and do is
  [#1079]'s scope and [#1078]'s, and reopening either from inside a grant surface
  would have been two changes in one. The role and the association are now
  writable by the right caller; making them mean something is the work that is
  left.
  **That work is done as of [#1097], and the empty list is still there.** The
  fix was not to widen the dashboard but to stop routing a staff account to it:
  `staffEntryGuard` on `/dashboard` reads `/restaurantStaff/{uid}` and
  redirects to `restaurant/{restaurantId}/tables`, the surface [#1093] and
  [#1094] built. A guard rather than a second `AFTER_LOGIN_PAGE`, because that
  token is one string for the whole app while the answer depends on the
  account - and because a guard also covers the restored session and the
  bookmark, which a redirect inside the sign-in effect would have missed. It
  refuses nothing: an owner has no association, an unreadable one falls through
  to the dashboard, and `roleGuard` on the same route remains the gate. The
  permission set it fixed is in [User Roles](../product/user-roles.md).
- `roleGuard(...roles)` is the backstop, not the primary gate. Sign-in already
  refuses these accounts, so it fires only for a session restored on startup
  (which reports itself as a successful login without running the sign-in
  effect) or a role revoked mid-session. It reaches the same outcome: end the
  session, raise the generic failure, return to `/login`.
- **There are two gates, and widening one is not widening the app.** They are
  independent: `REQUIRED_ROLES` refuses the sign-in, `roleGuard` covers the two
  paths that never run the sign-in effect. Issue [#1075] widened the guard alone
  and the unit tests were green, because each gate's tests only exercise its own
  gate; the staff account was still turned away at the door, and the only thing
  that showed it was signing one in against the emulator. **A change to which
  roles an app admits has to touch the shell's `REQUIRED_ROLES` and the routes'
  `roleGuard` together, and be proven by a real sign-in.**
- Neither path is the authorization answer. Every privileged callable re-reads
  the claim from the token Firebase verified; the client half only decides what
  a browser is shown.
- **Every HTTP endpoint is classified, and the classification is a test.** A
  callable runs with admin credentials, so no Firestore rule constrains it and
  "an authenticated caller" is not an authorization decision - it is the absence
  of one. Each endpoint in the functions source is named in
  `src/__specs__/callable-authorization.spec.ts` as `operator`, `authenticated`
  `restaurantAuthority`, `authenticated` or `public`, and the spec fails when an
  operator endpoint does not call `requireAdmin`, when a consumer path does, or
  when a new endpoint is added that nobody classified. Nine are operator-only:
  `setUserRoles`, `setUserBlocked`, `setUserSubscriptionTier`,
  `listUsersWithRoles`, `verifyRestaurantCandidate`, `backfillBiteAddress`,
  `backfillReviewTimestampsCallable`, `clusterRestaurantCandidateForBite` and
  `sendNewVersionNotification`.
  Five are public, each because the person opening it has no account yet and the
  endpoint reads nothing an account would gate: `handleSharedLinkToBite`, the
  redirect a shared Bite link resolves through; `resolveTableQrToken` and
  `loadPublicMenu`, the scan and the menu behind it; `handleDownloadLink`,
  the `bitetribe.app/download` store redirect from issue [#1628]; and
  `renderCityPage`, the published city landing pages from issue [#1489], which
  serves only a `published` document and writes nothing. See issue
  [#1472].
  `loadPublicMenu` stayed public when issue [#370] gave its address a printed code
  and an associated-domain entry. A code in a restaurant's window is read by
  people with no account and no intention of having one, so the endpoint is
  attested by App Check and by nothing else; what keeps it narrow is not a session
  but what it will answer for - only a restaurant a business account holds
  (`RD-PM-5`), and only three of its fields.
  **`restaurantAuthority` is the class issue [#1537] added**, and it is narrow on
  purpose: a callable that acts on one restaurant, admits `business` or `admin`,
  and then decides for itself which restaurants that reaches. The spec can check
  the door — it fails an endpoint in this class that does not call
  `requireAnyRole`, and one that calls `requireAdmin` and so shuts the owner out
  of its own surface — but not the second half, which is why the class covers
  three endpoints rather than becoming the default for anything a restaurant
  calls.
- A cached ID token can be an hour old, so both paths retry once against a
  freshly minted token before rejecting. That is what keeps a role granted
  moments ago from turning away the account it was granted to.
- `endRejectedSession()` is used rather than `logout()`. `logout()` reloads the
  document, and the reload would wipe the NgRx store that carries the failure
  message the login page shows.
- The role gate shipped **hard, with no backfill**. An account that could sign
  into the business app before the role existed cannot now unless an operator
  granted it. See issue [#1469] for the reasoning.

## Staff On A Restaurant

Granting `staff` is the one role change a BiteTribe operator does not make.
Issue [#1537] gives it to the account holding the restaurant, because staff turns
over with ordinary hiring and a restaurant that has to open a support
conversation for every new waiter will either wait or share a login.

- **Two writes, and neither may exist without the other.** The role is a custom
  claim; the association is `/restaurantStaff/{uid}`, one document per staff
  account naming the restaurant. The role alone is an account inside the
  business app with nothing to do there; the association alone grants nothing.
- **The document's name is the "one restaurant per staff account" rule.** A
  second restaurant has nowhere to be written. More than one is out of scope
  until [#1079] shows whether it is needed, and this shape means allowing it is a
  schema change somebody makes on purpose rather than a state the data drifts
  into.
- **It is a collection of its own, not a `staffUserIds` array on the
  restaurant.** `/restaurants` is readable by every signed-in account, so an
  array there would publish each restaurant's staff list to the consumer app.
  The rules on the new collection admit three readers — the account itself, the
  operator, and the account holding the restaurant — and no writer at all.
- **The caller's authority is read from Firestore, not from the token.**
  `Restaurant.ownerUserIds`, written by [#1077] and read by [#1078]'s rules. A
  revoked assignment therefore stops authorising immediately rather than at the
  end of the token's hour, and there is no claim copy to disagree with the
  document. The check is repeated inside the transaction, so a revocation
  between the check and the commit refuses the write.
- **An operator is admitted too**, by `RD-UR-6`: it maintains every restaurant,
  claimed or not. That is the way back for a restaurant that removed its last
  account with access, and it is why the callables are classified
  `restaurantAuthority` rather than `operator`. The surface is on the admin
  app's restaurant-ownership page, next to the assignment it depends on.
- **`admin` and `business` are untouchable through these callables**, in both
  directions. Nothing in the payload names a role, so there is no way to grant
  either; and an account holding either is refused as a target, so a restaurant
  owner cannot strip an operator's `admin` by naming them as staff to remove.
- **"One transaction" is delivered by ordering, not by one commit.** Firebase
  Auth and Firestore cannot share a transaction, so the pair is ordered so that
  the failure between them is the harmless one: a grant writes the association
  first, a removal drops the role first, and each undoes its first write if the
  second throws. The invariant held is **the role never exists without the
  association** — the state with consequences. The Firestore half is a real
  transaction, which is what stops two callers writing an association each.
- **A removed account keeps its session for up to an hour**, the ID token's
  lifetime, and is then returned to the login page by `roleGuard` rather than to
  a broken screen. It is the same window blocking an account has, and both
  surfaces say it out loud rather than implying the removal is instant.
  **The hour buys no access, and [#1097] proved it.** `worksAt()` in
  `firestore.rules` requires the claim **and** the `/restaurantStaff/{uid}`
  document naming that restaurant, and the removal deletes the document
  immediately - so the stale token still says `staff` and reaches nothing. The
  rules suite asserts exactly that: with the claim on the context and the
  association deleted, every read the role had is refused, while the ordinary
  reads any signed-in account has are untouched. What the hour still costs is
  the sign-out, not the data.
- **The target is an existing account, found by email.** That is the identifier
  the restaurant has. An email invitation that creates an account is a separate
  problem with its own abuse surface and is out of scope. `not-found` on an
  unknown address is account enumeration by a caller already trusted with
  granting a role, and it is accepted: the alternative is a grant that silently
  does nothing when an address is mistyped.
- **Deleting the account deletes the association with it.** The claim goes with
  the Auth record; the document would not, and the surviving half is a row in
  its restaurant's staff list naming a uid nobody can look up and its owner
  cannot remove — removal resolves the same deleted account. `deleteOwnAccount`
  clears it as part of the cascade, and `delete-own-account.ts` imports the
  collection name from the module that owns it rather than repeating the
  string.
- **`listRestaurantStaff` is a callable rather than a client query.** The rules
  do allow the owner to read one association document, but authorising a
  _collection_ query that way costs a `get()` on the restaurant per result — and
  the email behind each uid lives in Firebase Auth, which no client query
  reaches. The boundary is enforced in both places; the callable is the
  ergonomic path.

The **backend** half of authorization is issue [#1078], deliberately kept out of
the change that introduced the roles and delivered on its own branch.
`firestore.rules` no longer grants read and write on every document to every
authenticated user: every write is scoped by the account named on the document,
and the four restaurant ownership fields are writable by no client at all. See
the rules section on [Architecture - Firebase](firebase.md) for the contract, the test
suite and the deploy.

**The rules deploy from CI, on every push to `develop`.** The
`deploy-firestore-rules` job publishes `firestore.rules` and `storage.rules`
together and needs the rules emulator suite, so merging [#1078] is what changes
production. Issue [#1567] moved the deploy there; it was a workstation command
until then, and the role gate sat over an open database for as long as nobody
ran it. `storage.rules` deploys in the same job and has been scoped by owner
since [#1350].

## Operator Audit Trail

What an operator did is recorded in Cloud Logging and nowhere else. There is no
in-app audit surface and none is planned at this scale: with two operators, the
cost of reading the trail is project access, and epic [#1471] took that over
building and maintaining a second record of the same events.

The decision is only worth taking while the logs are usable. A trail that has to
be read three different ways is not a trail, and by the time eight operator
callables existed there were three names for the actor - `callerUid`,
`requestedBy` and `uid` - and two callables, `verifyRestaurantCandidate` and
`clusterRestaurantCandidateForBite`, that named no actor at all. Issue [#1477]
gave every operator action one shape.

- **Two entries in the trail are not operator actions.**
  `addRestaurantStaff` and `removeRestaurantStaff` are performed by a
  restaurant owner as often as by an operator, and they change what an account
  may do exactly as `setUserRoles` does. They log through the same helper, so
  "everything done to this account" keeps one answer — which is what [#1477]
  bought. `callerRoles` is what says which kind of caller acted.
- **The shape lives in `functions/src/functions/shared/operator-log.ts`**, and
  `logOperatorAction` is the only way an operator action reaches the logs. The
  actor is read off the request inside the helper rather than passed to it, so
  it cannot be forgotten and cannot be anything other than the identity Firebase
  verified. Call it after `requireAdmin`, which is what makes `request.auth`
  certain.
- **The fields are structured, never interpolated into the message.** Cloud
  Logging indexes `jsonPayload` paths, so `jsonPayload.targetId="abc"` is a
  query and the same value inside a formatted string is a substring scan.

  | Field            | Meaning                                                                                                                                        |
  | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
  | `operatorAction` | The callable's name. Both "this is an operator action" and "which one", so one field carries the marker and the filter.                        |
  | `callerUid`      | The operator. Named for what `setUserRoles` and `setUserSubscriptionTier` already wrote, so entries from before [#1477] answer the same query. |
  | `callerRoles`    | The roles their verified ID token carried at the time.                                                                                         |
  | `targetType`     | `user`, `bite`, `restaurantCandidate`, `review` or `appInstallation`. An id alone does not say what it identifies.                             |
  | `targetId`       | The one record acted on. Absent from an action that operates on a whole collection, rather than answered with something invented.              |
  | `outcome`        | `started`, `succeeded` or `failed`. A `started` with no `succeeded` is an action that crashed or timed out, which the trail should still show. |
  | `reason`         | Why, where the action takes one. Required by `setUserSubscriptionTier` and `deleteBiteAsOperator`; absent elsewhere.                           |
  | `details`        | Everything action-specific, nested under one key so it cannot compete with the fields every action shares.                                     |

- **One field name per concept, and the spec enforces it.**
  `src/__specs__/operator-action-logging.spec.ts` fails the build when a
  privileged callable — one guarded by `requireAdmin` or `requireAnyRole` —
  does not call `logOperatorAction`, and when any callable
  writes `callerUid`, `callerRoles`, `requestedBy` or `targetUid` as a key of
  its own - which is what building a second audit shape by hand looks like. A
  read-only operator endpoint is exempt by being named in the spec, and
  `listUsersWithRoles` is the only one: a read leaves nothing to audit, and the
  admin app lists accounts often enough that logging it would bury the writes.
  `listRestaurantStaff` is exempt for the same reason.
- **The queries the trail exists to answer**, in the Logs Explorer:

  ```text
  jsonPayload.operatorAction:*                       every operator action
  jsonPayload.targetId="<uid>"                       everything done to an account or Bite
  jsonPayload.callerUid="<uid>"                      everything one operator did
  jsonPayload.operatorAction="setUserRoles"          one kind of action
  ```

  **Entries written before [#1477] name the target `targetUid`, not `targetId`,**
  so a `targetId` query silently misses them. `callerUid` is unaffected, which
  is why it kept its name. Real examples exist: three
  `setUserSubscriptionTier` grants on 2026-09-06, the day before the deploy.
  Until the oldest of them ages out of the retention window, ask for both:

  ```text
  jsonPayload.targetId="<uid>" OR jsonPayload.targetUid="<uid>"
  ```

  This is the one place the shape genuinely replaced rather than formalised what
  was there, and it was unavoidable: [#1474] targets an account and [#1475] a
  Bite, so a user-specific field name could not carry both.

- **One action's entry is the record of something that no longer exists.**
  `deleteBiteAsOperator` deletes the Bite outright, so its `succeeded` entry
  carries the Bite's name, its author's uid and the Storage objects that were
  removed inside `details` — there is no document left to look any of them up
  in. Every other operator action leaves its target behind to be inspected, and
  this is why the trail's retention window is the real bound on how long a
  removal can be explained.

- **The trail expires, and the retention window is what bounds it.** Cloud
  Logging keeps the `_Default` bucket for 30 days on Google's default setting
  and `_Required` for 400, and operator actions land in `_Default`. **This has
  not been confirmed against the `bite-tribe` project's own configuration** -
  neither `gcloud` nor the Firebase CLI is installed on the maintainer
  workstation, so it needs one look at Logging - Logs Storage in the console.
  Until someone does, treat 30 days as the assumption the logs-only decision
  rests on rather than as a checked fact. An audit question older than the
  window has no answer at all, which is the part of this decision that has to be
  revisited if the operator team grows.

## Blocking An Account

Blocking is Firebase Auth's `disabled` flag and nothing else. Firebase enforces
it, so a block needs no Firestore rule and no check in app code — which is what
made it a whole feature rather than the first half of one. `setUserBlocked` is
the admin-only callable behind it, and issue [#1474] is the reasoning.

- **Firebase closes the doors it owns, and only those.** A sign-in by a blocked
  account is refused with `auth/user-disabled`, and a refresh cannot mint a new
  ID token. Neither recalls the ID token a client already holds.
- **A live session therefore survives a block for up to an hour.** That is the
  ID token's lifetime, and it is accepted rather than solved.
  `revokeRefreshTokens` is called alongside the disable so the revocation time
  is recorded and any caller verifying with `checkRevoked` rejects that token
  at once — no callable does today, which is why the window is stated rather
  than assumed away. It is not called when unblocking: that would sign an
  account out of a session it does not have.
- **The operator surface says the hour out loud**, on the form and in the
  confirmation, because an operator acting on abuse needs to know the block is
  not instant.
- **Blocking removes nothing.** The account's Bites, reviews and restaurants
  are untouched. Removal is a separate operator action with its own log entry
  (issue [#1475]), by decision: one action with hidden consequences is harder to
  reason about and harder to undo.
- **An operator may not block themselves**, and the callable refuses it rather
  than the UI alone. Only an admin can unblock, so the last one to block their
  own account takes the tool that would let them back in with them, and the
  recovery is `grant-role.mjs` with service-account credentials. It is the
  lockout shape `setUserRoles` already refuses for admin self-demotion.
  Blocking a _different_ operator is allowed: another admin can undo it, and
  refusing it would mean an abusive operator account could not be stopped by
  the tool built to stop accounts.
- **A blocked admin can unblock themselves inside that same hour**, because the
  callable verifies the ID token without `checkRevoked`. It follows from the
  window above rather than being a separate hole, and it is why blocking an
  operator is not a substitute for revoking their `admin` role.
- **The refused sign-in stays generic, deliberately.** `auth/user-disabled`
  reaches the login page as "Something went wrong. Please try again.", the same
  line every other refused sign-in produces, and that is the contract rather
  than a gap. An account-state message would confirm to whoever typed the
  address that it is a registered BiteTribe account and that the password was
  right, and on the shared login component it would give a blocked account a
  different answer from a role-refused one — the distinction the role gate
  exists to hide. It is the rule already stated above for a missing role, and
  it applies here for the same reason. Issue [#1534] proposed the opposite and
  was closed as not planned. What [#1474] did have to verify is that the app does
  not present the refusal as a crash or a silent failure: it catches the error,
  releases the form and shows the failure, confirmed against the Auth emulator.

## Supported Auth Modes

- Email and password.
- Password reset email for email/password accounts.
- Google account.
- Apple account.
- Email verification.
- Logout.

Email verification is non-blocking. Password-only accounts require verification prompts and reminders; accounts with trusted Google or Apple provider links are considered verified enough for this lifecycle. Unknown provider combinations are logged but do not receive automatic reminders.

## Provider Data Rules

See [issue-1385](../history/records/issue-1385.md) for what reading these positionally cost.

- `user.providerData` is **not** the same list on every platform. The Android
  SDK includes Firebase's own reserved record - `providerId` of `firebase`, the
  user itself rather than a sign-in method - alongside the real providers; the
  web and iOS SDKs list linked providers only.
- Anything deriving a sign-in method reads the first entry that is not that
  reserved record, never `providerData[0]`. Positional reads look correct on the
  web, where they are developed and tested, and identify every Android account
  as unknown in production.
- Code that branches on the resolved provider treats "not recognised" as a
  reason to fall back to email and password, not as a reason to attempt a
  provider flow. An unmapped id is the expected outcome of an SDK change, and it
  must not be able to make a user-facing flow unreachable.

## Sign-In Feedback Contract

See [issue 1273](https://github.com/muhammedgaygisiz/travellers-apps/issues/1273) for the reasoning. Sign-in is not fast - it is a network
round-trip, auth-state propagation, and the guard chain - so it reports itself
the same way registration does rather than inventing a second pattern.

- The pending state is store state, not component state. `authenticationPending`
  in the auth reducer is raised by all three sign-in entry points (email and
  password, Google, Apple) and lowered by every outcome: success, failure, a
  cancelled provider sign-in, a sign-in the App Check gate took over, and
  logout. The login page reads it through `selectLoginPending` and
  `StoreService.loginPending`.
- While it is raised the page runs the header progress bar, the submit action
  locks behind a pending label with a spinner, and the provider buttons lock
  with it. All three actions guard themselves in code as well, because a tap
  can be queued between the click and the flag turning on.
- A new sign-in clears the previous failure, so a retry is not shown spinning
  underneath a stale error. The failure itself still surfaces exactly as before.
- **The start page is a second place provider sign-in starts** (issue
  [#1714]). It offers "Continue with Google" and "Continue with Apple" on every
  platform and calls the same `StoreService` methods as the login page, so it
  gets the same pending lock and the same routing afterwards: `/start` is an
  auth entry page. Its error line shows `loginFailed` only for a sign-in the
  page itself started, because the flag is global and a rejection left over
  from `/login` was not caused by anything on the start page. On iOS Apple
  comes first, on Android and the web Google does.
- **A provider sign-in that fails says so, and only a dismissal is silent**
  (issue [#1622]). Every Google or Apple rejection reports `loginFailed` - the
  same state and the same message a wrong password produces - and is logged
  with its Firebase code. A popup the user closed or a sheet they swiped away
  reports `loginCancelled`, which releases the form and nothing else, because
  the user knows what they did. Before this both ended in `registrationFailed`,
  which sets nothing the login page renders, so a refused sign-in left the page
  looking exactly as it did before the tap.
- **A dismissal is recognised by its code where there is one, and by its
  message only where there is not.** The web SDK reports `auth/popup-closed-by-user`,
  `auth/cancelled-popup-request` or `auth/user-cancelled`, and the iOS plugin maps
  its web-context errors onto the first two. The native provider SDKs refuse
  before Firebase is asked anything, so their cancellations carry **no code**:
  Google on iOS says _canceled_, Sign in with Apple on iOS says only
  `AuthorizationError error 1001`, and Android says _canceled_ or _cancelled_,
  or `12501` from the legacy Google client. A Firebase code outside the
  cancellation set is a rejection whatever its message says.
- **The failure is deliberately the generic one.** An account without the role
  the app requires is refused exactly like a wrong password, so nothing tells
  the two apart (issue [#1469]), and a message naming the control that refused a
  sign-in would give an operator nothing to act on. The one exception is an App
  Check refusal, which is not a login failure at all: the readiness gate takes
  the screen - see [Architecture - Firebase](firebase.md).
- The email/password round-trip is bounded at 30 seconds and a timeout reports
  itself as a normal login failure. A timeout also asks whether the browser's
  storage is stuck, and raises the storage gate when it is (see Cold Start
  Rules). The form is locked while the request runs,
  so a request that never settles would otherwise lock the form with it. The
  native provider sheets are deliberately unbounded: the user is typing a
  password in someone else's UI there.
- The sign-in effects are `exhaustMap`, so a duplicate action is dropped rather
  than racing a second credential submission.

## Code Anchors

```text
libs/common/ta-firestore/src/lib/auth.service.ts
libs/common/ta-firestore/src/lib/auth.guard.ts
libs/common/ta-firestore/src/lib/role.guard.ts
libs/common/ta-firestore/src/lib/ngrx-store/effects.ts
libs/common/ta-firestore/src/lib/auth-storage-health.service.ts
libs/common/ta-firestore/src/lib/auth-storage-gate/auth-storage-gate.component.ts
libs/common/utils/src/lib/user-role.ts
libs/common/ta-firestore/src/lib/start.guard.ts
libs/common/ta-firestore/src/lib/requested-url.service.ts
libs/bite-tribe/onboarding/guards/src/lib/onboarding.guard.ts
libs/bite-tribe/onboarding/guards/src/lib/onboarding-completed.guard.ts
libs/common/ui/auth
libs/bite-tribe/shell/src/lib/routes.ts
libs/bite-tribe-business/shell/src/lib/routes.ts
libs/bite-tribe-admin/shell/src/lib/routes.ts
apps/bite-tribe-firebase/functions/src/functions/shared/roles.ts
apps/bite-tribe-firebase/functions/src/functions/shared/operator-log.ts
apps/bite-tribe-firebase/functions/src/functions/shared/target-user.ts
apps/bite-tribe-firebase/functions/src/functions/users/set-user-roles.ts
apps/bite-tribe-firebase/functions/src/functions/restaurants/restaurant-staff.ts
libs/bite-tribe-business/staff/page/src/lib/component/restaurant-staff.component.ts
libs/bite-tribe-business/staff/data-access/src/lib/restaurant-staff-data-access.service.ts
apps/bite-tribe-firebase/functions/src/functions/users/set-user-blocked.ts
apps/bite-tribe-firebase/functions/src/__specs__/callable-authorization.spec.ts
apps/bite-tribe-firebase/functions/src/__specs__/operator-action-logging.spec.ts
apps/bite-tribe-firebase/scripts/grant-role.mjs
apps/bite-tribe-firebase/functions/src/functions/users/create-user-on-auth-create.ts
apps/bite-tribe-firebase/functions/src/functions/users/update-last-seen.ts
apps/bite-tribe-firebase/functions/src/functions/users/update-user-metadata.ts
apps/bite-tribe-firebase/functions/src/functions/users/resend-email-verification.ts
apps/bite-tribe-firebase/functions/src/functions/users/sync-email-verification-status.ts
apps/bite-tribe-firebase/functions/src/functions/users/send-email-verification-reminders.ts
```

## Current Limitations

- Onboarding after registration is still a product gap.
- Public/private profile intent needs clearer user guidance.
- Backend callable auth checks need to remain consistent as more write/query logic moves server-side.
- Ownership, not the role, is what the Firestore rules enforce ([#1078]). An account that holds `business` but is assigned no restaurant can write no restaurant, which is the intended boundary rather than a gap. `storage.rules` is scoped the same way since [#1350]: an image is written only by the account that owns its document, or by an operator.
- The rules deploy from CI on every push to `develop` ([#1567]), so a merged rules change is live without a further step. Deploying by hand is still how a rollout is watched or a rollback is made.

[#1075]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1075
[#1077]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1077
[#1078]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1078
[#1079]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1079
[#1093]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1093
[#1094]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1094
[#1097]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1097
[#1101]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1101
[#1164]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1164
[#1350]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1350
[#1469]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1469
[#1471]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1471
[#1472]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1472
[#1474]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1474
[#1475]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1475
[#1477]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1477
[#1534]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1534
[#1537]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1537
[#1628]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1628
[#370]: https://github.com/muhammedgaygisiz/travellers-apps/issues/370
[#1567]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1567
[#1657]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1657
[#1622]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1622
[#1714]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1714
[#1489]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1489
[#2253]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2253
[#2328]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2328
[#2330]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2330
