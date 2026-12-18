# Restaurant

## Purpose

A Restaurant represents a verified or managed place context around Bites.

Restaurants are not the primary content unit of BiteTribe. They exist to make Bites easier to understand, group, discover, and act on.

## Why It Exists

The goal of a Restaurant is to help users answer:

> Where can I get this Bite, and what else can I understand about this place?

Restaurant context should support dish-first discovery rather than becoming a generic restaurant directory.

## Business Rules

- A Restaurant can contain many Bites.
- A Bite can optionally link to a verified Restaurant through `restaurantId`.
- A Bite can still have a `place` string when no verified Restaurant exists.
- A Restaurant can have one menu.
- A Restaurant can have an address and GPS position.
- A Restaurant can have social media links, opening hours, description, and image.
- A day of the opening hours is open only when it is marked open **and** has at least one complete time range (`isOpenDay` in the model, issue [#2227]). The business overview counts open days by that rule and the consumer page shows a day as closed otherwise, so the two cannot disagree; the editor will not save a day marked open without its times. A range may cross midnight (22:00–02:00) and is shown as written.
- A social media link names its `network` from a fixed list, `LINK_NETWORKS` in the model: website, instagram, facebook, tiktok, x and linkedin (issue [#2224]). X replaced Twitter: a link stored as `twitter` is read as `x` everywhere it is shown, and becomes `x` the next time its Restaurant's links are saved. The consumer page shows each network's logo, a globe for a website, and the network's own spelling.
- Creating a Restaurant can update selected Bites with the new `restaurantId`.
- Verifying a Restaurant candidate creates the Restaurant through the backend, creates its initial Menu from the candidate Bites, updates every candidate Bite that does not already name a Restaurant with the new `restaurantId`, and records the verification on the candidate. A candidate Bite that already names one - picked by its Bite Creator after clustering - is left untouched, kept out of the initial Menu and listed in the candidate's `skippedBiteIds` (issue [#1498]). The full flow, its rules and its failure modes are in [UC - Verify Restaurant Candidate](../use-cases/uc-verify-restaurant-candidate.md).
- The initial Menu is a draft built from evidence, not a claim about the real menu: one item per distinct Bite dish name, priced with the average of the prices users reported, in a single `Dishes` category the business user edits afterwards. Not `Bites`, which it was called until [#2214]: a Bite is a guest's experience of a dish, a menu item is what the restaurant offers, and the category holds menu items. Menus created before then keep `Bites` until their owner renames it.
- Candidate-backed Restaurant creation should be idempotent: repeated verification of an already verified or merged candidate must return the existing verified Restaurant instead of creating another one.
- Verified versus unverified restaurant behavior is an active product area.
- A Restaurant records its owners and a claim state. The owner field and `claimStatus` exist on the model as of issue [#1074] and are written by an operator as of issue [#1077]; a missing `claimStatus` means `unclaimed`. The owner field is the set `ownerUserIds` since epic [#1614]. Ownership, assignment, and authorization are specified in [UC - Own And Claim Restaurants](../use-cases/uc-own-and-claim-restaurants.md) and are the prerequisite for every operational restaurant capability.
- Ownership is held by a normal user carrying an additional business role. There is no organisation entity; see [issue-1371](../history/records/issue-1371.md).
- **Ownership is assigned by an operator, never requested by a restaurant.** Verification happens off-system, on the call the operator is already having, so there is no claim document, no queue and no contested state. Issue [#1076] is closed as not planned.
- **A Restaurant can have up to ten owners, and they are equal** (`RD-UR-10`, issue [#1753]). Each holds every owner right: the Restaurant, its menu, its floor plan, its staff and its order notifications. Only an operator adds or removes an owner, one account at a time. Replacing an owner is revoke then assign, so the operator log carries two decisions with two reasons.
- Assigning is idempotent: repeating the same assignment returns the current state instead of writing a second grant, matching the `verifyRestaurantCandidate` rule below.
- An assignment target has to hold the `business` role. An owner without it would be named on a restaurant they cannot open, because every business-app route is gated on the role.
- Revoking removes one named owner. While another owner remains, nothing else changes. Revoking the last owner deletes `ownerUserIds`, `claimedAt` and `claimedAtTimestamp`, and sets `claimStatus: revoked`. Revoking an account that does not hold the Restaurant is refused rather than writing `revoked` over `unclaimed`, because "it was taken away" and "nobody ever held it" are different answers.
- Both operator actions require a reason. Cloud Logging is the only record an ownership change leaves; see [Implementation - Firebase Functions](../implementation/firebase-functions.md).
- Ownership grants maintenance rights only. Nothing moves when it changes: the Restaurant's Bites, menu and profile are untouched.
- **A Restaurant has staff, and the account holding it decides who they are.** Staff turns over with ordinary hiring, so it is not an operator decision (issue [#1537]). An owner adds and removes staff on the Restaurants it holds and on no others; an operator can do the same on any Restaurant, which is the way back when a Restaurant locks itself out.
- The staff record lives outside the Restaurant, one document per staff account naming its Restaurant. An account is staff at one Restaurant at a time, and being staff means holding the `staff` role and that record together — neither exists without the other. See [User Roles](../product/user-roles.md) and [Architecture - Auth](../architecture/auth.md).
- An account holding `admin` or `business` cannot be made staff, and cannot have a role taken from it through the staff surface. Staff is the narrowed set, so an account that already holds a wider one is not a staff account.
- A Restaurant will be able to have one Floor Plan, containing Rooms and Tables. See [Floor Plan](floor-plan.md) and [Table](table.md).
- **A Restaurant decides whether guests may order from the table, and it is off until it says otherwise.** `tableOrdering` holds the decision (issue [#1100]): `enabled`, the IANA `timeZone` its `openingHours` are written in, and an optional `pausedUntilTimestamp` for a staff-side stop. Absent on every Restaurant that has never been asked, and absent reads as off - ordering at the table is a commitment somebody has to watch a queue and carry food for, so a scanned code at a Restaurant that never opted in is refused rather than starting an order nobody is reading.
- **A Restaurant is "active" for ordering while a business account holds it.** There is no `active` field and adding one would be a third state nothing writes. An order placed at a Restaurant nobody holds lands in a queue no account can open, and `claimStatus: 'revoked'` is exactly a Restaurant that used to be able to take one. The scan resolution reads the owners and `claimStatus`, which the assignment callables already write.
- **The time zone belongs to `tableOrdering` rather than to `openingHours`.** A `DaySchedule` is a weekday and a pair of `HH:mm` strings and says nothing about where in the world that is, which cost nothing while nothing evaluated it. The scan resolution is the first reader that has to turn "18:00 to 23:00 on Friday" into an instant, and it runs on a server in UTC.
- **A Restaurant states its own facilities, and nobody else does.** `facilities` holds them (issue [#1830]), with `genderNeutralRestroom` as its first and only field. Every facility has three states: `true` is yes, `false` is no, and an absent field is a Restaurant that has not said - which is never shown as no. The account holding the Restaurant writes it in the business app; there is no way for a guest to suggest or correct a value, because a user-sourced flag would be unverifiable and could be used to target a venue. A nested object rather than a top-level key, so the next facility is a new field on it - the reasoning `tableOrdering` gives.
- **A Restaurant states what kind of venue it is, and nobody else does.** `categories` holds one or two of a fixed list (issue [#2131]), on the same rule as `facilities`: the account holding the Restaurant writes it in the business app, and an operator may; a guest cannot suggest one. Up to two, so a hybrid such as a café that is also a bakery can say both. An absent or empty field is a Restaurant that has not said and shows nothing; an unknown value is dropped on read. Category is the kind of venue, not the cuisine: Italian or Thai stays derived from the tags on its Bites. The list, in the order the business app offers it:

  | Value         | English label        |
  | ------------- | -------------------- |
  | `restaurant`  | Restaurant           |
  | `fine-dining` | Fine dining          |
  | `cafe`        | Café                 |
  | `bar`         | Bar                  |
  | `pub`         | Pub                  |
  | `bakery`      | Bakery               |
  | `dessert`     | Desserts & ice cream |
  | `street-food` | Street food          |
  | `food-truck`  | Food truck           |
  | `fast-food`   | Fast food            |
  | `food-hall`   | Food hall            |

  `food-truck` joined the list in [#2341], together with the mobile flag below, as [#2134] decided. Filtering the map or search by category is not built.

- **A mobile vendor has a fixed address and a current position.** Specified in [#2134]; the implementation is epic [#2340]. A Restaurant can be `mobile`, such as a food truck or a bicycle vendor. It keeps its regular fixed address and `position`, and adds a current position that only a holder writes: by hand in the business app ([#2342]), stale at the end of the day in the owner's local time, or by tracking from the BiteTribe phone app while it is open ([#2345]), and in the background too when the owner keeps it going ([#2347]), stale 15 minutes after the last report. A stale current position reads as location unknown, and the map then hides the vendor ([#2343]).
  - **The model is built** ([#2341]). The owner switches `mobile` on beside the categories in the business app, and switching it off removes the current position with it. `currentPosition` holds `latitude`, `longitude`, `mode` (`manual` or `tracked`), `setAtTimestamp` and `staleAtTimestamp`. The writer computes `staleAtTimestamp`, which is what puts "end of the day" in the owner's own time zone; `currentPositionAt` in the model library does it for both modes. Every reader goes through `currentPositionOf`, which reads a Restaurant that is not mobile, a malformed position, and a position at or past its stale time as unknown, and holds a stale time beyond 24 hours to that bound.
  - **The hand-set position is built** ([#2342]). A mobile vendor's "Current location" section in the business app writes a `manual` position from a tap on the map or the browser's location, with `currentPositionAt` computing the stale time at the next midnight on the owner's device. Setting it again replaces it, and Clear deletes `currentPosition`, which reads as unknown.
  - **Guests see it** ([#2343]). `loadMobileVendorsNear` reads a range on `currentGeohash`, the way `loadRestaurantsNear` reads `geohash`, and drops every result `currentPositionOf` reads as unknown. The home feed's map view reads it only while its "Food trucks" layer is on, which the guest's device remembers, around the device and within the 10 km the map's Bites are read in, and draws each vendor as a marker of its own, never clustered with the Bites. The `restaurant` store selector measures a mobile vendor's `distance` to its current position, and gives none while that is unknown; the page shows "Here now" with the time it was set, or "Location unknown right now", and the fixed address apart as the regular address.
  - **`currentGeohash` follows it.** `keepRestaurantGeohash` keeps it beside `geohash` ([#2308]), in the same single update, while the Restaurant is mobile with a usable current position, and removes it otherwise. Nothing writes when a position goes stale, so a nearby read still checks the stale time.
  - **The rules.** `firestore.rules` lets only an account holding the Restaurant write `mobile` and `currentPosition`: not another business account, not staff, and not an operator, whose create may not carry them either. `mobile` is a boolean; a new `currentPosition` needs `mobile` true, all five fields and no others, a place on the globe, a known `mode`, a `staleAtTimestamp` after `setAtTimestamp` and at most 24 hours after it, and a `setAtTimestamp` no more than five minutes ahead of the server's clock, so the 24 hours cannot be pushed into the future. `currentGeohash` is backend-owned, refused to every client.
  - **Its Bites match by link only** ([#2344]). A mobile vendor's Bites are the Bites linked to it, wherever they were eaten, never those near it or named like it. `matchRestaurantBites` in `utils` keeps, for a Restaurant whose `mobile` is set, only the Bites whose `restaurantId` equals its id exactly. The consumer restaurant page, on both routes, and the owner's dashboard read them with `loadLinkedRestaurantBites`, the `restaurantId ==` read Guest Bites makes, newest 300, with the visibility of the nearby read applied on the client: `isBiteVisibleTo` and the viewer's blocks. On the Bite route the source Bite is listed only when it is linked. Create Bite's `mergeNearbyRestaurants` adds each vendor `loadMobileVendorsNear` returns at its current position, with the distance to it; it never offers a vendor found by its fixed `geohash`, drops a Bite-derived entry linked to a vendor either read found, and joins a vendor to a Bite-derived entry by id only. `BiteDataAccessService` keeps the stored restaurants' read per kilometre of the guest's position but reads the vendors again each time Create Bite opens (`refreshMobileVendorsNear`, [#2478]), and `withVendorLinkChecked` reads the linked vendor once more when the Bite is posted, dropping the link when `currentPositionOf` finds no position. A fixed Restaurant's matching is unchanged.

  - **Its owner links earlier Bites** ([#2346]). On Guest Bites, the owner of a mobile vendor links an earlier Bite that names it and carries no `restaurantId`, through `linkBiteToRestaurant`, or dismisses it. A dismissal is `restaurants/{restaurantId}/dismissedBiteLinks/{biteId}`, written and read by the backend alone; the rules refuse every client.

  The full contract is in [UC - Find And Run A Mobile Vendor](../use-cases/uc-find-and-run-a-mobile-vendor.md).

- **A Restaurant states what fits a diet, and says so as its own claim.** Since issue [#2194] it declares dietary labels on each menu item and on each variant (`dietaryLabels`), the labels a dish _can be made_ to fit on request (`dietaryOptions`), and statements about its whole kitchen (`dietaryStatements`: fully plant-based, fully vegetarian, fully halal, fully kosher, a dedicated gluten-free kitchen) with a free `crossContaminationNote`. The vocabulary and each label's class are owned by [UC - Find Dishes That Fit A Dietary Choice](../use-cases/uc-find-dishes-that-fit-a-dietary-choice.md) (`R-1`); an unknown stored value is dropped on read, and every reader shows the claim as declared by the restaurant (`RD-DC-1`). The menu item labels are kept in the menu's `dietary` field since [#2198] and written only by the `saveMenuDietaryLabels` callable, for the account holding the Restaurant or an operator; the rules refuse the field to every client. A label diners' disputes removed is kept there as removed and locked, and so is every label that includes it, such as `vegan` once `vegetarian` is removed ([#2557]); the removed label counts as one of the Restaurant's `dietaryStrikes`, which only the backend writes; at 3 strikes within 12 months the Restaurant's new labels wait for an operator (`RD-DC-7`). The owner may ask for a removed label back with evidence, and an operator restores it - which takes its strike back and discards its disputes - or confirms the removal, which keeps the strike (`RD-DC-8`, [#2199]). The statements and the note are written only by the `saveRestaurantDietaryStatements` callable, which checks the note before another account can read it (`RD-UR-11`), and the rules refuse a client write of either. They are not tags: a `#vegan` on a Bite stays as typed.

- **A guest can follow a Restaurant; the Restaurant sees how many, never who.** Since issue [#2132] a member account follows a stored Restaurant from its page. The follow is `/users/{uid}/followedRestaurants/{restaurantId}` (`restaurantId`, `createdAt`, `createdAtTimestamp`), kept under the guest and readable by the guest alone. `followersCount` on the Restaurant is kept by the `incrementRestaurantFollowersOnFollow` and `decrementRestaurantFollowersOnUnfollow` triggers, never below 0, and `firestore.rules` refuses it from every client, the holder and the operator included. The rules refuse a follow of a place with no Restaurant document, and an anonymous table guest's follow. Deleting an account deletes its follows, which lowers the counts. A follow of a Restaurant that is later deleted stays under the guest and counts nothing. What a follower receives is [#2318]; the owner's view of the count is [#2133].

- Restaurant tags are derived from the Bites at the place and are not stored on the Restaurant. Bites keep tags exactly as they were typed, so the derived list compares them with a leading `#` stripped and case folded, shows the first spelling that survives that folding, and never shows the `#`. See issue [#1389] and [issue-1389](../history/records/issue-1389.md).

## Required Data

Current model fields:

| Field         | Current name in code | Description                   |
| ------------- | -------------------- | ----------------------------- |
| Restaurant id | `id`                 | Unique restaurant identifier. |
| Name          | `name`               | Restaurant or place name.     |
| Position      | `position`           | GPS position.                 |

## Optional Data

- `distance`
- `image`
- `imagePath`
- `imageStatus`, `imageUploadStartedAtTimestamp` - where a photo being
  uploaded has got to, as on a Bite and a profile (issue [#2126]): `pending`,
  `failed`, or the image check's `uploaded` or `refused` (issue [#2141])
- `imageRefusalCategory` - why the image check refused the latest photo,
  while `imageStatus` is `refused` (issue [#2141])
- `imageCheckAttempts`, `imageCheckNextAt`, `imageCheckPath` - the wait on a
  photo whose image check could not run, until `recheckPendingImages` checks
  it again; written by the backend alone (issue [#2142])
- `address`
- `menuId`
- `menuReviewedAt`, `menuReviewedAtTimestamp` - when an account holding the
  Restaurant last saved its menu in the business app (issue [#2126])
- `unsaved`
- `restaurantCandidateId`
- `biteIds`
- `bites`
- `ownerUserIds`
- `claimStatus`
- `claimedAt`
- `claimedAtTimestamp`
- `socialMediaLinks`
- `description`
- `openingHours`
- `tableOrdering`
- `facilities`
- `categories`
- `mobile` - a venue that moves (issue [#2341])
- `currentPosition` - where a mobile vendor is now, and when that goes
  stale; written by a holder alone (issue [#2341])
- `currentGeohash` - the geohash of `currentPosition`; written by the backend
  alone (issue [#2341])
- `followersCount` - how many guests follow the Restaurant; written by the
  backend alone (issue [#2132])
- `dietaryStatements`
- `crossContaminationNote`
- `createdAt`
- `createdAtTimestamp`
- `updatedAt`
- `updatedAtTimestamp`

Future or expanding data:

- verification status
- floor plan rooms and tables (issue [#1080])
- derived tags from Bites
- aggregate rating and rating count
- menu-item-to-Bite links
- availability or reservation metadata

## Relationships

```text
Restaurant
|-- Bites
|-- Menu
|-- Address
|-- Location
|-- Social Links
|-- Owner or business maintainer (future/expanding)
|-- Floor Plan (planned)
    |-- Rooms
        |-- Tables
            |-- Table Visits
                |-- Orders
```

## Lifecycle

```text
Place appears through Bite context
|
Restaurant candidate or business-created restaurant
|
Restaurant saved
|
Menu created (seeded from Bite evidence for verified candidates)
|
Bites linked through restaurantId
|
Profile enriched with image, address, opening hours, links, and description
|
Visible in Bite, restaurant, menu, search, and business flows
```

Current implementation notes:

- Restaurants are stored in `/restaurants/{restaurantId}`.
- Creating a restaurant also creates a menu document and stores the `menuId` on the restaurant. The business app create path writes an empty menu; candidate verification writes the initial menu derived from the candidate Bites.
- If `biteIds` are provided during creation, those Bites are updated with the new `restaurantId`.
- Candidate-backed creation uses `verifyRestaurantCandidate` so restaurant creation, menu creation, Bite linking, and candidate status changes happen in one backend transaction.
- Candidate verification stores `verifiedRestaurantId`, `verifiedAt`, `verifiedAtTimestamp`, and `verifiedByUserId` on `/restaurantCandidates/{candidateId}`.
- A Restaurant's `imagePath` after an upload is written only by `setRestaurantImagePathOnUpload`, once the image check passed the photo (issue [#2141]). A refused photo is deleted and the Restaurant keeps the photo it had. A photo the check could not judge stays `pending` and is checked again by `recheckPendingImages`, which publishes or refuses it the same way, or marks it `failed` after about 16 hours (issue [#2142]). A photo stored before the image check is checked once by the `image-moderation-backfill` migration, which takes a refused one down with its `imagePath`, so the Restaurant has no photo until one is chosen (issue [#2143]). `firestore.rules` refuses a holder's write of `imagePath`, `imageRefusalCategory`, `image`, the `imageCheck*` fields, and any `imageStatus` but `pending` and `failed`; an operator's write stays open. The admin app's new-restaurant page writes the Restaurant `pending` before it uploads, so the trigger has a document to publish on, and removes it again if the upload fails.
- Ownership is assigned and revoked through `assignRestaurantOwner` and `revokeRestaurantOwner`, both admin-only, both transactional, and both logging through `logOperatorAction`. The operator surface is `restaurant-ownership` in the admin app, which reuses the account list issue [#1476] built rather than adding a second way to find an account.
- Staff is `addRestaurantStaff`, `removeRestaurantStaff` and `listRestaurantStaff`, admitting `business` or `admin` and then reading `ownerUserIds` to decide which Restaurant the caller reaches. They write `/restaurantStaff/{uid}` and the `staff` claim together, and log through `logOperatorAction` like the ownership pair. The surfaces are `restaurant/:restaurantId/staff` in the business app and the staff card on `restaurant-ownership` in the admin app.
- Live table state is `transitionTableState`, admitting `staff`, `business` or `admin` and then reaching its Restaurant through `/restaurantStaff/{uid}` for a staff account and through `ownerUserIds` for the other two. It writes `/restaurants/{id}/tableStates/{tableId}` and one append-only entry under `/restaurants/{id}/tableStateTransitions` in a single transaction, and is the only writer of either - `firestore.rules` refuses every client write to both. It is deliberately outside `logOperatorAction`: a seating happens hundreds of times a service and its record belongs to the restaurant, not to the operator trail. No surface calls it yet ([#1092]).
- The assignment is a Firestore document field, never a custom claim. It then takes effect immediately rather than after up to an hour of token lifetime, there is no 1000-byte claim payload to grow into, and issue [#1078]'s rules read documents anyway — a claim copy would be a second version of one fact that can disagree with it.

## Permissions

- Guest
  - Guest behavior is not the main authenticated app flow today.
- Registered user
  - View restaurant and place context through Bite flows.
  - Follow and unfollow a Restaurant (issue [#2132]).
  - Browse restaurant Bites and menu pages.
- Business user or admin
  - Create Restaurant.
  - Edit Restaurant.
  - Maintain image, address, position, opening hours, social links, description, facilities, and menu.
- Business user, on a Restaurant it holds
  - Mark it mobile and set its current position; an admin cannot (issue [#2341]).
- Business user, on a Restaurant it holds
  - Add and remove the staff on that Restaurant.
- Admin
  - Assign a verified Restaurant to a business account, and revoke that assignment.
  - Add and remove the staff on any Restaurant, held or not.
  - Verification and moderation are otherwise future or operational capabilities, not fully modeled as permissions today.

## Use Cases

Supported today:

- Open verified Restaurant from Bite.
- Open unverified place from Bite.
- View all Bites of a Restaurant.
- View Restaurant menu.
- Follow a Restaurant.
- Search Restaurants.
- Create Restaurant in business app.
- Verify Restaurant candidate in admin app.
- Assign and revoke Restaurant ownership in admin app.
- Edit Restaurant in business app.
- Maintain address, position, social links, opening hours, description, facilities, image, and menu.

Related future or expanding use cases:

- Distinguish verified and unverified Restaurants more clearly.
- Suggest verified Restaurant candidates from nearby/fuzzy Bites.
- Link menu items to Bites.
- Show Restaurant tags derived from Bites.
- Support availability, reservation, contact, or visit planning from menu items.
- [UC - Own And Claim Restaurants](../use-cases/uc-own-and-claim-restaurants.md)
- [UC - Configure Restaurant Floor Plans And Tables](../use-cases/uc-configure-restaurant-floor-plans-and-tables.md)
- [UC - Manage Tables During Service](../use-cases/uc-manage-tables-during-service.md)
- [UC - Order At The Table Through A QR Code](../use-cases/uc-order-at-the-table-through-a-qr-code.md)

## Related Epics

- Restaurant menu
- Menu items linked to Bites — shipped in [#1113]
- Search
- BiteTrail packages
- Issue [#735] - Restaurant Interaction Platform, the umbrella for ownership, floor plans, table management, QR ordering, and Bites from orders

## Technical Implementation

Firestore:

```text
/restaurants/{restaurantId}
/menus/{menuId}
/bites/{biteId}
/restaurantCandidates/{candidateId}
```

Frontend and shared model:

```text
libs/bite-tribe-common/model/src/lib/restaurant.ts
libs/bite-tribe-common/model/src/lib/menu.ts
libs/bite-tribe-common/model/src/lib/order-line.ts
libs/bite-tribe/api/src/lib/restaurant-api/restaurant-api.service.ts
libs/bite-tribe/api/src/lib/menu-api/menu-api.service.ts
libs/bite-tribe/restaurant/page
libs/bite-tribe/menu/page
libs/bite-tribe-admin/restaurants/page
libs/bite-tribe-admin/restaurants/data-access
libs/bite-tribe-business/restaurant/page
libs/bite-tribe-business/edit-menu/page
```

Cloud Functions:

```text
searchRestaurants
verifyRestaurantCandidate
assignRestaurantOwner
revokeRestaurantOwner
backfillMenuItemIdsCallable
```

Storage:

```text
images/restaurants/{restaurantId}/{filename}
```

## Current Limitations

- **Ownership is written and enforced, and not yet visible.** An operator assigns and revokes a Restaurant as of issue [#1077], and issue [#1078] made `apps/bite-tribe-firebase/firestore.rules` read the owner field (`ownerUserIds` since [#1754]): a Restaurant, its Menu and its Bite trails are writable by the account named on the document and by an Operator, and by nobody else. The four ownership fields themselves are writable by no client at all, so an assignment can only be made through the callables. The rules bind production on merge - they deploy from CI on every push to `develop` since [#1567] - and one thing is still true: nothing _reads_ the field in the UI — scoping the business dashboard to the assigned restaurants is issue [#1079], so an account can still open the edit form for a Restaurant it does not hold and is refused on save. See [UC - Own And Claim Restaurants](../use-cases/uc-own-and-claim-restaurants.md).
- The `RestaurantClaim` model was removed with issue [#1077]. It was added in [#1074] for the self-service claim flow of [#1076], never had an importer, and direct assignment produces no claim document. `RestaurantClaimStatus` lost `pending` and `disputed` with it: both existed only because of the review queue.
- **A menu item can be referenced, and carries its menu's currency.** Issue [#1099] gave `MenuItem`, `Category` and every variant an `id`, generated once and never reused, and issue [#1598] extended that to every extra, and made the business editor and both renderers key by it rather than by `title` and `name` - so renaming a dish or reordering a category no longer moves the entry anything else points at. `backfillMenuItemIds` on the admin migrations surface fills in menus written before that, and the client fills in whatever it still finds missing on read. A menu states its currency since issue [#1102], which the consumer menu and the business editor render, and a Bite created from a menu item carries it since issue [#2129]. A menu that states none passes none, and the Bite form fills the currency the way it does for any new Bite - from the location or the user's preferred one, visibly and changeably - rather than the `EUR` it used to hardcode.
- **A category's extras are authorable, readable and orderable.** Issue [#1598] finished `Category.extrasBlock`, which had carried extras since before stage 3 with nothing rendering them and no way for an owner to write one. An extra now has an `id` on the same terms as an item's - filled for older menus by the same `backfillMenuItemIds` migration and by the client on read - and `RD-TS-35` settles that it belongs to the **category**, applying to every dish printed under it, with `menuExtrasForItem` the one place that rule is applied. The business editor has an extras section per category with add, rename, reprice and remove; the consumer and public menus print the block under the dishes; the ordering screen replaces it with a tick box per orderable dish. A submitted line records each extra by id, name and price, `submitTableOrder` revalidates each against the live menu, and `extraMissing` and `extraPriceChanged` name the extra and both prices when one has been withdrawn or repriced mid-meal (`RD-TS-36`). What is still not expressible is an extra offered on only some items of a category, or any option group with a cardinality rule.

- **A scanned table code resolves, and an owner can turn table ordering on.** Issue [#1100] added `resolveTableQrToken`, which validates the rules of [UC - Order At The Table Through A QR Code](../use-cases/uc-order-at-the-table-through-a-qr-code.md) and answers with a restaurant, a room, a table and a menu, or with one of ten distinct refusal reasons. `Restaurant.tableOrdering` is written by the business app's restaurant page as of issue [#1102] - `enabled` and the IANA `timeZone`, with a staff-side pause carried through rather than set, since no surface starts one. Ordering being off is no longer a refusal: `tableOrderingDisabled` is an ordering verdict on a scan that _resolved_ (`RD-TS-6`), so a restaurant that takes orders from a person with a notepad still shows the guest its menu - and since issue [#1597] it shows it even when every dish is marked off.
- Verified versus unverified Restaurant rules are still evolving.
- A Bite can use `place` without a `restaurantId`, so restaurant matching can be fuzzy or incomplete.
- Candidate verification currently relies on a business-user workflow and callable auth; explicit role-based authorization is not fully modeled here.
- Menu item actions are not yet connected to Bite creation, reservation, or contact flows.
- Aggregate rating/tag behavior is derived from Bites and not fully formalized in the Restaurant model. Tag deduplication is a display concern in `libs/bite-tribe/restaurant/page`, folding only the `#` prefix and case; near-duplicates such as `asian food` and `asianfood` still show twice, and search and tag suggestions still read the raw stored strings.

## Future Ideas

- Restaurant verification workflow.
- Restaurant candidate detection from nearby Bites.
- Menu item to Bite creation.
- Restaurant tags from Bites.
- Availability and reservation flows.
- Better Restaurant data quality checks.

## Sources Used

- [Mission](../product/mission.md)
- [Principles](../product/principles.md)
- [Glossary](../product/glossary.md)
- Use Cases section in [SSOT](../README.md)
- [Personas](../product/personas.md)
- [Bite](bite.md)

[#735]: https://github.com/muhammedgaygisiz/travellers-apps/issues/735
[#1074]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1074
[#1076]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1076
[#1077]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1077
[#1078]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1078
[#1079]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1079
[#1080]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1080
[#1092]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1092
[#1099]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1099
[#1100]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1100
[#1102]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1102
[#1103]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1103
[#1113]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1113
[#1389]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1389
[#1476]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1476
[#1537]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1537
[#1567]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1567
[#1597]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1597
[#1598]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1598
[#1498]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1498
[#1830]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1830
[#1754]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1754
[#1753]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1753
[#1614]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1614
[#2126]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2126
[#2129]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2129
[#2131]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2131
[#2194]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2194
[#2198]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2198
[#2199]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2199
[#2134]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2134
[#2141]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2141
[#2142]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2142
[#2143]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2143
[#2214]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2214
[#2224]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2224
[#2227]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2227
[#2132]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2132
[#2318]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2318
[#2133]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2133
[#2340]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2340
[#2341]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2341
[#2342]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2342
[#2343]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2343
[#2344]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2344
[#2345]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2345
[#2347]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2347
[#2308]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2308
[#2346]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2346
[#2478]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2478
[#2557]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2557
