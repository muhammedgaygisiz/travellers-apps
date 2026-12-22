# Bite

## Purpose

A Bite represents a real food experience shared by a user.

It is the central entity of BiteTribe and the smallest unit of food-discovery content in the platform.

Unlike restaurant review platforms, BiteTribe treats dishes as first-class citizens. Restaurants, places, menus, profiles, maps, bucket lists, and BiteTrails exist as context around a Bite.

## Why It Exists

The goal of a Bite is to help another user answer:

> What should I eat?

rather than only:

> Which restaurant should I visit?

A good Bite makes one concrete dish understandable enough that another person can decide whether it is relevant for them.

## Business Rules

- A Bite should represent exactly one dish or food item.
- A Bite belongs to one creator.
- A Bite belongs to one place context.
- A Bite has one geographic position.
- A Bite can optionally be linked to a verified restaurant.
- A Bite may contain multiple tags.
- A tag typed on the Bite form is committed by a delimiter, by Enter, by
  leaving the field, and by submitting the form. The field is live state that
  nothing else drains, so a tag left in it used to be posted as nothing at all.
  See issue [#1391] and [issue-1391](../history/records/issue-1391.md).
- **A Bite can carry the creator's dietary labels** - what the creator says the
  dish fitted, stored as `dietaryLabels` from the fixed vocabulary that
  [UC - Find Dishes That Fit A Dietary Choice](../use-cases/uc-find-dishes-that-fit-a-dietary-choice.md) owns (issue [#2195]).
  They are not the free-text `tags`, and a `#vegan` tag stays a tag. They are
  the creator's claim and are always shown as theirs; a linked menu item's
  labels are the restaurant's and stay a separate source. Only the creator
  writes them, `firestore.rules` refuses a value outside the vocabulary, and
  `explainBite` is never given them.
- **A Bite can name the BiteTribe users its creator ate with** - its _tagged
  users_, stored as uids in `taggedUserIds`. They are not the free-text `tags`
  above, and the two are never named interchangeably. See epic [#1915].
  - At most ten, and never the creator. `firestore.rules` refuses a write that
    breaks either.
  - Only an account the creator follows, with a public profile, and with no
    block in either direction may be **added**. Rules cannot read that per uid,
    so the `validateBiteTaggedUsersOnWrite` trigger drops every uid that fails
    after the write, and writes back only when the list changed (issue
    [#1916]).
  - Following and a public profile gate the act of tagging, not the tag:
    unfollowing somebody later, or them turning private, leaves the uid on the
    Bite. A tagged user who turned private is left out where the list renders.
  - A block in either direction removes the tag. `blockUser` takes each account
    off the other's Bites, and the trigger drops a blocked uid from any Bite
    written afterwards.
  - Deleting an account takes its uid off every Bite that lists it.
  - A tagged user can take themselves off a Bite with the `removeSelfFromBiteTags` callable, which removes the caller's uid and nothing else; only the Bite's owner may write the Bite under the rules, so it cannot be a client write. Nothing stops the creator tagging them again (issue [#1920]).
- A Bite can be liked, but not by its own creator. On their own Bite the
  creator still sees the reaction chip, as a read-only label rather than a
  control, and it is left out entirely while the Bite has no reactions yet. See
  [issue-1401](../history/records/issue-1401.md). Only the client holds this rule:
  `firestore.rules` admits a reaction from any member under their own uid, the
  creator included, and the like triggers do not check it.
- A Bite can be reviewed.
- A review can be answered. A root review opens a thread, any authenticated user
  may reply inside it, and replies are one level deep. A new root review is a new
  conversation, not a continuation of an existing one. See [issue-1283](../history/records/issue-1283.md).
- A review or reply can be edited by its author, and the edit changes its text only.
  Its Bite, its thread, whom it answers, its author and its creation time are fixed when
  it is written, and `firestore.rules` refuses an author's update to any of them. An
  edited review carries `updatedAt` and is shown as edited. See
  [UC - Inspect Bite Details](../use-cases/uc-inspect-bite-details.md) and issue [#721].
- A review or reply can be deleted by its author, through the `deleteReview` callable
  only. One nobody answered is removed; one somebody answered becomes a tombstone -
  the same document without its text, `author` or `authorId`, with `deletedAt` set - so
  the replies under it keep their parent. A tombstone takes no new reply and goes when the
  last reply under it does. See the Review Delete Contract in
  [UC - Inspect Bite Details](../use-cases/uc-inspect-bite-details.md) and issue [#2116].
- A review or reply can be reported by any other member, once per account, through the
  `reportReview` callable. The report is a `/reviewReports/{reviewId}_{reporterUid}`
  document only an operator can read; it changes nothing on the review, and it is deleted
  with the review. See the Review Report Contract in
  [UC - Inspect Bite Details](../use-cases/uc-inspect-bite-details.md) and issue [#2117].
- An operator can hide a reported review or reply. Its text and author name move to the
  operator-only `/hiddenReviews/{reviewId}`, which its own author may also read, and the
  review document stays without them, marked `hiddenAt`, so its replies keep their parent.
  The copy is deleted with the review, with its Bite and with its author's account. See the
  Review Hide Contract in [UC - Inspect Bite Details](../use-cases/uc-inspect-bite-details.md)
  and issue [#2118].
- A Bite can be added to bucket lists.
- A Bite can be part of BiteTrail-based journeys.
- A Bite is the only entity with a public share link and a native deep link
  (`/s/bite/*`). Users, bucket lists, restaurants, and BiteTrails are not
  shareable. See [issue-1190](../history/records/issue-1190.md).
- A Bite should have an image because the image is a core trust signal.
- **A Bite is listable once its photo is uploaded**, and only then: exactly
  when `imageStatus` is `uploaded`, which `setBiteImagePathOnUpload` writes
  from a finalized Storage object once the image check has passed the photo.
  `pending`, `failed`, `refused` and an absent status are not listable. A non-listable Bite is shown to its creator and to nobody else:
  not in the nearby feed, the three searches, the weekly page or a bucket list,
  and its share link answers exactly like a Bite id that does not exist.
  Its creator still finds it on every surface, with the failed-upload tile
  telling them it is visible only to them and offering the retry. It cannot be
  added to a bucket list. The Bite form's nearby-restaurant and tag suggestions
  are derived from the Bites in the viewer's feed, so a hidden Bite contributes
  to neither. See issue [#1717].
- **Listability is a visibility rule, not a domain invariant.** A Bite without
  its photo is still a valid Bite: creation, storage, `biteCount`, the
  leaderboard and deletion ignore it, and a Bite already in a bucket list keeps
  its place in `biteIds` and is hidden rather than removed. It is not a
  moderation control either - it hides a poster's own incomplete Bite and
  offers the fix. The rule is `isBiteVisibleTo` in
  `libs/bite-tribe-common/model/src/lib/bite-listability.ts`; the callables
  carry a copy that `bite-listability-parity.spec.ts` keeps in step.
- Deleting a Bite currently deletes the Firestore document and attempts to delete its stored image.
- Deleting a Bite must decrement the creator's `biteCount` aggregate because Bite creation increments it.
- A Bite can be deleted by its creator, and by a BiteTribe operator. The
  operator path is `deleteBiteAsOperator`, it requires the `admin` role and a
  short reason, and it exists so content that has to come down — abusive,
  illegal, or simply not food — has a removal path short of the Firebase
  console. See [UC - Operate BiteTribe In The Admin App](../use-cases/uc-operate-bitetribe-in-the-admin-app.md) and issue [#1475].
- **An operator removal is a delete, not a hide.** There is no `hidden` field
  and no tombstone: hiding would need a flag respected by every read path, and
  every read path is the expensive part. The cost accepted in exchange is that a
  wrongly deleted Bite cannot be restored and there is nothing to show an author
  who disputes it, which is why the reason is required rather than optional —
  Cloud Logging is the only record the action leaves.
- **Nothing downstream may be left referring to a deleted Bite.** The operator
  delete removes the likes subcollection, every review and reply in the thread,
  and every Storage object under the Bite's prefix; and it drops the stale id
  from every restaurant candidate, bucket list and BiteTrail that named it. The
  candidate's `evidence.biteCount` is rewritten to match what is left, because it
  is the length of that array and an operator deciding whether to verify reads
  it. Removing the reference from a bucket list or a BiteTrail is part of the
  contract rather than a nicety. Since issue [#1717] `loadBitesByBucketlist`
  drops an id with no document behind it, so a stale id no longer renders as a
  nameless, imageless Bite - but it stays in `biteIds` and is resolved again on
  every open, and hiding a reference is not removing it. The creator's own
  delete still drops the id from no bucket list; that is a separate defect.
- Historical references after deletion are a product question, not a fully established current rule.

## Required Data

Current model fields:

| Field             | Current name in code | Description                                            |
| ----------------- | -------------------- | ------------------------------------------------------ |
| Unique identifier | `id`                 | Unique Bite identifier.                                |
| Dish image        | `image`              | Image data/reference used during creation and display. |
| Dish name         | `name`               | Name of the dish or food item.                         |
| Place             | `place`              | Human-readable place or restaurant name.               |
| Price             | `price`              | Price paid or entered by the creator.                  |
| Location          | `position`           | GPS position of the Bite.                              |

Required by product intent, but optional or not strictly enforced in the shared TypeScript model today:

| Field             | Current name in code              | Description                                                                                                                               |
| ----------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Creator           | `userId`                          | User who created the Bite. It is set when the Bite is created.                                                                            |
| Created timestamp | `createdAt`, `createdAtTimestamp` | Created during Bite creation for display, sorting, and queries.                                                                           |
| Currency          | `currency`                        | Original currency of the entered price.                                                                                                   |
| Rating            | `rating`                          | Optional user evaluation signal today, but important for content quality.                                                                 |
| Address status    | `addressStatus`                   | New Bites start as `pending`; backend geocoding marks them `resolved` or `failed`. An edit that moves the Bite sets it back to `pending`. |

## Optional Data

- `description`
- `tags`
- `taggedUserIds` - the users the creator ate with (epic [#1915])
- `dietaryLabels` - what the creator says the dish fitted (issue [#2195])
- `restaurantId`
- `geohash`
- `imagePath`
- `updatedAt`
- `updatedAtTimestamp`
- `city`
- `region`
- `country`
- `countryCode`
- `formatted`
- `distance`
- `likes`
- `thumbup`
- `drooling`
- `mindblown`
- `priceInPreferredCurrency`
- `priceInPreferredCurrencySymbol`
- `visitId` - the meal it came from, on a Bite made from a closed table visit
  (issue [#1112])
- `menuItemId` and `variantId` - the dish it was ordered as, on a Bite made from
  an order (issue [#1113]). Both, because a large and a small Margherita are one
  dish on the menu and two different things to eat, and a rating belongs to what
  was eaten. The Bite's own content is copied onto it at creation, so a dish that
  is renamed or deleted leaves every Bite of it intact and readable under that
  name (`RD-TS-53`). The detail page reads only the restaurant's dietary labels
  for the dish off the current menu (issue [#2195])
- `menuItemLinkedBy` - who set `menuItemId` (issue [#2216]): `guest` when the
  Bite's author chose the dish, from an order or from a dish's Create Bite
  button; `verification` when candidate verification grouped the Bite into the
  Initial Menu item it built from the Bite's dish name; `owner` when the
  restaurant's owner linked it on the Business App's Guest Bites page. Absent
  on guest links made before the field. Guests see no difference between the
  three; the field is kept so a label, or a check on owners who link
  selectively, can be added from evidence later
- `menuLinkDismissed` - the restaurant's owner said the Bite is about nothing on
  their menu (issue [#2216]), so Guest Bites stops offering it. The Bite is
  otherwise unchanged and shows wherever it did

None of those three is a field on the create form, and none of them can be: a
guest can neither see nor change them. They are merged onto the document at
submit, off the draft the creation session was seeded with, and only while the
Bite is still about the restaurant that draft named (`RD-TS-54`). Before issue
[#1114] they were simply dropped between the draft and Firestore, so a Bite
written through the app carried no link at all.

Future or not currently part of the Bite model:

- duplicate-detection metadata
- generated dish description
- food-recognition metadata

## Relationships

```text
Bite
|-- User (creator)
|-- Restaurant (optional verified restaurant link)
|-- Menu Item (optional, with the variant, on a Bite ordered from a menu)
|-- Table Visit (optional, on a Bite made from a closed visit)
|-- Place (human-readable place context)
|-- Location (GPS position and geohash)
|-- Bucket Lists
|-- BiteTrails
|-- Likes
|-- Reviews
```

## Lifecycle

Target product lifecycle:

```text
Draft
|
Image selected or uploaded
|
Location determined
|
Place or restaurant selected
|
Saved
|
Photo uploaded, so listable
|
Visible in feed, map, search, profiles, restaurants, bucket lists, or BiteTrails
|
Edited, deleted, or referenced by surrounding journeys
```

Current implementation notes:

- The app creates the Bite document id locally before image upload so the image can reference the Bite id.
- `geohash` is derived from the Bite position at creation by the app, so an offline Bite is queryable at once, and again by `enrichBiteAddressOnWrite` whenever the position changes.
- New Bite documents are written with `addressStatus = pending`; `enrichBiteAddressOnWrite` reverse-geocodes the Bite position asynchronously and writes `city`, `region`, `country`, `countryCode`, `formatted`, `geohash`, and a final address status.
- The address is derived from the position alone, so it follows the position rather than the restaurant: an edit that moves the Bite - picking a restaurant elsewhere moves it - derives the address again, and an edit that keeps the position leaves it alone. The edit form clears the old address and sets `addressStatus = pending` when it saves a moved Bite, so the Bite shows no place rather than the one it left until the new address lands. Fields the new result lacks are deleted, and a failed geocode clears the old address instead of keeping it. The author's `countryCodes` follow the move: the new country is added (and celebrated when it is a first) and the old one dropped once no other Bite of theirs is there.
- Until the trigger watched updates, an edit that moved a Bite kept the city, country and geohash of the place it was first posted at, so it stayed in the old place's location and country searches. No backfill was run for those Bites: the trigger compares the stored `geohash` with the position, so each one is re-derived on its next write.
- Older Bite documents without address enrichment are migrated through the business migrations backfill path, which calls `backfillBiteAddress` for the selected Bite.
- Enriched city data is what Bites search matches a city against (`searchBites`, issue [#2026]).
- During Bite creation, `getCurrencyByPosition` can resolve the selected position to a country currency and prefill the form currency; the user's preferred currency remains the fallback.
- During Bite creation, the user selects the Bite place through the restaurant selector before saving. The selector can use nearby verified restaurants, unverified restaurants, nearby Google Places, or the explicit custom-place fallback.
- The Bite page warns users when the entered price looks suspiciously high.
- Uploaded Bite images are stored below `images/bites/{biteId}/{filename}`.
- `setBiteImagePathOnUpload` runs the image check on a matching finalized upload before it writes anything (issue [#2139]). A photo the check passes gets `imagePath` and `imageStatus = uploaded` - the only write that makes a Bite listable - so a `pending` Bite becomes listable with no client action once it lands. A refused photo is deleted from Storage, `imagePath` is removed, and the Bite gets `imageStatus = refused` and `imageRefusalCategory`; the Bite is kept, and its creator can choose a different photo. A check that cannot answer keeps the Bite `pending` and writes `imageCheckAttempts`, `imageCheckNextAt` and `imageCheckPath`, and `recheckPendingImages` checks the photo again over about 16 hours, applying its verdict the same way; after the last attempt it deletes the object and writes `imageStatus = failed`, which brings the creator's retry (issue [#2142]). While `imageCheckNextAt` is set the app reads the Bite as `pending` however old it is, not as an upload that stalled.
- A photo published before the image check existed is checked once by the `image-moderation-backfill` migration (issue [#2143]). A refused one is taken down as a refused upload is - the object deleted, `imagePath` removed, `imageStatus = refused` with the category - without touching `updatedAt`. See [UC - Run Operational Migrations](../use-cases/uc-run-operational-migrations.md).
- The trigger is the only writer of `imagePath`, `imageRefusalCategory`, and the `uploaded` and `refused` statuses, with the recheck that applies the same verdicts, and the two alone write the three `imageCheck*` fields. The Firestore rules refuse a client create or update that sets or changes any of them, or that writes a base64 `image`; the client writes only `pending` and `failed`. The admin app's operator writes are exempt.
- Bites written before the upload states of issue [#1168] have no `imageStatus`. The admin `bite-image-status` collection migration gives each one `uploaded` where Storage holds an object under `images/bites/{biteId}/` or at the path `imagePath` names, and `failed` otherwise. It has to run before the listing rule is deployed, or every such Bite disappears for everybody but its poster. See [UC - Run Operational Migrations](../use-cases/uc-run-operational-migrations.md).
- A photo upload that fails is offered back to the poster as a retry, but only when the device reports a connection. Offline the failed tile says so instead, because a retry started with no network cannot upload and only earns the poster another thirty-second stall before the same failure. `BiteImageStatusComponent` owns that rule for every surface that shows a Bite photo. See [issue-1390](../history/records/issue-1390.md).
- The current delete flow removes the Bite document and attempts to remove the image file.
- The operator delete removes children and references first and the Bite document **last**. Every read path resolves through the document, so while it exists the Bite is still findable and a failed run is a retry; the other way round, a failure halfway would leave an image, a set of likes and a pile of reviews with no document left to reach them from. `deleteOwnAccount` orders its cascade the same way and for the same reason.
- The operator delete unions two sources for the image: everything under `images/bites/{biteId}/` — which catches the object an edited Bite replaced, since each upload is a fresh UUID under one prefix — and the object `imagePath` names, added unconditionally so the one image whose survival would be visible does not depend on the listing succeeding.

## Permissions

Current product expectation:

- Guest
  - Public read behavior is not the main authenticated app flow today.
- Registered user
  - Create Bite.
  - Edit own Bite.
  - Delete own Bite.
  - Like Bite.
  - Review Bite.
  - Save a listable Bite to a bucket list. A Bite whose photo has not arrived is refused, with the reason.
  - Discover Bites through feed, map, search, restaurant, profile, bucket list, and BiteTrail flows.
  - Read and write the photo position kept for its own Bite at `/bites/{biteId}/authorPrivate/{uid}` ([#1290]). It is the one document under a Bite no other member can read, because it holds the position the author may have chosen not to publish; it is deleted with the Bite and with the account.
  - Report somebody else's Bite to the operators, once per Bite, through `reportBite` ([#1608]). The report is a `/biteReports/{biteId}_{reporterUid}` document only an operator can read; it changes nothing on the Bite, and it is deleted with the Bite.
- Admin
  - Delete any Bite, through `deleteBiteAsOperator` with a reason. This is the one modeled operator capability over a Bite.
  - Editing somebody else's Bite is deliberately not one: an operator can remove a Bite or leave it, and nothing in between.
  - Hiding, tombstoning and notifying the author are out of scope by decision, not by omission. See [epic-1471](../history/records/epic-1471.md).
  - The report queue surfaces the reported Bites, through `listBiteReports`, and closes a report on a Bite that stays through `dismissBiteReports` ([#1608]). The reported reviews and replies have their own queue, through `listReviewReports` and `dismissReviewReports` ([#2117]), and an operator hides one from its thread through `hideReviewAsOperator` ([#2118]).

## Use Cases

Supported today:

- Create Bite.
- Edit Bite.
- Delete Bite.
- Discover nearby Bites.
- View Bite details.
- Search for Bites.
- Search for Bites by city.
- Like Bite.
- Review Bite.
- Add Bite to bucket list.
- Show Bites by restaurant.
- Create a Bite from a menu item, from the consumer menu or from a table order; the Bite records `menuItemId` (and `variantId` from an order).
- Show Bites by user.
- Show Bites in BiteTrail and marketplace-related journeys.

Related future or expanding use cases:

- Improve Bite quality checks.
- Detect duplicate Bites.
- Match Bites to restaurants or menu items more reliably.
- Use Bite quality in search, feed, map, and BiteTrail ranking.

## Related Epics

- Search
- Discovery feed
- Restaurant menu
- Menu items linked to Bites — shipped in [#1113]
- Marketplace
- BiteTrail gamification
- Onboarding assistant
- Localization and data quality

## Technical Implementation

Firestore:

```text
/bites/{biteId}
/bites/{biteId}/likes/{userId}
/bites/{biteId}/authorPrivate/{userId}
/reviews/{reviewId}
/bucketlists/{bucketlistId}
```

Frontend and shared model:

```text
libs/bite-tribe-common/model/src/lib/bite.ts
libs/bite-tribe/api/src/lib/bite-api/bite-api.service.ts
libs/bite-tribe/api/src/lib/bite-api/utils/create-bite.ts
libs/bite-tribe/api/src/lib/bite-api/utils/save-edited-bite.ts
libs/bite-tribe/api/src/lib/bite-api/utils/load-bite-by-id.ts
libs/bite-tribe/api/src/lib/bite-api/utils/load-bites-by-location.ts
libs/bite-tribe/store/src/lib/bites
libs/bite-tribe/bite/page
libs/bite-tribe/details/page
```

Cloud Functions:

```text
loadBitesByLocation
searchBites
searchBitesByCity
searchNearbyPlaces
getCurrencyByPosition
setBiteImagePathOnUpload
enrichBiteAddressOnWrite
backfillBiteAddress
notifyFollowersOnNewBite
notifyOnNewCountryBadge
notifyBiteCreatorOnLike
incrementBiteLikeCountOnLikeCreate
decrementBiteLikeCountOnLikeDelete
updateBiteLikeCountOnLikeUpdate
notifyBiteCreatorOnReview
incrementBiteCountOnBiteCreate
decrementBiteCountOnBiteDelete
deleteBiteAsOperator
handleSharedLinkToBite
sendWeeklyBiteNotification
updateYearRecap
openYearRecap
sendYearRecapNotification
```

Storage:

```text
images/bites/{biteId}/{filename}
```

## Current Limitations

- Restaurant matching can be fuzzy or implicit because a Bite may only have `place` without `restaurantId`.
- Currency conversion is represented as derived presentation data, not as the canonical price.
- Image upload and image path synchronization are separate steps.
- Image upload can fail or become fragile when the app is backgrounded.
- City and country are enriched asynchronously and may be missing on older or failed-enrichment Bite documents.
- A Bite points at a menu item only when its author chose the dish, when candidate verification built the item from it, or when the restaurant's owner linked it on Guest Bites ([#2216]). The owner's suggestion matches dish names exactly after normalising case, accents and punctuation, so "Carbonara" and "Spaghetti alla carbonara" are not matched to each other; the owner picks the dish by hand. A Bite at a place with no restaurant is never linked.
- Historical behavior for deleted Bites needs a clearer product rule.
- Counter aggregates must stay symmetric across create/delete lifecycles. If a future aggregate increments when a Bite, like, review, or related counted document is created, add the matching decrement behavior when that counted document can be deleted.
- Older Bite documents may not have like aggregate fields. Like-count triggers migrate missing `thumbup`, `drooling`, and `mindblown` fields by recomputing counts from the Bite's `likes` subcollection before applying ongoing delta maintenance.
- The like aggregates are eventually consistent, so the client cannot treat them as the only source for the displayed reaction counter. A reaction the client already knows about - an own reaction written optimistically, or an old Bite whose aggregates were never migrated - is not yet reflected in `thumbup`, `drooling`, or `mindblown`, and issue [#1165] showed the counter dropping to the empty chip on the Bite details and restaurant pages while the reaction chip was already rendered as liked. `getLikeCount` in `libs/bite-tribe-common/bite/src/lib/utils/like-counts.ts` therefore takes the higher of the aggregate and the loaded `likes` per like type. Reading only the aggregate field is a regression.
- Reviews and their replies share the `/reviews` collection. A reply carries
  `parentReviewId` and `threadId`, so `loadReviewsByBiteId` stays one equality
  query per Bite and the grouping into threads happens on the client, in
  `toReviewThreads`. The read still has no `orderBy`; ordering is applied to the
  loaded set instead, which keeps the query unindexed and puts the rule in one
  tested place. See [issue-1283](../history/records/issue-1283.md).
- Reviews written before `authorId` was declared on the `Review` interface —
  `saveNewReview` has always written it — cannot be attributed to a user.
  Notification fan-out skips them rather than failing, and the gap self-heals as
  new reviews are written.
- `createdAtTimestamp` was added to reviews after they shipped, so older
  documents carried only the ISO `createdAt`. `backfillReviewTimestamps` derives
  the numeric value from that string, which is the same instant in another
  shape, rather than inventing one — a backfilled review keeps its real place in
  its thread. The migration is idempotent and counts what it cannot resolve
  instead of guessing, and `toReviewThreads` keeps its own ISO fallback for
  those.
- A review's `biteId` is a path-shaped string, `/bites/{biteId}`, not a
  Firestore reference. The write in the `saveReview` callable and the `where`
  value in `loadReviewsByBiteId` build it the same way, so it is self-consistent; only
  the two notification triggers unpick it, with `split('/').pop()`. Not a
  legacy shape — it is what every review write produces today.
- Guest permissions and admin moderation are not clearly expressed as current Bite-domain capabilities. [epic-1284](../history/records/epic-1284.md) owns closing that gap for review threads.

## Future Ideas

- AI-generated dish description.
- Automatic menu matching.
- Duplicate Bite detection.
- Food recognition.
- Stronger restaurant/place matching.
- More evidence around whether location/currency mismatch warnings are needed beyond prefill, fallback, and manual override.
- Bite completeness score.
- Bite quality signals for ranking in feed, map, search, and BiteTrails.
- Menu-item-to-Bite creation flow.

## Sources Used

- [Mission](../product/mission.md)
- [Principles](../product/principles.md)
- [Glossary](../product/glossary.md)
- Use Cases section in [SSOT](../README.md)
- [Personas](../product/personas.md)

[#1165]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1165
[#1391]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1391
[#1168]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1168
[#1475]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1475
[#1717]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1717
[#1112]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1112
[#1113]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1113
[#1114]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1114
[#1608]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1608
[#1915]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1915
[#1916]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1916
[#1920]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1920
[#1290]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1290
[#2026]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2026
[#721]: https://github.com/muhammedgaygisiz/travellers-apps/issues/721
[#2116]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2116
[#2117]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2117
[#2118]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2118
[#2139]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2139
[#2142]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2142
[#2143]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2143
[#2195]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2195
[#2216]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2216
