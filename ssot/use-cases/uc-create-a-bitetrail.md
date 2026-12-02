# UC - Create A BiteTrail

## Status

**Level:** L1

Built in the Bite Creator app, `bite-tribe-creator`, a web-only app of its own (issue [#2130],
`RD-UR-11`). An account holding the `creator` role may sign in there and create a BiteTrail
from its own Bites (`RD-UR-12`, issue [#2328]); no other account may. The business app no longer creates BiteTrails. A trail is
live from the moment it is created: there is no publish step, no draft and no published flag,
and none is planned. The creator can edit every field of a trail it owns, its photo included,
and the edit goes live as it is saved (issue [#2372]); it can delete one (issue [#2373]).

## Goal

A signed-in account packages its own Bites into a BiteTrail, without being registered as a
restaurant.

This page owns making a BiteTrail exist, changing it and ending it: the account's list of its
own trails, the create form and everything that form writes, price and currency included,
editing a published trail on the same form, and deleting a trail with everything that hangs
off it. What has to be true for a
priced trail to sell is [UC - Price A BiteTrail For Sale](uc-price-a-bitetrail-for-sale.md);
finding it is [UC - Discover BiteTrails In The Marketplace](uc-discover-bitetrails-in-the-marketplace.md);
taking a free one as a Bucket List is
[UC - Save And Rate BiteTrails Through Bucket Lists](uc-save-and-rate-bitetrails-through-bucket-lists.md).

## Actors

- **BiteTrail Creator** - acts: an account holding `creator` (`RD-UR-12`), granted by an
  Operator. It signs in to the creator app, creates a BiteTrail from its own Bites, sets its
  price and currency, and edits and deletes its own trails.
- **Operator** - grants and revokes `creator` in the Admin App, and may delete any trail.
- **Restaurant Owner** - acts only when it also holds `creator`: holding `business` grants
  nothing here.

## Guarantees

Once a BiteTrail has been created:

| #   | Guarantee                                                                                                                                                                                                                           |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1  | A `/biteTrails/{biteTrailId}` document exists, owned by the signed-in account through `ownerId`, naming at least one of that account's Bites in `biteIds`                                                                           |
| G2  | It carries a price of `0` or more and a currency, which is what [UC - Price A BiteTrail For Sale](uc-price-a-bitetrail-for-sale.md) reads                                                                                           |
| G3  | Its document shape is the one the business app wrote, so a trail created there before issue [#2130] reads, lists and is acquired the same way as one created here                                                                   |
| G4  | Once it is deleted, nothing of it is left: no `sells` or `ratings` document, no object under `images/biteTrails/{biteTrailId}/`, and no bucket list naming it in `biteTrailId`. A bucket list saved from it keeps its own `biteIds` |

## Flow

- A signed-out visitor opens the creator app and lands on its start page, which offers Log In
  only: the account is made in the BiteTribe app (`RD-UR-13`). Signing in lands on the
  account's BiteTrails.
- The account sees the BiteTrails it owns, each with where its photo stands, and opens Create
  BiteTrail.
- On a new trail it may **start from a trip** (issue [#2396]): picking one of its trips that
  has Bites chooses the trip's Bites in the order the trip went, oldest first, and names the
  trail after the trip unless a name is already typed. Everything stays editable, and the trail
  is created like any other. A trail does not store the trip it was started from.
- It names the trail, optionally adds a description, a location and a photo, picks from its
  own Bites, and publishes the trail. A trail with no Bite cannot be published. The Bites are
  chosen the way a city landing page's are in the admin app, through the shared `bite-sequence`
  list (issue [#2330]): the chosen Bites in order, numbered, each moved with up and down and
  removed on its row, and below them the account's own Bites, searched by name or place as it is
  typed and added one at a time. None is listed before a term is typed, and at most the first 20
  matches are, with a note asking for a narrower term when more match, so an account with
  hundreds of Bites does not open the form on a list hundreds of rows long. Each Bite shows its photo and its place, so two Bites of one
  dish can be told apart. An account with no Bites is told that a BiteTrail is made of its own Bites, and
  offered a link to the BiteTribe app to post some.
- The trail is owned by the signed-in account. The card's name and photo come from the
  account's `/users` document, or from the sign-in when it has none, so a missing document no
  longer leaves the trail without an owner.
- The same form sets the trail's price and currency, defaulted to `0` and `EUR`. Any
  non-negative amount in any offered currency is accepted; there are no price bands, and `0`
  means free.
- A photo chosen for the trail is published only once the image check passed it (issue
  [#2141]). The page saves under a modal, writes the trail `pending`, uploads the photo and
  waits for the verdict; it then says the trail was created, that its photo is still being
  checked, or that the photo was refused and why. A refused photo is deleted and the trail
  stays without it. A photo whose check could not run stays being checked while the backend
  checks it again over about sixteen hours, and ends published, refused, or failed (issue
  [#2142]).
- Back on the list, the new trail is there. Creation is what makes it visible in the Market
  Place.
- Each trail on the list offers View in BiteTribe, which opens its page in the consumer app
  (on QA, the QA site), and Edit and Delete, as trips and bucket lists do in the consumer
  app. The pages are baselined at phone width as well as laptop width, because a creator may
  open the app on a phone.
- Edit opens the create form for that trail, filled from it (issue [#2372]). Every field can
  change: name, description, location, the Bites, price and currency, and the photo. The chosen
  Bites are listed in the order the trail follows and reordered with up and down, here as on
  creation. Saving goes live at once and sets `updatedAt`; a trail with no Bite
  cannot be saved. A replacement photo is checked like a first one, and the trail keeps its
  current photo while the new one is checked and when it is refused. Bucket lists already saved
  from the trail keep the Bites they were saved with. A trail that is not the account's own, or
  no longer exists, opens no form.
- Delete asks first and is final: confirmed, the trail is gone from the list and the Market
  Place. `deleteBiteTrailRemainsOnBiteTrailDelete` then removes what the app cannot reach
  (issue [#2373]): the trail's sells and ratings, its photo and every earlier upload, and the
  `biteTrailId` of each bucket list saved from it. Clearing that link takes the consumer app's
  Rate button away from such a bucket list, by data rather than by any consumer-app change.

## Authorization

**Enforced.** The creator app binds `REQUIRED_ROLES` to `creator`, so sign-in refuses an
account without it with the generic sign-in failure, and leaves no session. Every route but
its start and auth pages carries `authGuard` and `roleGuard('creator')`, which also refuses a
session whose role was revoked since. `firestore.rules` gates `/biteTrails/{biteTrailId}`
create on `isCreator()` and `owns(request.resource.data, 'ownerId')`. The app and the rules
therefore admit the same accounts (issue [#2328]). Update is gated on
the same ownership plus `keepsPublishedFolderPhoto()`, so an edit may mark the photo `pending`
but never write `imagePath`. Delete is gated on
`isOperator() || owns(resource.data, 'ownerId')`: the owner and an Operator, nobody else.

**Deliberately not gated.** Edit and delete stay with the owner whatever it holds: an
account whose `creator` was revoked keeps its trails, cannot reach them in the creator app, and
could still change them through the API. There is no registration in the creator app: an
Operator grants the role to an account made in the BiteTribe app (`RD-UR-13`, [#2330]).

## MVP Classification

**[Secondary]** - best guess. Launch content is seeded by BiteTribe-held accounts
(`RD-UR-5`), and paid BiteTrails, which give creation its business case, are epic [#1125].

## App Store Review Area

Not relevant, because the creator app is web-only: only `apps/bite-tribe-ios` and
`apps/bite-tribe-android` carry a native project, and neither creates a BiteTrail. A trail
created here is still user-generated content shown in the store-distributed consumer app's
Market Place, which is why the user-generated-content safeguards of `RD-UR-7` apply to what
it displays.

## Supported Evidence

- `libs/bite-tribe-creator/shell`, `routes.ts` - `bite-trails` and `create-bite-trail` behind
  `authGuard` only, and a route spec that fails when a second guard appears on either
- `libs/bite-tribe-creator/bite-trails` - the account's own trails, read by `ownerId`, with
  each photo's state, and Delete behind a confirmation, whose specs assert a cancelled
  confirmation deletes nothing
- `apps/bite-tribe-firebase/functions/src/functions/bite-trails/delete-bite-trail-remains-on-bite-trail-delete.ts`
  and its emulator spec - `G4`, including that every other trail, its photo and its bucket
  lists are left alone
- `firestore-rules.emulator-spec.ts`, `deleting a trail (issue #2373)` - the owner and an
  Operator may delete a trail, a stranger may not, and the owner may not delete a sale
- `libs/bite-tribe-creator/create-bite-trail` - the form, whose group carries `name`, `price`
  and `currency` with `price` defaulted to `0` and validated as a required non-negative
  number, and whose data access writes through `BiteTribeApiService.createBiteTrail`; in edit
  mode, `EditBiteTrailContainer` on `edit-bite-trail/:biteTrailId`, a loader that reads only
  the account's own trail, and `updateBiteTrail`, which marks the trail `pending`, listens and
  only then uploads a replacement photo
- `apps/bite-tribe-creator-e2e`, `edit-bite-trail.spec.ts` - a rename, a dropped Bite and a
  new price reach the stored trail, and another account's trail opens no form
- `libs/bite-tribe-creator/shell`, `routes.spec.ts` - every gated route admits `creator` and
  refuses an account holding none, `business`, `admin` or `staff`
- `firestore-rules.emulator-spec.ts`, `the creator role (issue #2328)` - a create is refused to
  an account without `creator`, to an owner and to an operator, and to a creator naming
  another owner; an older trail stays its owner's
- `apps/bite-tribe-creator-e2e`, `role-gate.spec.ts` - an account holding no role and a
  `business` account are refused at sign-in and left no session
- `apps/bite-tribe-creator-e2e`, `create-bite-trail.spec.ts` - a `creator` account creates a
  trail from its own Bite, and the stored document is owned by that account
- `libs/bite-tribe-business/shell`, `routes.spec.ts` - the business app routes neither
  `bite-trails` nor `create-bite-trail`

## Related GitHub Scope

- Issue [#2130] builds the creator app, moves creation into it and removes it from the
  business app. Part of epic [#2123].
- Issue [#2328] gates the creator app and BiteTrail creation on the `creator` role. Part of
  epic [#2331].
- Issue [#2330] rounds the app off for the soft launch: creator copy, Bite photos and
  places, the no-Bites hint, the owner taken from the sign-in, links into the consumer app, and
  phone layout. Part of epic [#2331].
- Issue [#2372] lets the creator edit a published trail. Part of epic [#2331].
- Issue [#2373] lets the creator delete a trail, with everything that hangs off it. Part of
  epic [#2331].
- Issue [#1519] placed creation in the consumer app; `RD-UR-11` moves it to the creator app
  instead.
- Issue [#1615] asks whether a BiteTrail creator is a role or a persona; issue [#2328]
  answers it with a role.
- Epic [#266], the packaging epic, covered BiteTrail creation from selected Bites, free
  BiteTrail access and marketplace listing.
- Issue [#2141] publishes a trail's photo only once the image check passed it. Part of epic
  [#2137].
- Issue [#2142] checks again a trail's photo whose check could not run. Part of epic [#2137].

## Related Domains

- [Bite Trail](../domain/bite-trail.md)
- [Market Place](../domain/market-place.md)
- [Bite](../domain/bite.md)

## Related Pages

- [User Roles](../product/user-roles.md) - who may create a BiteTrail
- [Recorded Decisions](../decisions/recorded-decisions.md) - `RD-UR-4`, `RD-UR-5` and `RD-UR-11`
- [Architecture - Deployment](../architecture/deployment.md) - where the creator app is
  deployed

[#266]: https://github.com/muhammedgaygisiz/travellers-apps/issues/266
[#1125]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1125
[#1519]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1519
[#1615]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1615
[#2123]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2123
[#2130]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2130
[#2137]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2137
[#2141]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2141
[#2142]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2142
[#2328]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2328
[#2331]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2331
[#2373]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2373
[#2372]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2372
[#2330]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2330
[#2396]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2396
