# UC - Verify Restaurant Candidate

## Status

**Level:** L2.

Implemented and in use. The backend callable `verifyRestaurantCandidate` is
`admin`-gated since issue [#1472], and the Operator surface moved into
`bite-tribe-admin` with issue [#1473]. Three referenced Use Cases this flow depends on
have no implementation — dismissal, duplicate resolution, and a standalone writer for Bite
assignment — and each is carried as a rule marked
_Intended, not met_ rather than as an agreed step that quietly does not run. Work in
flight: epic [#1495].

| Aspect                                                 | State                                                                                                       |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Backend callable `verifyRestaurantCandidate`           | Implemented, `admin`-gated                                                                                  |
| Operator surface (Candidate list, new-Restaurant form) | Implemented in `bite-tribe-admin`                                                                           |
| `UC-GIM` — Initial Menu                                | Implemented, reachable only inside verification                                                             |
| `UC-MBR` — manage a Bite's Restaurant assignment       | Reachable only inside verification; no standalone writer, see `R-8`                                         |
| `UC-DIS` — dismiss                                     | Not implemented, see `R-13`. Owned by [#1501], [#1508] and [#1502]                                          |
| `UC-MRC` — resolve a duplicate                         | Not implemented, see `R-14`                                                                                 |
| `UC-ARO` — assign owner                                | Implemented ([#1077]) as a separate Operator action, **outside this flow**; see `R-15`                      |
| Authorization at the data layer                        | Closed in the repository by [#1078]; see `Authorization`. Live on merge: the rules deploy from CI ([#1567]) |
| `AF-31` / `AF-34` handshake                            | `AF-31` satisfied. `AF-34` closed with `UC-DRC`; unanswered against seven counterparties. See `Guarantees`  |

## Goal

Repeated Bites at one place become a real, discoverable Restaurant through a single
deliberate human decision, made by a BiteTribe Operator, in one transaction that either
completes or changes nothing.

Everything the flow touches but does not own — detection, Bite assignment, Menu
generation, dismissal, duplicate resolution, ownership — is a referenced Use Case. This
page states _where_ each reference sits and _what it must guarantee_, never how it
works, so that a defect is locatable in exactly one document.

## Actors

The authorization vocabulary is four roles, defined in [User Roles](../product/user-roles.md). Only one of
them acts here.

- **BiteTribe Operator** (short: _Operator_), holding the `admin` claim. The only
  actor: it decides, completes the proposal and submits it. Lane `OP`.
- **Restaurant Owner** — not an actor here. Named because the Restaurant this flow
  creates `unclaimed` (`G7`) is the object `UC-ARO` later assigns and `UC-MRB` hands
  them.
- **Bite Creator** — not an actor here: not notified, holding no rights, and seeing no
  state change beyond their Bite appearing under a Restaurant (`R-12`). Named because
  it is behind two of the five writers of `bite.restaurantId`, the create and the edit path (`R-8`).

**BiteTrail Creator** (`creator`, `RD-UR-12`) has no part here: the role only publishes
BiteTrails ([#2328]).

**The role hierarchy is decided and not implemented.** `RD-UR-6` places the Operator
above the Restaurant Owner in capability: it may maintain every Restaurant, claimed or
unclaimed, without owning any — delivered through an Admin App restaurant-edit surface
plus an `admin` allowance in the ownership-scoped Firestore rules, never by granting
`business` and never by writing `Restaurant.ownerUserIds`. In the code `admin` and
`business` are still deliberately _not_ a hierarchy — settled rather than open, by
`RD-UR-6` and issue [#1164].
**The rules half is delivered:** [#1078] names `admin` as an explicit clause, so an
Operator may write any Restaurant and its Menu from the Admin App. **The surface half is
not:** there is no edit surface in the Admin App, explicitly out of scope in [#1510], so
an Operator still cannot maintain the Restaurant it just verified — which, by `G7`, also
has no owner. What changed is that the permission is now there when the surface is built.
**One field is the exception:** a Restaurant's photo. "Attach a restaurant photo" on the
admin dashboard lists the Restaurants with no `imagePath` and lets the Operator attach one
([#1510]). It reuses the path every Restaurant photo takes - the upload lands in
`images/restaurants/{restaurantId}/`, which the storage rules let an Operator write, and
`setRestaurantImagePathOnUpload` publishes it once the image check passes it ([#2141]) - so
it needed no callable and makes no client write to `imagePath`. A Restaurant that has an
owner gets its photo in the Business App as well.

## Lanes

| Code  | Kind     | Binding                                                                       |
| ----- | -------- | ----------------------------------------------------------------------------- |
| `OP`  | actor    | BiteTribe Operator, `admin` claim, per [User Roles](../product/user-roles.md) |
| `UI`  | system   | `bite-tribe-admin`, the Admin App (Angular)                                   |
| `SYS` | system   | Cloud Functions; the callable is named at the step                            |
| `DB`  | system   | Firestore                                                                     |
| `EXT` | external | Google Places API                                                             |

`NAT` is not used: the Admin App is a web app and touches no native capability.

## Aggregate

`RestaurantCandidate`, in `/restaurantCandidates`. States it can be left in: `pending`,
`verified`, `dismissed`, `absent`.

`dismissed` is declared in the model and has no writer (`R-13`). `absent` is not written
by this Use Case; it is where a Candidate deleted between `V2` and `V15` leaves the flow,
at `END-E5`. `merged` was a fifth declared status and is removed from the model (`RD-VRC-7`).

The Candidate also carries `skippedBiteIds` once verified, naming the evidence Bites
`V23` left untouched (`R-20`).

`/restaurants/{restaurantId}`, `/menus/{menuId}` and `bite.restaurantId` are written by
this flow but are not its aggregate: they are the effects of leaving the Candidate
`verified`, and their own lifecycles belong to `UC-MRB`, `UC-GIM` and `UC-MBR`.

## Scope

In scope: one Operator, one `pending` Candidate, one decision — verify. Correcting the
proposed Restaurant data, and the transactional creation of the Restaurant.

`RD-VRC-6` sets that boundary: `V19` and `V23` stay inside the verification
transaction but are _referenced_ steps, owned by `UC-GIM` and `UC-MBR`; dismissal and
duplicate resolution are referenced Use Cases with their own terminal states; owner
assignment is **not** part of this Use Case at all — it is a separate Operator action
afterwards (`UC-ARO`, `R-15`).

**Completeness.** `/restaurantCandidates` is written by exactly four things. `UC-DRC`
creates every Candidate, through both of its producers. This Use Case writes the
verification at `V24`. `UC-DIS` would write `dismissed` and today writes nothing
(`R-13`). `UC-MRC` would write the duplicate resolution and today writes nothing
(`R-14`). Excluded: any signed-in client, which
`firestore.rules` refuses since [#1078] — a boundary now enforced where the data lives and
stated once under `Authorization`.

Out of scope. Each of these is its own Use Case, referenced from the step it belongs to:

| UC-ID    | Use Case                                                                                                   | Referenced at  | Direction                                                                                                                                                          |
| -------- | ---------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `UC-DRC` | [UC - Detect Restaurant Candidate](uc-detect-restaurant-candidate.md)                                      | `P1`, `P2`     | Upstream, and the sole owner of every way a Candidate comes into existence — the automatic trigger _and_ the Operator's on-demand clustering callable (`RD-VRC-8`) |
| `UC-DIS` | [Dismiss Restaurant Candidate](uc-dismiss-restaurant-candidate.md)                                         | `V4a`          | Alternative outcome                                                                                                                                                |
| `UC-MRC` | [Resolve Candidate Against An Existing Restaurant](uc-resolve-candidate-against-an-existing-restaurant.md) | `V4b`          | Alternative outcome                                                                                                                                                |
| `UC-ARO` | [UC - Own And Claim Restaurants](uc-own-and-claim-restaurants.md)                                          | `G7`, `R-15`   | Downstream — a separate Operator action after `END-V4`, not a step here                                                                                            |
| `UC-GIM` | [Generate Initial Menu From Bite Evidence](uc-generate-initial-menu-from-bite-evidence.md)                 | `V19`          | Invoked step                                                                                                                                                       |
| `UC-MBR` | Manage A Bite's Restaurant Assignment                                                                      | `V23`          | Invoked step                                                                                                                                                       |
| `UC-MRB` | [UC - Maintain Restaurants In The Business App](uc-maintain-restaurants-in-the-business-app.md)            | After `END-V4` | Downstream                                                                                                                                                         |
| `UC-OPS` | [UC - Operate BiteTribe In The Admin App](uc-operate-bitetribe-in-the-admin-app.md)                        | `V1`           | Enclosing: sign-in and the role gate                                                                                                                               |

Of the referenced Use Cases, **`UC-MBR` does not yet exist as a page, and `UC-DIS`,
`UC-MRC` and `UC-GIM` exist only at L0.** They are named here so that each rule this flow
depends on has an owner, and so that writing them is a visible gap rather than an
omission.

## Trigger

An Operator decides to verify a listed Candidate. There is no automatic, scheduled or
event-driven trigger — **verification is always a human decision.**

## Preconditions

| #   | Precondition                                                                | Owner    |
| --- | --------------------------------------------------------------------------- | -------- |
| P1  | `/restaurantCandidates/{candidateId}` exists with `status == 'pending'`     | `UC-DRC` |
| P2  | It carries `name`, `position`, `geohash`, `biteIds`, `evidence`             | `UC-DRC` |
| P3  | The acting account holds the `admin` claim and is signed into the Admin App | `UC-OPS` |
| P4  | The client holds a valid App Check token                                    | Platform |

**Not a precondition:** that the evidence Bites still exist — see `V18` — and **not**
that the Candidate is backed by at least five Bites. `UC-DRC` has two producers: the
automatic trigger, which requires five matching nearby Bites, and the Operator's
on-demand clustering callable, which applies no threshold at all (`RD-VRC-10`). A Candidate can
therefore reach `V4` backed by a single Bite.

## Guarantees

On the successful path, `END-V4`:

| #   | Guarantee                                                                                                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| G1  | Exactly one `/restaurants/{restaurantId}` exists for this Candidate                                                                                                                        |
| G2  | Exactly one `/menus/{menuId}` exists and is referenced by `restaurant.menuId`                                                                                                              |
| G3  | Every evidence Bite that still exists and carried no Restaurant carries `bite.restaurantId == restaurantId`. A Bite that already carried one is untouched and is named in `skippedBiteIds` |
| G4  | The Candidate carries `status == 'verified'`, `verifiedRestaurantId`, `verifiedAt`, `verifiedAtTimestamp`, `verifiedByUserId`                                                              |
| G5  | G1 to G4 are atomic. No intermediate state is observable                                                                                                                                   |
| G6  | The decision is attributable to one Operator account                                                                                                                                       |
| G7  | The Restaurant is created `unclaimed`. Ownership is assigned afterwards, outside this flow (`UC-ARO`)                                                                                      |

**Handshake.** `AF-31` is satisfied: every `REF:` and every precondition names its
counterparty and the guarantee that counterparty owes. `AF-34` is closed in both
directions with `UC-DRC` and with nothing else: `P1` and `P2` name `UC-DRC` as owner, and
`UC-DRC` `G2` names `UC-VRC` `P1` and `P2` in return.

`G1` is what `UC-MRB` and `UC-ARO` consume; `G1` and `G2` together are what the consumer
surfaces that render a Restaurant and its Menu consume. None of that can be answered
from the other side today: `UC-OPS`, `UC-MRB`, `UC-ARO`, `UC-DIS`, `UC-MRC` and `UC-GIM`
are L0 or L1 pages carrying neither numbered preconditions nor numbered guarantees, so
`P3`, the `V4a` reference, the `V4b` reference and the `V19` reference have an owner that
owes nothing in writing; and `UC-MBR` has no page at all, so the one remaining `REF:`
line that names it states a guarantee no page owns.

Under `AF-34` these seven counterparties are **unanswered**, not conformance failures:
this page has stated its side, and the other side is theirs to state. Each is a claim on
`UF-20`'s migration order, and each closes the day that page carries numbered guarantees.
`UC-ARO` is the one to take first: it is the only one of the seven already implemented
([#1077]), so its guarantees can be written from the code rather than proposed.

`G1` and `G3` hold at `END-V4`. `G1` is no longer falsified by a second verification of
the same Candidate: since [#1521], `V16` keys on `verifiedRestaurantId` rather than on
`status` (`R-18`), so a Candidate returned to `pending` while it still names a Restaurant
returns that Restaurant instead of creating another. It holds only as long as the field
does — a writer that clears `verifiedRestaurantId` as well as resetting `status` is not
something this flow can detect. `G3` is no longer falsified by a later verification:
since [#1498], `V23` skips a shared evidence Bite that already names a Restaurant rather
than repointing it (`R-20`, `E7`). It is still changed by the other writers `R-8` counts,
which is intended — the Bite Creator's own choice belongs to `UC-MBR`, not to this flow.

## Actogram

The flow below is a text actogram; the notation is defined in [Actogram Format](../overview/actogram-format.md).

One entry, step-id prefix `V`. `V26`, `V27` and `V28` are retired and are not reused,
and so is the terminal `END-E8`: `V26` was the post-transaction image upload that `V11a`
replaces, and `V27` and `V28` described client-side navigation and a restatement of the
end state, neither of which is a step (`AF-10`).

No step carries an `@` locus. `AF-12` is a `SHOULD` at L2 and a `MUST` at L3; the loci
arrive with the L3 verification pass, together with the provenance line, so that no
anchor on this page is an unverifiable claim.

### Phase 1 - Selecting a Candidate

```
V1   OP   signs into the Admin App
          REF:UC-OPS   the `admin` claim is verified before a session exists, and an
                       account without it receives the generic login failure
          → V2

V2   OP   opens the Restaurant Candidates surface
          └─→ UI   reads DB  /restaurantCandidates  where status == 'pending', in the
                   order of R-17, one page at a time
          └─→ UI   resolves each Candidate's biteIds into Bite evidence, one document
                   read per Bite
          INV:R-1
          INV:R-17
          → V3

V3   UI   renders the Candidate list
          └─◁ OP   sees, per Candidate: the name, the evidence count, up to three dish
                   or place names taken from the evidence Bites, and the position as
                   "latitude, longitude"
          └─◁ OP   reads, only when more Candidates are pending than are listed, that
                   more are pending
          └─◁ OP   sees the page number, with a way to the next page while more are
                   pending and a way back from the second page on
          → V3a

V3a  OP   chooses which page of Candidates to work                         [decision]
          BASIS: the page number, and whether V3 said more are pending
          ├─ another page: the next while more are pending,
          │  or the previous from the second page on        ↺ V2   the loop is left when
                                                                   the Operator works a
                                                                   Candidate on the page
          └─ a Candidate on this page                       → V4

V4   OP   judges what one Candidate is                                    [decision]
          BASIS: only what V3 renders — no photo, no address, no map, and no indication
                 of whether the Candidate came from the five-Bite trigger or from the
                 Operator's on-demand clustering
          ├─ it is not a real restaurant                          → V4a
          ├─ it is a place that already has a verified Restaurant → V4b
          ├─ it cannot be decided yet                             → END-V3
          └─ it is a real restaurant                              → V5

V4a  OP   dismisses the Candidate                                  [not implemented]
          REF:UC-DIS   must leave the Candidate `dismissed`, and must state what
                       becomes of its evidence Bites
          INV:R-13 is VIOLATED here: no surface and no writer exist, so the Operator
               reaches this decision and cannot execute it
          → END-V1

V4b  OP   resolves the Candidate against the existing Restaurant   [not implemented]
          REF:UC-MRC   must point the Candidate at the already verified Restaurant
                       through verifiedRestaurantId, creating no second Restaurant
          INV:R-14 is VIOLATED here: no surface and no writer exist
          → END-V2
```

### Phase 2 - Reviewing and completing the proposal

```
V5   OP   selects the Candidate
          └─→ UI   seeds a Restaurant draft from it: name, position,
                   restaurantCandidateId, biteIds, bites
          └─◁ OP   sees the new-Restaurant form pre-filled from the Candidate, with the
                   evidence Bites listed beside it
          INV:R-2
          → V6

V6   OP   judges the evidence against the proposal                        [decision]
          BASIS: the evidence Bites rendered in the form — each Bite's dish name, photo,
                 review text and reported price
          ├─ the evidence contradicts the proposal  ↺ V4   the loop is left when the
          │                                                Operator dismisses the
          │                                                Candidate, defers it, or
          │                                                accepts the proposal on a
          │                                                second reading
          └─ the evidence supports the proposal     → V7

V7   OP   requests a Google Places prefill                                [optional]
          └─→ SYS  calls the Places text search with the draft name, biased by the
                   Candidate position
          → V7a

V7a  SYS  queries Google Places
          └─→ EXT  text search
          └─◁ OP   sees a list of matching places, or — where the search fails or
                   matches nothing — an error toast and the form unchanged
          ├─ the search fails or returns nothing → V8
          └─ places are returned                 → V7b

V7b  OP   picks one of the returned places                                [optional]
          └─→ UI   overwrites name, description, street, postcode, city, country
          └─◁ OP   sees those six fields replaced and the position untouched
          INV:R-3
          → V8

V8   OP   completes the mandatory data: name and position
          INV:R-2
          INV:R-4
          INV:R-19
          → V9

V9   OP   completes the optional data — image, description, address, opening hours
          and social media links                                          [optional]
          NOTE: owner assignment is deliberately not a step of this flow. It is its
                own Operator action in the Admin App, performed afterwards against a
                Restaurant that already exists (`UC-ARO`, #1077). See `R-15`.
          → V11

V11  OP   judges whether the draft is ready to submit                     [decision]
          BASIS: the completed form — the name and position, and whatever optional
                 data was entered, an image included
          ├─ abandons the review  → END-V3
          └─ submits              → V11a
```

### Mechanism - Image upload

```
V11a UI   uploads the image and puts its download URL on the draft
                 [conditional: an image was supplied at V9]
          └─→ SYS  stores the image under the Candidate id and returns its URL
          └─◁ OP   sees the page saving, modally, so the review cannot be submitted
                   twice; sees an error on the form where the upload fails or reports
                   no progress for 30 s, with the draft intact and the Candidate
                   untouched ([#2172])
          INV:R-10
          ├─ the upload fails    ↺ V11   the loop is left when the Operator submits
          │                              successfully or abandons the review
          └─ the upload succeeds → V12
```

### Mechanism - Verification, one backend transaction

```
V12  UI   removes the draft-only fields (id, unsaved, restaurantCandidateId, biteIds,
          bites)
          └─→ SYS  calls verifyRestaurantCandidate { candidateId, restaurant }, the
                   image carried as the URL from V11a and never as a base64 payload
          INV:R-5
          INV:R-10
          → V13

V13  SYS  enforces the caller's identity
          INV:R-6
          ├─ no App Check token       → END-E1
          ├─ not authenticated        → END-E2
          ├─ authenticated, no admin  → END-E3
          └─ admin                    → V14

V14  SYS  validates the request
          ├─ candidateId is not a non-empty string → END-E4
          └─ candidateId is a non-empty string     → V15

V15  SYS  reads the Candidate inside the transaction
          INV:R-9
          ├─ it does not exist → END-E5
          └─ it exists         → V16

V16  SYS  checks whether the Candidate is already decided
          INV:R-7
          INV:R-18
          ├─ it carries verifiedRestaurantId, or status != 'pending' → V17
          └─ status == 'pending' and it names no Restaurant          → V18

V17  SYS  resolves an already-decided Candidate
          INV:R-7
          ├─ it carries verifiedRestaurantId → V17a
          └─ it carries none                 → END-E6

V17a SYS  returns the Restaurant the Candidate already points at
          → END-V5

V18  SYS  reads the evidence Bites inside the transaction, before any write
          └─→ SYS  partitions them into those carrying no Restaurant and those
                   already assigned to one
          INV:R-9
          INV:R-16
          INV:R-20
          → V19

V19  SYS  derives the Initial Menu from the Bites it will assign
          REF:UC-GIM   must return Menu categories for a set of Bites, and an empty
                       category list where no Bite has a usable dish name
          INV:R-11
          INV:R-20
          → V20

V20  SYS  validates the submitted Restaurant data
          INV:R-4
          ├─ name empty, or position not two finite numbers → END-E7
          └─ name and position valid                        → V20a

V20a SYS  builds the Restaurant document
          └─→ SYS  derives geohash from the position
          └─→ SYS  links menuId
          → V21

V21  SYS  creates the Restaurant
          └─→ DB   /restaurants/{restaurantId}
          INV:R-9
          → V22

V22  SYS  creates the Menu
          └─→ DB   /menus/{menuId}, with the categories derived at V19,
                   derivedFromBites: true, and the currency chosen at V19
                   when there is one
          INV:R-11
          INV:R-9
          → V23

V23  SYS  links the unassigned evidence Bites to the Restaurant
          └─→ DB   bite.restaurantId = restaurantId, for every surviving Bite that
                   carries none
          └─→ DB   bite.menuItemId = the Initial Menu item built from the Bite's
                   dish name, with menuItemLinkedBy: 'verification', unless the
                   Bite is already linked to a menu item ([#2216])
          └─→ DB   skippedBiteIds on the Candidate, naming every Bite left untouched
          REF:UC-MBR   must define managing a Bite's Restaurant assignment outside this flow;
                       the conflict behaviour inside it is decided by R-20
          INV:R-8
          INV:R-20
          NOTE: today this step is inlined rather than delegated.
          → V24

V24  SYS  marks the Candidate as verified
          └─→ DB   status = 'verified', verifiedRestaurantId, verifiedAt,
                   verifiedAtTimestamp, verifiedByUserId, updatedAt
          INV:R-9
          → V25

V25  SYS  returns { restaurantId, menuId, menuItemCount, candidateId, skippedBiteIds,
                    status: 'created' }
          → END-V4
```

### Terminal States

| End      | Kind               | Aggregate state                                 | Perception                                                                                                                                                                                           | Meaning                                                                                                                                                                                                                                       |
| -------- | ------------------ | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `END-V1` | Hand-over          | `dismissed`                                     | The Candidate no longer appears in the pending list                                                                                                                                                  | Left to `UC-DIS`. Unreachable today, `R-13`                                                                                                                                                                                                   |
| `END-V2` | Hand-over          | `verified`                                      | The Candidate no longer appears in the pending list, and points at the Restaurant that already existed                                                                                               | Left to `UC-MRC`. Unreachable today, `R-14`                                                                                                                                                                                                   |
| `END-V3` | Abort              | `pending`                                       | Back at the Candidate list with the Candidate still listed; the form draft — the image, address and opening hours entered at `V8` and `V9` — is discarded, because it exists only in the client form | Deferred or abandoned. No side effect                                                                                                                                                                                                         |
| `END-V4` | Success            | `verified`                                      | The Candidate list no longer lists it, and the new Restaurant is reachable from the Restaurants surface                                                                                              | G1 to G7 hold                                                                                                                                                                                                                                 |
| `END-V5` | Idempotent success | `verified`                                      | The verification succeeds, naming the Restaurant that already existed, and marked as an existing result rather than a created one                                                                    | Nothing is created                                                                                                                                                                                                                            |
| `END-E1` | Rejection          | `pending`                                       | The submission fails with a generic error and the form keeps its data                                                                                                                                | App Check token missing or invalid                                                                                                                                                                                                            |
| `END-E2` | Rejection          | `pending`                                       | The submission fails and the Operator is asked to sign in                                                                                                                                            | `unauthenticated`                                                                                                                                                                                                                             |
| `END-E3` | Rejection          | `pending`                                       | The submission fails, and signing in again does not help                                                                                                                                             | `permission-denied`, the account holds no `admin` claim                                                                                                                                                                                       |
| `END-E4` | Rejection          | `pending`                                       | The submission fails with a generic error                                                                                                                                                            | `invalid-argument`, `candidateId`                                                                                                                                                                                                             |
| `END-E5` | Rejection          | `absent`                                        | The submission fails, and the Candidate is gone from the list on reload                                                                                                                              | `not-found`                                                                                                                                                                                                                                   |
| `END-E6` | Rejection          | `dismissed`, or `verified` naming no Restaurant | The submission fails with a generic error                                                                                                                                                            | `failed-precondition`: decided, but pointing at no Restaurant. Unreachable since [#1078] made `/restaurantCandidates` client-writable by nobody: `R-13` leaves `dismissed` without a writer, and `V24` never writes `verified` without the id |
| `END-E7` | Rejection          | `pending`                                       | The submission fails and the form keeps its data                                                                                                                                                     | `invalid-argument`, name or position                                                                                                                                                                                                          |

## Rules And Invariants

| ID       | Normative statement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **R-1**  | The list shows only `status == 'pending'`. A Candidate that has left `pending` is out of this Use Case's reach by any path other than `V17`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **R-2**  | The Candidate seeds the Restaurant's `position` at `V5` and is ground truth for it. Nothing automatic may replace it — no prefill, no geocode, no default. The one permitted override is an Operator correction at `V8`, under `R-19`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **R-3**  | The Google Places prefill never touches `position`. It overwrites exactly `name`, `description`, `street`, `postcode`, `city`, `country`. `position` is excluded because `R-2` makes it evidence rather than metadata, not as an implementation accident.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **R-4**  | `name` and `position` are the only mandatory Restaurant data, and are validated twice: in the form at `V8`, and again at `V20`. The backend never trusts the client's validation. The image is optional and is not a backend invariant, so a Restaurant may be published without one.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **R-5**  | The Candidate-based save path is **not** the ordinary create-restaurant path. A client saving through the ordinary store path bypasses the whole verification transaction.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **R-6**  | Authorization is enforced in the backend on the verified ID token. The route guard is a convenience, not the gate.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **R-7**  | Verification is idempotent. A second call for the same Candidate creates nothing and returns the existing Restaurant, marked as an existing result and not as a created one, so a caller can tell `END-V5` from `END-V4`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **R-8**  | `bite.restaurantId` has **five** writers. `V23` is the only one inside this Use Case. Two more sit in the Bite form, which carries a `restaurantId` control set when a Bite Creator picks a verified nearby Restaurant: the whole form value is persisted on create **and on edit**. The fourth is the Admin App's Candidate-free save path, which links the unassigned Bites behind a picked place name in client-side writes outside any transaction, skipping any that already name a Restaurant as this page's `R-20` does ([#1631]); its rules are owned by `UC - Manage A Bite's Restaurant Assignment`. The fifth is `linkBiteToRestaurant` ([#2346]), transactional, by which the owner of a `mobile` Restaurant links an earlier Bite that names it and carries no Restaurant; it is owned by `UC - Find And Run A Mobile Vendor`. Detection is deliberately **not** a writer — see `UC-DRC` `R-6` and `RD-VRC-9`. |
| **R-9**  | `V15` to `V24` are one transaction. The Candidate read at `V15` and the evidence read at `V18` happen inside it, before any write, so no observable state has a Restaurant without its Menu, or Bites pointing at a Restaurant whose Candidate is still `pending`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **R-10** | Everything the Restaurant needs in order to be valid is written inside `R-9`'s transaction. An image is therefore uploaded at `V11a`, before the callable, under the Candidate id, so only its URL crosses the boundary and the transaction writes it. A failed upload stops the flow before the callable: nothing is created, the Candidate stays `pending`, and resubmitting runs the whole flow again. Candidate verification makes no client write to `/restaurants`. Met since [#1504].                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **R-11** | The Initial Menu is a **draft derived from evidence**, not a statement about the real menu. Its prices are averages of what Bite Creators reported, and it says so: `V22` writes `derivedFromBites: true`, nothing else writes it, only the owner's confirmation in the Business App removes it ([#2214]), and the consumer menu page shows a notice above the categories while it is set and the Menu has an item. The prices are stated in the currency most priced Bites were paid in, else the currency of the country most Bites were taken in, else none; only Bites paid in that currency count toward a price ([#1511]).                                                                                                                                                                                                                                                                                            |
| **R-12** | A Bite Creator is never notified and sees no state change from this Use Case, other than their Bite now appearing under a Restaurant.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **R-13** | _Intended, not met._ A Candidate the Operator judges not to be a restaurant is left `dismissed` (`V4a`, `UC-DIS`). No surface and no writer exist, so `dismissed` is a declared status that nothing can reach. Owned in three parts, all in epic [#1495] and all `[Secondary]`: [#1501] the backend writer, [#1508] the Operator surface, [#1502] un-dismissal.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **R-14** | _Intended, not met._ A Candidate for a place that already has a verified Restaurant is resolved against that Restaurant (`V4b`, `UC-MRC`), creating no second Restaurant. No writer exists.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **R-15** | Verification does **not** assign an owner. Every Restaurant leaves this flow `unclaimed` (`G7`), and ownership is a separate Operator action afterwards — `assignRestaurantOwner` in the Admin App (`UC-ARO`, [#1077]). Corrected 9 September 2026 against that delivery, which contradicts the earlier intent twice: the target account must **already** hold `business`, because assignment does not grant the role and is refused otherwise (`setUserRoles` grants it); and the write is its own transaction, not part of `R-9`'s.                                                                                                                                                                                                                                                                                                                                                                                       |
| **R-16** | An evidence Bite deleted after detection is skipped at `V18`, rather than failing the transaction and stranding the Candidate in `pending`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **R-17** | The Candidate list has one server-side order — `evidence.biteCount` descending, then `createdAtTimestamp` descending, `RD-VRC-16` — and pages rather than truncating, so every `pending` Candidate is reachable. A page resumes after the last Candidate the one before it rendered, never at an offset, ties broken by document id. A verification returns the list to its first page. A Candidate lacking an ordered field is listed after the ordered ones if it is among the first six `pending` by document id.                                                                                                                                                                                                                                                                                                                                                                                                        |
| **R-18** | Idempotency is keyed on `verifiedRestaurantId`, not on `status`. A Candidate that names a Restaurant has already been verified whatever its status says: `status` is a label any writer can rewrite, the field is the fact. Since [#1521], `V16` sends a Candidate carrying a non-empty `verifiedRestaurantId` to `V17` whatever its `status`, inside the transaction, so a Candidate returned to `pending` returns its Restaurant as an existing result and writes nothing.                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **R-19** | _Intended, not met._ An Operator correction of `position` at `V8` is recorded as a correction, so a corrected position is distinguishable from the seeded one. Nothing marks the difference today, so a later write cannot know it must not revert the correction, and the Restaurant's geohash derived at `V20a` can diverge from the Candidate's own `geohash` with nothing to say which is right.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **R-20** | A surviving evidence Bite that already carries a non-empty `restaurantId` — of any shape, bare id or document path — is skipped: it is not written at `V23`, it is named in the Candidate's `skippedBiteIds` and in the callable's result, and it is excluded from the Menu derivation at `V19`, because a Menu must not be derived from a dish belonging to another Restaurant. The transaction still completes and the Candidate still reaches `verified` even where every listed Bite was skipped. Built by [#1498]; the Operator-facing half — showing which Bites were skipped — is [#1505].                                                                                                                                                                                                                                                                                                                           |

## Exceptions And Failure Modes

| #   | Situation                                                                                                         | Behaviour                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Assessment      |
| --- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| E5  | The model deletes `merged`, and the code still carries the status and the `mergedIntoCandidateId` branch at `V17` | The branch exists in code and is unreachable in practice, because nothing writes the status                                                                                                                                                                                                                                                                                                                                                                                                                                | Gap, [#1499]    |
| E7  | An evidence Bite already belongs to another Restaurant                                                            | Skipped at `V18` since [#1498]: `V23` leaves it untouched, `V19` does not derive a dish from it, and its id is written to `skippedBiteIds` and returned by the callable (`R-20`). Reachable by a Bite Creator editing their own Bite, per `R-8`. Detection excludes assigned Bites, so the divergence appears between clustering and verification. Until [#1505] the Operator is not shown which Bites were skipped                                                                                                        | Closed, [#1498] |
| E10 | The Operator corrects `name` or `position` at `V8`                                                                | Detection's only protection against re-detecting an already verified place is a 0.82 name score within 200 m, so a correction past either threshold defeats it: later Bites at the place resolve to this Candidate's id, and `UC-DRC` `R-8` refuses the write, so they stay unlinked instead of reaching the Restaurant. Nothing records that the value was corrected (`R-19`), and the Restaurant's geohash from `V20a` no longer matches the Candidate's. Strengthening that check is explicitly out of scope in [#1497] | Defect, [#1522] |

`E1`, `E2`, `E3`, `E4` and `E6` were removed under `UF-12`: each restated a branch the
actogram already carries. Their ids are retired and are not reused.

`E8` is **retired** and its id is not reused. It recorded that with more than five
Candidates `pending`, `V2` listed the five strongest and did not page, so every Candidate
beyond the fifth was unreachable by any path. [#1507] built the paging half of `R-17`, and
moving between pages is now `V3a`'s branch back to `V2`, which `UF-12` keeps out of this
table.

`E11` is **retired** and its id is not reused. It recorded that the image was uploaded
after the verification transaction had committed, by a direct client write to
`/restaurants`, so a failed upload left a verified Candidate and a Restaurant without
it, and a resubmit returned the idempotent result and never retried. [#1504] built
`V11a` in front of the transaction and closed `R-10`.

`E9` is **retired** and its id is not reused. It recorded that a verified Candidate
returned to `pending` while still carrying `verifiedRestaurantId` reached `V18` and
created a second Restaurant, because `V16` branched on `status` alone. [#1521] built
`R-18`, and the case is now `V16`'s branch to `V17`, which `UF-12` keeps out of this
table. Candidates detection reset before [#1497] may still carry that state; they now
resolve to the Restaurant they name, and repairing them or any duplicate they already
produced is outside this page.

## Authorization

**Enforced.** The callable requires the `admin` claim on the verified ID token at
`V13`. A `business` account and a plain Bite Creator both receive `permission-denied`;
an unauthenticated caller receives `unauthenticated`. The two are deliberately
distinct: "sign in" versus "signing in will not help". App Check is enforced outside
the emulator. The Admin App refuses sign-in without the role, and `roleGuard('admin')`
backs that up per route for a restored session or a revoked role. The acting Operator
is recorded as `verifiedByUserId`, satisfying `G6`.

**Enforced at the data layer since [#1078].** `V2`'s direct client read of
`/restaurantCandidates` still works — reads were deliberately left where they were, and
[#1079] narrowed what the business app _lists_ in its own query rather than in the rules —
but the collection is client-writable by nobody, and
`/restaurants` is writable only by the Operator or the assigned owner. A signed-in Bite
Creator can no longer create a Restaurant, nor set a Candidate to `verified`, without
calling the callable. The guard still protects the _flow_; the rules now protect the
_data_. **They deploy from CI**, on every push to `develop` since [#1567], so this
holds in production from the merge.

## MVP Classification

**[MVP]** — the success path `V1` to `V3a`, the "it is a real restaurant" branch of
`V4`, `V5`, `V6`, `V8`, `V11` to `V25`, and the terminal states `END-V3`, `END-V4`,
`END-V5`, and `END-E1` to `END-E7`.

**[Secondary]**

- `V4a` and `END-V1` — dismissal (`R-13`, `UC-DIS`, [#1501], [#1508], [#1502]). Deliberately
  out of the release. The guard it depended on, `UC-DRC` `R-8`, is built ([#1497]), so a
  dismissed Candidate now stays dismissed; the release fix for the queue is the paging at
  `V2` and `V3a` ([#1507]), not dismissal.
- `V7`, `V7a`, `V7b` — the Google Places prefill. A convenience: `V8` covers the same
  fields by hand.
- `V9` — the optional Restaurant data.
- `V4b` and `END-V2` — duplicate resolution (`R-14`, `UC-MRC`). A duplicate Restaurant
  is a data-quality defect, not a blocked flow: the Operator can defer at `END-V3`.
- `R-19`'s recording of a corrected `position` (`E10`). The correction itself works at
  `V8`; only the marker that distinguishes it from the seeded value is missing, and a
  silent revert needs a reset path that `R-18` closes on this side ([#1521]) and
  `UC-DRC` `R-8` closes on detection's ([#1497]).

`V11a` is `[MVP]` where an image was supplied: storing it is not optional once the
Operator has provided it. `R-10` is `[MVP]` and built since [#1504].

## App Store Review Area

**Direct relevance: none.** There is no consumer surface. The Admin App is a web app,
is `noindex, nofollow`, and does not go through Apple or Google review. No native
capability is used, so no Capacitor permission and no Privacy Nutrition Label entry
changes.

**Indirect relevance.** Two content questions this Use Case creates for the consumer
app, which _is_ reviewed:

1. **The Initial Menu is published as a Restaurant's menu.** Its items and prices are
   derived from Bite reports, per `R-11`, not from the business. Since [#1511] the Menu
   carries `derivedFromBites` and the consumer menu page says its prices are guest
   averages, in the currency guests paid in. `RD-VRC-11` decides the marker's
   retraction, sequenced behind owner assignment. That assignment has a writer since
   [#1077] and the Business App is ownership-scoped since [#1079]. Since [#2214] the
   owner retracts it from the Business App menu editor with "This is our menu", which
   removes the field, so a Menu its owner has taken as their own no longer reads as
   derived. One that no owner has confirmed still does, which is what `R-11` asks.
2. **The Restaurant is created unclaimed,** per `G7`. `V21` publishes a page about a
   real, named business that has not been involved. That is a data-protection and
   business-representation question rather than a store-review one; it belongs to
   `UC-ARO`, and is noted here only because `V21` is where the page starts existing.
3. **A published Restaurant may have no image,** per `R-4`. The consumer app must render
   a page for a real, named business with no photograph of it, which is the same
   presentation question as point 2 one notch weaker. Recorded here because `V9` is
   where the image becomes optional. Such a Restaurant can be given one afterwards from the Admin App's
   "Attach a restaurant photo" ([#1510]).

Neither blocks the current release candidate. Both are recorded here so they are not
discovered in review.

## Related GitHub Scope

- Part of epic [#1495], the verification work in flight.
- [#1472] — `admin`-gates the callable. The enforcement behind `V13` and `R-6`.
- [#1473] — moves the Operator surface into `bite-tribe-admin`. `V2`, `V3`, `V5`.
- [#1078] — ownership-scoped `firestore.rules`. Closed the "Not enforced" half of
  `Authorization`, and re-authorised the post-transaction image write through the
  Operator's `admin` clause until [#1504] removed that write (`R-10`, `E11`).
- [#1069] / [#1077] — owner assignment, delivered outside this flow. `G7`, `R-15`, `UC-ARO`.
- [#1506] — the Candidate list's server-side order and the statement that more are
  pending. `V2`, `V3`, `R-17`.
- [#1507] — paging the Candidate list, the other half of `R-17`. `V2`, `V3`, `V3a`;
  retired `E8`.
- [#1521] — built `V16`'s guard on `verifiedRestaurantId`. `R-18`; retired `E9`.
- [#1522] — detection recognising a verified place after its name or position was
  corrected. `R-19`, `E10`.
- [#1498] — a Bite that already belongs to a Restaurant is skipped, not reassigned.
  `V18`, `V19`, `V23`, `R-20`, `E7`.
- [#1499] — removing the `merged` status and its resolution branch. `V17`, `E5`.
- [#1504] — the image upload moved in front of the transaction; the form's image is optional. `V11a`, `R-10`, `E11` (closed).
- [#1497] — built detection's guard against writing `pending` onto a decided Candidate,
  closing the reset half of the now-retired `E9` that detection caused; [#1521] closed the
  duplicate that followed.
- [#1501], [#1508] and [#1502] — dismissal, in epic [#1495]: the backend writer, the
  Operator surface, and un-dismissal. `V4a`, `END-V1`, `R-13`, `UC-DIS`. All
  `[Secondary]`.
- [#1505] — showing the Bites verification skipped. The Operator-facing half of `R-20`
  and `skippedBiteIds`.
- [#1511] — marking a Menu as derived from Bite evidence and showing it in the consumer
  app. `R-11`, `RD-VRC-11`, and the first App Store content question.
- [#2214] — the owner's confirmation in the Business App that removes the marker.
  `RD-VRC-11`.
- [#1630] — epic for duplicate resolution (`V4b`, `R-14`, `UC-MRC`), `[Secondary]` and
  deferred deliberately.

## Related Domains

- [Restaurant](../domain/restaurant.md)
- [Bite](../domain/bite.md)
- [User](../domain/user.md)

## Related Pages

- [Recorded Decisions](../decisions/recorded-decisions.md) — `RD-VRC-6` to `RD-VRC-16` bind this page. They were restored
  from a working transcript when the register was centralised and are **not** confirmed
  against the code or the issues; see that page's `Provenance`.
- [Actogram Format](../overview/actogram-format.md)
- [Use Case Format](../overview/use-case-format.md)
- [UC - Detect Restaurant Candidate](uc-detect-restaurant-candidate.md)
- [UC - Operate BiteTribe In The Admin App](uc-operate-bitetribe-in-the-admin-app.md)
- [UC - Own And Claim Restaurants](uc-own-and-claim-restaurants.md)
- [UC - Maintain Restaurants In The Business App](uc-maintain-restaurants-in-the-business-app.md)
- [Implementation - Firebase Functions](../implementation/firebase-functions.md)

[#1069]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1069
[#1077]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1077
[#1078]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1078
[#1079]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1079
[#1164]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1164
[#1472]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1472
[#1473]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1473
[#1495]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1495
[#1497]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1497
[#1498]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1498
[#1499]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1499
[#1501]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1501
[#1502]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1502
[#1504]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1504
[#1505]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1505
[#1506]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1506
[#1507]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1507
[#1508]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1508
[#1510]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1510
[#1511]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1511
[#1521]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1521
[#1522]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1522
[#1567]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1567
[#1615]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1615
[#1630]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1630
[#1631]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1631
[#2172]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2172
[#2214]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2214
[#2216]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2216
[#2141]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2141
[#2328]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2328
[#2346]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2346
