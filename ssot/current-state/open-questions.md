# Current State - Open Questions

**Last verified:** 2026-11-28

## Purpose

Open questions capture decisions that should become clear before or shortly after launch.

## Product Questions

- What onboarding steps most reliably lead a new user to create or save their first Bite?
- Which discovery entry point matters most for early users: feed, map, search, restaurant, profile, or BiteTrail?
- Which Bite quality signals should be required before launch, and which can be learned after launch?
- How should vacation usage and posting later be represented in the product?
- How much restaurant and menu context is needed for launch without drifting away from the dish-first product decision?
- Can a maintainer put their own tags on a restaurant? Nothing of the kind exists: there is no tag field on `Restaurant` and nothing in the business app writes one. The tags both restaurant pages already render are derived from Bites and belong to [UC - Browse Restaurants And Places](../use-cases/uc-browse-restaurants-and-places.md); a maintainer-set tag would be the restaurant describing itself rather than its diners describing it. It was the last idea left on the use case that carried "restaurant profile completeness", and it is recorded here because that page was deleted rather than because the idea was dropped. If it is wanted it needs an owning use case and a field; if not, nothing in the SSOT should describe it.
- What are the brand characters called, and what does a surface use one for? The seven committed in [issue 1482](https://github.com/muhammedgaygisiz/travellers-apps/issues/1482) carry the design export's filenames, which mix a historical term with national ones. The product shows them without a name, on the city pages and on the tribe's slide of the year-end recap. Still open: the vocabulary, and whether a character also becomes an avatar, a BiteTrail marker or an empty state. The four foodie types of the recap are named and are not part of the question. See [Marketing - Brand Characters](../marketing/brand-characters.md).
- Where does Leela appear? She is named as BiteTribe's main character and her reference artwork is cut from the street food comic, but only the comic uses her. Open: whether she stays a campaign character on social, or becomes the face of onboarding, empty states or the store screenshots - and the clean redraw that any of those needs. See [Marketing - Brand Characters](../marketing/brand-characters.md#leela).
- Which palette is the brand's, the logo's or the new characters'? The shipped `logo.svg` outlines a `#F0B967` cookie in `#55422A`; the seven characters use `#402810` over `#F8B850`. They read as one family at thumbnail size and as two drafts side by side, which the `Brand/Characters` Storybook page shows. Re-cutting the logo changes a mark that is already in both stores, so this is a decision rather than a cleanup.

## Glossary And Naming Questions

- Is the reaction on a Bite called a **Like** or a **Reaction**? Both wordings are permitted in [Glossary](../product/glossary.md) until this is decided. The concept is one reaction per user and Bite, chosen from three emoji, where choosing another replaces the previous one. The app's own onboarding copy already says "reactions"; the model, its fields and its counters say `likes`. Deciding late costs a rename of the user-facing copy **or** of the data model, and deciding it now costs neither.

## Restaurant Interaction Platform Questions

Post-launch. These belong to issue [#735] and its stage epics. Each blocks the stage named next to it, and the proposals recorded on the epics are proposals, not decisions.

Ownership, stage 0, issue [#1069]:

- What does an operator record as the reason for a restaurant ownership assignment, and what evidence backs it? There is no approval step to gate: [#1076] declined the self-service claim and the decision is settled off-system. Both `assignRestaurantOwner` and `revokeRestaurantOwner` require a reason and Cloud Logging is the only record they leave, so the reason _is_ the audit trail. See [UC - Own And Claim Restaurants](../use-cases/uc-own-and-claim-restaurants.md).
- What happens to a restaurant's Bites and menu when ownership changes or is revoked?

Table management, stage 2, issue [#1071]:

- Must staff confirm table occupancy, or can a guest scan occupy a table automatically? **Settled 13 September 2026 by `RD-TS-1`:** staff confirm, and a guest scan raises a pending signal instead of occupying anything. `RD-TS-2` adds that confirming _is_ the seating rather than a second action a host has to remember. Delivered by issue [#1101].
- Can guests choose a table themselves? **Partly settled by `RD-TS-1`:** a guest picks the table they are sitting at, by scanning the code glued to it, and that choice is a request rather than a booking. Whether staff can be asked for a _different_ table from the app is untouched and unowned.
- When is a table considered available again? Unchanged: a visit ends into `cleaning` and somebody has to look at the table. `RD-TS-5` settles the neighbouring question of when a **session** ends, which is not the same thing - a table with no live sessions is not thereby free.
- Who can close or reopen a visit? **Half settled.** Closing stays staff's: `leaveTableSession` ends one guest's session and deliberately touches neither the visit nor the table, because a guest who could end a visit could clear a table they were never sitting at. Reopening remains impossible by design - ending is one-way. Which staff may close is still open.

QR ordering, stage 3, issue [#1072]:

- Can multiple guests join the same table session? **Settled 13 September 2026 by `RD-TS-3`:** yes, and by construction rather than by a check - the join follows the one pointer at an open visit. Delivered by issue [#1101].
- Is an order shared by the table or separated by guest? **Settled 13 September 2026 by `RD-TS-9`, delivered by issue [#1103], and extended to the reading side by `RD-TS-12` on issue [#1104] - a guest's screen lists the orders their own phone sent and totals those, while the bill stays the party's and is settled at the table:** the _visit_ is shared and an _order_ belongs to one phone. One `TableOrder` per submission carries the `guestUserId` and `sessionId` that sent it, so the party shares a bill and the kitchen still gets a ticket per phone. Per-line attribution was refused, because a cart row merges repeated taps and un-merging it would give a round of the same beer one line per person.
- Can guests order without a BiteTribe account? **Settled 13 September 2026 by `RD-TS-4`, reopened on 17 September by issue [#1629] and closed again on 20 September by the same issue:** yes, through anonymous authentication. The holder of that session is now a _role_ rather than a description - `tableGuest`, written by the scan and granted by nobody (`RD-UR-9`) - which is what let the use case name its actor. A guest who registers during the meal keeps the session (`RD-TS-41`, issue [#1657]); one who signs into an account they already had takes the meal with them (`RD-TS-42`, issue [#1658]).
- **What may an anonymous session reach beyond the table it scanned? Settled 20 September 2026 by `RD-TS-37` and `RD-TS-38`, delivered by issue [#1565].** Nothing: `isMember()` takes the fifteen read clauses written for members, and the nineteen member callables refuse a token whose sign-in provider is `anonymous`. A uid minted by photographing a sticker reads its own table and no `/users` document, no Bite and no menu.
- **Does revoking or rotating a table code end the sessions it minted? Settled 20 September 2026 by `RD-TS-39`:** no. Revocation stops the next scan; a party already ordering keeps its session until the visit closes or it goes idle. Closing the visit is the floor's remedy for a party that should not be there.
- **What may one member read about another?** Partly settled. Issue [#1611] closed the leaderboard half - `/meta/leaderboard` and `/meta/leaderboardDaily` no longer cache email addresses. Issue [#1863] closed the private half: a private `/users` profile is readable by its owner alone. Still open: a **public** profile, its email included, and the follow graph of every account stay readable by any member, and nothing owns them.
- How are duplicate or fraudulent scans handled? **Partly settled.** A duplicate scan is now harmless rather than handled: the session document is named for the table and the guest, so one phone scanning one code twice addresses one document. The rate limit stays the per-instance one of issue [#1100], and a durable limit is still issue [#1107]'s.
- Can a QR code be used from outside the restaurant, and does that matter? **Settled 13 September 2026 by `RD-TS-1`:** it can, and it is bounded rather than prevented. A remote scan produces a pending session that cannot order and leaves the table's live state untouched, so what it costs the restaurant is one row on a screen.
- When does a table session expire? **Settled 13 September 2026 by `RD-TS-5`:** on visit close, or after `sessionIdleTimeoutMinutes`, defaulting to two hours. Expiry is a predicate the next reader persists rather than a scheduled sweep.
- **How are table changes handled after ordering has started? Settled 20 September 2026 by `RD-TS-43`, delivered on issue [#1072].** The number follows the party and the ticket keeps its own: `moveTableVisit` stamps `currentTableId` and `currentTableLabel` onto the sessions and orders of the visit, the guest's screen and the kitchen queue read the destination, and `tableId` goes on naming where the scan and the order happened - so the waiter walks to the right table and the pass still recognises its own ticket. A queue group holding orders from more than one origin names none.
- How are unavailable menu items communicated? **Settled.** Issue [#1100] answered the scan - a menu whose every dish is off resolves to `menuUnavailable` rather than to an empty screen, and issue [#1597] narrowed that to the scans an order was otherwise possible on. Issue [#1102] marked individual items in the browsing surface. Issue [#1103] closed the last gap: an unavailable dish keeps a visible row with a **disabled** add button rather than disappearing, because a dish that vanishes when the kitchen runs out reads as a menu that changed, and the cart and the backend both refuse it by name if a second entry point gets past the button.
- **Does a guest order the extras a menu offers, and where do those extras live? Settled 20 September 2026 by `RD-TS-35` and `RD-TS-36`, delivered by issue [#1598].** `Category.extrasBlock` had existed since before stage 3 with nothing rendering it, so the first half of the question was whether the block belongs on the category at all - "extra cheese" reads as a property of a pizza rather than of the Pizze section. It stays on the category, because the block's own description is the owner's sentence saying who the extras are offered with, which is what a paper menu prints once under a section; a variant takes its dish's extras. The second half is that an extra is now orderable on the same terms as a dish: its own id, a per-line snapshot of name and price, revalidation against the live menu, and two refusals of its own. What is deliberately still not expressible is an extra offered on only _some_ items of a category, and any option group with a cardinality rule - "choose one base" is a different model, out of scope on the issue and unowned.
- How are cancelled or incorrect orders corrected? **Settled 13 September 2026 by `RD-TS-16`, delivered by issue [#1105].** A correction is a staff-side cancellation carrying a reason, and the reason is **required** rather than merely possible: the queue asks for a sentence before it sends, `transitionTableOrderStatus` refuses a `cancelled` without one, and it refuses a reason on any other status - a reason attached to a served dish would be a second, contradictory account of what happened to it. Who may do it is whoever may operate the restaurant during service: the owner, an operator, and an account associated with that one restaurant, through the same `requireTableStateAuthority` a table transition uses. What is still not possible is editing an order, and deliberately - a bill that can be rewritten after the fact is a bill nobody can dispute.
- How are restaurant staff notified about new orders? **Settled 13 September 2026 by issue [#1105]**, as [epic-1072][#1072] proposed: an in-app queue plus a push, reusing the existing notification infrastructure. `notifyStaffOnNewTableOrder` fires on the order's **create** and on nothing else, resolves the owner and every account associated with the restaurant - the same two reads that decide who may act on it - and goes out through `sendLocalizedNotification`, so an installation with notifications turned off stays off and everybody is written to in their own language. It collapses per restaurant and table. What the settlement does **not** reach is delivery: the business app runs in a browser and `@capacitor/push-notifications` registers no token there, so a push arrives only on an installation of the consumer app signed into the same account. The queue's own listener and its per-device alert are what a tablet at the pass actually hears. Making the business app installable is unowned and belongs to whichever issue decides a staff account needs a phone.
- **How does a guest ask for a waiter, and how is that rate limited? Settled 13 September 2026 by `RD-TS-18`, `RD-TS-20` and `RD-TS-21`, delivered by issue [#1106].** Two kinds, `callStaff` and `requestBill`, one document per table per kind at a **derived** name - so a repeated tap addresses the signal that is already up, across phones as well as across taps, and "repeated taps do not create repeated signals" is a property of the address rather than of a check. The clock is the other half: a signal raised within a minute of the last one of that kind at that table is refused with the moment it may be asked for again, measured from when it was raised rather than from when it was answered so a restaurant is not punished for being quick. Asking for the bill also writes `awaitingPayment`, which closes the table's ordering. What this does **not** reach is a guest who has not been seated: a `pending` session is refused, because making that visible to the floor is issue [#1107]'s and two rows for one person waiting at the door is worse than one.
- **Where does a restaurant turn table ordering on? Settled 13 September 2026 by issue [#1102]: the restaurant profile page.** It carries two modes and not three - `enabled` is one boolean, and a scan with it off shows the menu either way, so "no table QR" is the absence of a floor plan rather than a setting. The `timeZone` is chosen there too, because the opening hours above it are read in it. **The staff-side pause is still unowned**, and is deliberately not on that page: it is an action during service rather than owner configuration, and the save carries an existing pause through untouched rather than clearing it. `sessionIdleTimeoutMinutes` (issue [#1101]) is also still unwritten, so every restaurant uses the two-hour default.
- **What should a scan at a menu-only restaurant do? Settled 13 September 2026 by `RD-TS-6`, delivered by issue [#1102].** It shows the way to the menu. `tableOrderingDisabled` and `orderingPaused` left the refusal list and became an ordering verdict on a scan that resolved; `restaurantClosed` stayed a refusal, because it is a statement about the restaurant rather than about ordering. Issue [#1597] finished the branch: `menuUnavailable` no longer refuses a menu-only scan either, because nothing was going to be ordered there.
- **Where do staff see a pending table session? Settled and delivered.** Issue [#1101] wrote the signal and issue [#1107] drew it: the order queue carries the waiting parties, one row per table, longest wait first. Issue [#1629] added the register beside it - every guest attached to a table, ended sessions dropped - and gave the operator the same question across every restaurant in the admin app (`RD-TS-44`).
- **Is staff confirmation mandatory or configurable? Settled by what shipped, and recorded here on 20 September 2026.** `RD-TS-1` made it unconditional - a scan at an unseated table is always `pending` - and nothing in the workspace configures it: issue [#1107]'s scope line proposing a per-restaurant switch was never built, and no restaurant document carries such a field. A restaurant that wants scans to seat parties by themselves is a new decision rather than a setting somebody forgot to wire up.

Visit summary and Bites, stage 4, issue [#1073]:

- **Does BiteTribe hold or route funds, or is payment always settled by the restaurant? Settled 21 September 2026 by `RD-TS-45`, recorded as [ADR-0004 Table Payment Model](../decisions/adr-0004-table-payment-model.md).** The restaurant settles. BiteTribe integrates no provider, touches no card data, holds and routes no funds, and issues no payout or refund - and `TableVisit.paymentStatus` therefore collapses from a provider's five states to `unsettled` and `settled`, written by staff. The scope is **table settlement only**: the monetization stages of issue [#1121] still sell through the app stores, where the store is merchant of record, and this settles nothing about them.
- **Which market is first, and what receipt and fiscalisation rules apply there? Dissolved by the answer above, and recorded as `RD-TS-46`.** What BiteTribe produces is a **visit summary** and never a receipt or an invoice: it makes no fiscal claim, so there is no first payment market to choose and adding a country costs nothing in this flow. The wording is part of the contract rather than a label - a surface that prints a tax line or numbers the document sequentially has made the claim the decision says BiteTribe does not make.
- **How is the summary delivered, and what does it cost a guest in personal data? Settled 21 September 2026 by `RD-TS-46`.** In the app, and optionally by email - asked once, at the **end** of the visit, where declining costs nothing. Asking at the scan was refused: it puts a personal-data question in front of a meal rather than after one. The address is used for that one send and stored nowhere, so the flow needs no retention rule and no deletion path for a uid nobody can sign back into. An anonymous guest keeps the in-app summary until their session expires (`RD-TS-5`), and a registered one keeps it permanently.
- **Does the guest see their own bill or the table's? Settled 21 September 2026 by `RD-TS-47`.** Both, and the table's names nobody. `RD-TS-12` already gives a guest the orders their own phone sent; the shared bill it deferred is a **backend read** admitting a caller who holds an active session on that visit, rather than a widened rule - so a guest's phone still cannot `list` the visit. Line-to-guest attribution was refused for `RD-TS-12`'s reason: nobody asked to be shown what the person opposite them ate.
- Can a guest create a Bite from an order without a BiteTribe account? Still open. The proposal is no, because it is the natural account-upgrade moment, and issue [#1657] now makes that upgrade keep the guest's uid so a prefilled draft survives it for free.
- What happens to the prefilled Bite if the guest never publishes it? Still open. The proposal is to offer it once at visit close and once in a notification, then drop it.
- ~~Are prices from a real order trusted without the suspicious-price validation from issue [#967]?~~ **The question dissolves: there is no such validation.** Issue [#967] shipped `Validators.required` and a float-format validator on the Bite form, which is a format check rather than a plausibility one. An ordered price has nothing to bypass. If a plausibility check is added later, an ordered price is the case it should exempt.

## Monetization Questions

Post-launch. These belong to issue [#1121] and its stage epics. The proposals recorded on the epics are proposals, not decisions.

Entitlement foundation, stage 0, issue [#1122]:

- What happens to existing accounts that currently carry `subscriptionTier: 1`? Treat them as Free at cutover, or grandfather them as a launch thank-you?
- Should a free user see a locked preview of Pro results, or nothing at all?
- How is a free user's "current position" established, given that a client can report any coordinates?

Advertising, stage 1, issue [#1123]:

- What ad frequency? Issue [#542] proposes every 5 bites, the epic proposes every 8th card.
- One consent prompt covering analytics and ads, or two? This has to be settled with issue [#989].
- ~~Which ad content categories must be excluded for a food product with dietary, religious and health sensitivities?~~ **Settled 20 November 2026 by `RD-DC-2`:** every category the member's own dietary choices rule out, by a fixed mapping, owned by [UC - Find Dishes That Fit A Dietary Choice](../use-cases/uc-find-dishes-that-fit-a-dietary-choice.md) and built by issue [#2201]. Whether the ad network can apply that per request is open under `Dietary Choice Questions`.

Subscriptions, stage 2, issue [#1124]:

- What price point and which billing periods?
- Is there a free trial or introductory offer, and does it apply per store or per account?
- Does the PWA ever monetize, or does it stay a shop window for the native apps?

Paid BiteTrails, stage 3, issue [#1125]:

- Are price points free-form or restricted to store price tiers?
- What is the minimum payout threshold and payout schedule for creators?
- Does a purchased BiteTrail stay accessible after a refund, and what happens to a Bucket List created from it?
- Who is liable for VAT per launch market? Under store in-app purchase the store is usually the merchant of record, and that must be confirmed rather than assumed.

## Review Thread Questions

These belong to issue [#1283] and do not block its implementation. Each has a working answer in the spec; they are recorded because the answer was chosen rather than derived.

- Should threads collapse only above two replies, as specified, or should every thread render collapsed by default for a uniform list?
- When replying to a reply, should the `@name` mention be stored as part of the review text, or only prefilled in the composer so the author can delete it before sending?
- Does a Bite document need a reply or thread count for the feed card, or is the count only ever derived on the details page?

Moderation questions raised by threading are recorded on [epic-1284](../history/records/epic-1284.md), not here.

## Content Filtering Questions

These belong to issue [#1610], the check published text passes before another account can
read it. The check is described in [Architecture - AI](../architecture/ai.md).

- **Are Bite photos checked before they are published? Decided on 18 November 2026, on
  [#1610]: no, not in this issue.** The text check alone ships. A photo is uploaded after its
  Bite is written - offline too, and retried when it stalls - so checking it before anyone
  sees it needs a state in which the Bite exists and is hidden from every other account, and
  every Bite read in both apps would have to filter on it. That is the cost the text check
  avoided by checking the form before the write. A photo is also a model call with an image
  on every Bite, where text that was already judged costs nothing. Until then a photo is
  handled after the fact: any member reports the Bite ([#1608]) and an operator removes it
  ([#1475]). The question reopens if reports show objectionable photos arriving.
  **Reopened by epic [#2137]**, which answers both reasons; see `Image Moderation Questions`.
  Its image check exists since [#2138], Bite photos go through it since [#2139], profile
  photos since [#2140], restaurant and Bite Trail photos since [#2141], and an owner's
  evidence for a removed dietary label since [#2199], so every upload path is checked. Photos stored before the check were checked once by the
  `image-moderation-backfill` migration ([#2143]), whose two passes ran in production on 21
  November 2026.
- Who maintains the wordlist, and how does a term get added or removed? It is code today, so
  a change is a pull request; nothing records why a term is on it beyond the review.
- Does a member whose text is refused get a way to contest it? Today the only answer is to
  reword, and a model refusal says which surface failed but not which words.

## Image Moderation Questions

These belong to epic [#2137], the check every uploaded image passes before another account
can see it. The check is described in [Architecture - AI](../architecture/ai.md).

- **What does the image check refuse? Settled 20 November 2026 by the maintainer, on
  [#2138].** Five categories: `sexual` (nudity and sexually explicit content), `violence`
  (graphic violence, gore, serious injury), `hate` (hate symbols and attacks on a group),
  `self_harm` and `illegal` (illegal drugs, and drugs or weapons offered for sale). This is
  the text check's list without `harassment`, which a photo rarely carries on its own. A photo
  that shows no food is **not** refused: a selfie at the table, a menu or a street front is an
  ordinary upload, and a Bite photo that is not food stays with the report's `notFood` reason
  ([#1608]). Food in any form - raw meat, blood, whole animals - is not `violence`, and alcohol
  or tobacco is not `illegal`; the prompt says so.
- **How long does an image whose check answered `unavailable` wait, and how many attempts
  are made, before it is marked `failed`? Settled 20 November 2026 by the maintainer, on
  [#2142].** Seven checks over about 16 hours: the upload's own, then one recheck after each
  of 15 minutes, 30 minutes, 1, 2, 4 and 8 hours, run by `recheckPendingImages` every 15
  minutes at most 50 images a run. A shorter bound sends an uploader to a manual retry for
  any outage longer than an hour; a longer one keeps a Bite hidden for days. While the photo
  waits, the apps show it as still being checked rather than reading it as a stalled upload,
  and only the backend's `failed` after the last attempt brings the retry.
- **What happens to a refused photo found by the migration of stored photos? Settled 20
  November 2026 by the maintainer, on [#2143]: report first, then apply.** The migration runs
  in two passes. The report pass changes nothing: it counts what the check passes and refuses
  and lists the refused documents in the operator log entry of the run. Only once a report has
  finished does the apply pass run, and it takes each refused photo down the way a refused
  upload is: the object is deleted, the document's published URL is removed, and its status
  becomes `refused` with the category, so the uploader is told and can choose another.
  The report guards against a bulk run turning one miscalibrated category into many false
  refusals at once, without the screen for reviewing each refusal that epic [#2137] keeps out
  of scope. The verdicts are kept, so the apply pass asks the model about nothing the
  report judged. Unlike a refused upload, a refused stored photo was the one shown, so a
  profile, restaurant or Bite Trail is left without a photo until its owner chooses one.

## Follow Request Questions

These belong to epic [#2144], which turns a follow of a private profile into a request its
owner accepts or declines. Before it a follow was instant and one-sided on every profile, and
following a private one got nothing: `notifyFollowersOnNewBite` skipped an author who was not
public until [#2167], and since [#1863] the profile itself is unreadable to other accounts. Each question
gates the story named with it.

- **What does an accepted follower of a private profile get that a stranger does not?**
  **Decided on 19 November 2026: the new-Bite push, and nothing else in this epic** ([#2167]).
  Updates and notifications about what followed users post are a later epic, not yet filed,
  which [#2144] prepares by making a follow of a private profile something its owner granted.
  Reading the private profile as an accepted follower belongs to that epic, if anywhere.
- **Does a profile keep its followers when it turns private?** **Decided on 19 November 2026:
  yes.** Each existing follower counts as accepted, as if the owner had approved them
  ([#2168]). Dropping them, or turning each into a pending request, would make the switch to
  private cost every follow.
- **Are pending requests accepted when a private profile turns public, or dropped?**
  **Decided on 19 November 2026: accepted** ([#2168]). The visibility switch warns the owner
  first, and only when there is at least one pending request.
- **How much of a requester does the owner see when the requester is private too?**
  **Decided on 19 November 2026: the display name only** ([#2165]). The owner cannot read a
  private requester's profile, so a request from one would otherwise show as `Anonymous`
  and could not be judged. The `listFollowRequests` callable returns the name, the list
  shows it with the default avatar, and nothing else of the private profile leaves the
  backend. The owner's push ([#2166]) names the requester by the same rule.

## Analytics Questions

- Which events define activation?
- Which events define retention? **Decided on 23 September 2026 with [#987]: any event at all.** `queries/retention-cohorts.sql` counts a cohort member as retained on day N if they fired anything on that day. Holding retention to a deliberate action - a Bite, a search - would measure engagement under retention's name, and the two questions deserve separate numbers. Cohort membership is the arrival event, `first_open` or `first_visit`, and the horizon is classic rather than rolling so the figure can be checked against GA4's own cohort exploration.
- Which events show whether users understand Bite creation?
- Which dashboard metrics are needed for the first two launch weeks?
- What threshold should trigger a launch rollback, hotfix, or onboarding change? **Decided on 31 August 2026: no threshold is set in advance.** The call is made on the day, from the experience the soft launch produces, rather than from a number chosen before anyone has seen the product meet real users. What makes that workable is that the daily digest on [#991] now carries stability as well as growth, so the judgement is made against numbers that arrive on their own: crash-free users alerting below 99%, unhandled errors alerting on a doubling. Those are alert thresholds, not rollback thresholds, and the distinction is deliberate - they say look, not act. Revisit once there is enough history to know what a bad day actually looks like.

## Release Questions

- What verified request ratio is acceptable before enabling App Check enforcement? **Settled.** The question never became a gate: server-side enforcement has been active for Firestore, Storage and Authentication since before Run 4, and Places API (New) stays in Monitoring by decision under [#1245]. See [Current State - Release State](release-state.md).
- Which Android and iOS devices are required for launch testing? **Settled** by the charter: a physical Samsung SM-A566B on Android 16 and an iPhone 12 mini on iOS 26.6, plus web. See [Current State - Release Candidate Test Charter](release-candidate-test-charter.md).
- What store screenshots and copy are needed for App Store and Google Play? **Settled** per slot in [Implementation - Store Listing Assets](../implementation/store-listing-assets.md), including which gaps are accepted rather than filled.
- Who is included in the soft launch tester group? **Decided on 31 August 2026: the current users.** No separate cohort is assembled. Growth from there is expected to come through them telling friends and family, which is the point rather than a limitation - the soft launch is meant to grow but not fast, so that a defect reaches a handful of people instead of a few hundred. The property counted 40 active users over the seven days to 31 August 2026, which is the order of magnitude this starts from.
- Which communities should be contacted during public launch, and in what order?
- **How is a backend change kept compatible with the clients still in use?** A merge to `develop` reaches the production backend at once, while a native build reaches users only through a release and each user's update, and a consumer web tab keeps its build until its service worker updates it. Nothing guards the gap: no app checks a minimum version, and no page states a compatibility rule for callables, documents or security rules. The candidates are a written compatibility rule, a minimum-version check in the apps, or both. [Architecture - Deployment](../architecture/deployment.md#compatibility-risk) states the risk ([#2065]). It is not a quality goal: `RD-QG-7` in [Recorded Decisions](../decisions/recorded-decisions.md) makes it a release rule, which leaves this question as the place it is settled.
- How are soft-launch testers told the app is live? **Decided on 31 August 2026: directly, by the maintainer.** No push campaign, no mailing list, no in-app announcement. The group is small enough that a personal message is both possible and better, and it avoids building an announcement channel for an audience of forty.
- Who are the soft-launch influencers? **Decided on 31 August 2026: there are none.** No influencer was successfully recruited, so the influencer half of [issue 912](https://github.com/muhammedgaygisiz/travellers-apps/issues/912)'s acceptance criterion is dropped from the soft launch rather than left blocking it. Recruiting is future work and belongs with the public launch campaign, [issue 913](https://github.com/muhammedgaygisiz/travellers-apps/issues/913).

## Public Content Questions

These belong to [epic-1487](../history/records/epic-1487.md), the city landing pages. Each was meant to gate the first published page rather than the first commit. Three were settled when the pages were built on 12 November 2026. The Impressum was settled three days later.

- May a member's Bite photo appear on a public marketing page? **Decided on 12 November 2026, on [#1487]: yes.** An entry on a page is a Bite, shown as its photo, its name and where it is, so the Bite photo is the page's image. This replaces the epic's proposal of restaurant-supplied and operator-supplied imagery only. What the terms and the privacy policy say about it is not settled by the decision; the terms do not exist yet ([#1772]). Google Places photos are not implicated: `get-place-details` keeps `photos` out of its field mask.
- Does an editorial page published under the company name need an Impressum? **Decided on 15 November 2026 by the maintainer, in [#1979]: yes.** It is served at `https://bitetribe.app/imprint`, in English like the city pages, and linked from every city page's footer and from the support page. There is no company behind BiteTribe: the publisher is the maintainer as an individual, at a postal address in Bern, Switzerland, reachable at `support@bitetribe.app`. A Swiss publisher is held to UWG Art. 3(1)(s) (identity, address, email); the German DDG §5 and MStV §18 are the stricter standard for pages read in Germany, so the notice was written to satisfy them too. No phone number: neither rule requires one (CJEU C-298/07). No VAT ID or register entry exists yet; both belong on the page once the startup is founded. The pages went live on 12 November 2026 without an imprint, because the gate was waived for three days rather than answered first.
- What is the content bar for publishing a page? **Settled by the entry decision:** an entry is itself a Bite with its photo, and a page needs three to five of them plus a meta description and an intro before `setLandingPageStatus` will publish it. A Bite whose photo never arrived cannot be chosen. One city in the first release is the operator's call rather than a rule the editor enforces.
- Does the URL space keep `/eat/<city>/<slug>`? **Settled on 12 November 2026: `/eat/<city>`,** one page per city, shorter than the proposal and still under the one rewrite. A bare `/<city>` was rejected because Hosting cannot route it without a deploy per city or a catch-all over every app route. Changing it after the first page is indexed is expensive. A withdrawn page answers `410` rather than `404`, as the epic proposed.

## Share As Image Questions

These belong to [epic-1723][#1723], sharing a Bite as an image to Instagram and Facebook. The rules that are settled are on [UC - Share A Bite To Social Media](../use-cases/uc-share-a-bite-to-social-media.md); these are not, and each gates the child named next to it.

- How many templates ship at launch, who designs them, and do they use the brand characters in [Marketing - Brand Characters](../marketing/brand-characters.md)? **Settled on 23 October 2026 for [#1731]:** two layouts, Classic and Wide, both data on the one shared renderer. Colours are chosen separately from the layout - five background gradients and five text colours - and a text colour is offered only where it is legible on the background. No brand characters on the image; a design needing new drawing structure would be a decision of its own.
- Does the QR code carry the full `/s/bite/<biteId>` link or a short one? **Settled for now by [#1726]: the full link.** With a production Bite id, a UUID, it encodes as a version 6 code of 41 modules, which the 240 px the template gives it draws at about five pixels a module; a code decoded from an exported image on 23 October 2026. A short link would only be worth it for a template that draws the code much smaller. `UC-SBS` `R-23` holds either way: the code carries the Bite's address and nothing user-controlled.
- **Who writes the terms of use, and what do they license?** BiteTribe has a privacy policy and no terms, so no creator has licensed anyone to put their photo on another platform. `UC-SBS` `R-30` states what the licence must cover for somebody else's Bite to be shared as an image; it needs a Swiss or EU IP lawyer's confirmation before it is published. Issue [#1772] owns the work. Every existing account has to accept the terms actively before its Bites can be shared by others - an unannounced change of terms does not grant a licence. Gates the image share of somebody else's Bite, not of one's own.
- Should a creator be able to refuse image sharing of their Bites altogether, beyond choosing whether they are named (`UC-SBS` `R-31`)? Accepting the terms would otherwise be the only gate.
- Does an image add any exposure that the Bite on screen does not? **Deferred to [#1772].** For now `UC-SBS` `R-3` lets a user share only their own Bites as images, so nobody else's Bite is exposed. When [#1772] widens the share, private creators and deleted accounts stay excluded, and the question left is whether a public creator's Bite that can be restricted in some other way needs the same exclusion.

## Privacy Policy Questions

These belong to [#2086]. Each is settled with the maintainer before the privacy policy is rewritten. The answers are then recorded in [Recorded Decisions](../decisions/recorded-decisions.md), and a question leaves this section once it is answered there.

- **Which flows count as user data reaching a third party?** [Architecture - Context](../architecture/context.md) lists every external system the code calls. The candidates the policy does not name today:
  - OpenStreetMap tiles: the device's IP address and the map area being viewed, sent from the device to a party that is not Google;
  - Google Places and Geocoding: positions and search text, sent by the backend;
  - the Gmail API: the user's email address and the mail sent to them;
  - Firebase Crashlytics and Cloud Messaging: crash reports with the user ID, the push token;
  - the Apple Push Notification service: the push token and the text of each notification to an iOS device, which Cloud Messaging hands to Apple;
  - Sign in with Apple and Google Sign-In: a sign-in the user makes with the provider, which may count as the user's own relationship with it rather than a transfer by BiteTribe;
  - App Attest, Play Integrity and reCAPTCHA Enterprise: an attestation of the device;
  - Instagram and Facebook Stories: an image the user hands to another app on the device, which may not be a transfer by BiteTribe at all.
- **Are processors named one by one, or by category?** Naming each keeps the policy exact and makes it change with every integration; a category such as "map tiles" or "email delivery" changes less but says less.
- **Does the text need a legal review, and by whom?** The terms of use already need a Swiss or EU lawyer under [#1772]. Whether the privacy policy goes to the same review, and before or after it is published, is open.
- **Do the store declarations change?** [Implementation - Store Declarations](../implementation/store-declarations.md) owns the App Store privacy nutrition labels and the Play data safety form. A flow named in the policy may need a matching declaration, or may already be covered by one.
- **Should [Architecture - Context](../architecture/context.md) mark which systems receive user data?** A marker on the page would make the policy checkable against it. Since [#2066], `npm run check:ssot` (rule `CONTEXT`) fails when the code gains a signal no system on the page claims, so a new system reaches the page when it arrives; with a marker, the same check could also fail until the new system is classified for the policy.

## Dietary Choice Questions

These belong to epic [#2193] and are bound by `RD-DC-*`. Each names the story it gates.

- **How many disputes remove a restaurant's label, over what window, and is it a count or a
  ratio? Settled 27 November 2026 by `RD-DC-7`, delivered by [#2198]:** the proposal as it
  stood - 3 eligible disputes within 90 days for a lifestyle label, 2 for a high-risk one,
  and one "I got sick" dispute for a high-risk one, each only while disputes outnumber
  confirmations. A count, not a ratio; the confirmations decide only that last condition, which `RD-DC-9`
  drops ([#2414]).
  Disputes are counted once per account; no check links two accounts, and the eligibility
  of `RD-DC-6` is the only bar against a ring of them.
- **Who is eligible to vote? Settled 26 November 2026 by `RD-DC-6`, delivered by
  [#2197]:** an account at least 14 days old with a Bite of its own, never the Bite's
  creator and never an account holding the Restaurant. Having a Bite at that restaurant was
  not required, since a Bite without a restaurant could then never be voted on.
- **How many confirmations turn a creator's label into "reported by diners"? Settled
  26 November 2026 by `RD-DC-6`:** 3, with no dispute at all. **Withdrawn 2 December 2026 by
  `RD-DC-9`** ([#2414]): there is no confirmation and no "reported by diners".
- **Are halal and kosher shown from diner reports at all? Settled 26 November 2026 by
  `RD-DC-6`:** only where the restaurant declares them too. Their votes are still counted and
  shown, and they carry the high-risk notice either way (`RD-DC-5`). **Withdrawn 2 December
  2026 by `RD-DC-9`**: no label is shown from diner reports.
- **How many confirmed removals, over what period, cost a restaurant self-declaration?
  Settled 27 November 2026 by `RD-DC-7`, delivered by [#2198]:** 3 in 12 months. Every
  removal counts as a strike when it happens, and an Operator's restoration takes it back
  (`RD-DC-8`, [#2199]).
- **Can the ad network exclude categories per request, without the member's choices leaving
  BiteTribe?** If not, the options are to block the sensitive categories for every member,
  to show members with dietary choices only house or direct-sold ads, or to show them none.
  Gates [#2201], and is settled together with [#1134].

## Related Pages

- [Current State - Roadmap](roadmap.md)
- [Current State - Known Issues](known-issues.md)
- [Current State - Release State](release-state.md)
- [ADR-0001 Dish First Product](../decisions/adr-0001-dish-first-product.md)

[#542]: https://github.com/muhammedgaygisiz/travellers-apps/issues/542
[#735]: https://github.com/muhammedgaygisiz/travellers-apps/issues/735
[#967]: https://github.com/muhammedgaygisiz/travellers-apps/issues/967
[#987]: https://github.com/muhammedgaygisiz/travellers-apps/issues/987
[#989]: https://github.com/muhammedgaygisiz/travellers-apps/issues/989
[#991]: https://github.com/muhammedgaygisiz/travellers-apps/issues/991
[#1069]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1069
[#1071]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1071
[#1072]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1072
[#1073]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1073
[#1076]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1076
[#1100]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1100
[#1101]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1101
[#1102]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1102
[#1103]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1103
[#1104]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1104
[#1105]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1105
[#1106]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1106
[#1107]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1107
[#1121]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1121
[#1122]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1122
[#1123]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1123
[#1124]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1124
[#1125]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1125
[#1245]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1245
[#1283]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1283
[#1487]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1487
[#1597]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1597
[#1598]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1598
[#1629]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1629
[#1565]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1565
[#1611]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1611
[#1657]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1657
[#1658]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1658
[#1723]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1723
[#1726]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1726
[#1731]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1731
[#1772]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1772
[#1863]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1863
[#1979]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1979
[#2065]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2065
[#2066]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2066
[#2086]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2086
[#1608]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1608
[#1475]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1475
[#1610]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1610
[#2137]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2137
[#2138]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2138
[#2144]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2144
[#2165]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2165
[#2166]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2166
[#2167]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2167
[#2168]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2168
[#2139]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2139
[#2193]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2193
[#2195]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2195
[#2197]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2197
[#2414]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2414
[#2198]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2198
[#2199]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2199
[#2201]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2201
[#1134]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1134
[#2140]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2140
[#2141]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2141
[#2142]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2142
[#2143]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2143
