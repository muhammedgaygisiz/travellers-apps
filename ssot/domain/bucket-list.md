# Bucket List

## Purpose

A Bucket List represents a user's saved collection of Bites they want to remember, try, complete, or revisit.

It turns discovery into intent.

## Why It Exists

The goal of a Bucket List is to help a user answer:

> Which Bites do I want to keep for later, and which have I already tried?

Bucket Lists also bridge BiteTrails into a personal user journey.

## Business Rules

- A Bucket List belongs to one user.
- A Bucket List can contain many Bites.
- A Bite can appear in multiple Bucket Lists.
- A Bucket List can optionally originate from one BiteTrail.
- A Bucket List can track tried-out Bites.
- A tried-out Bite stays in the Bucket List. It is shown as done rather than removed, because the tried-out progress of the list depends on it.
- Removing a Bite from a Bucket List also removes its tried-out status for that Bucket List.
- Posting a Bite copied from a listed Bite marks the listed Bite as tried out in each of the user's Bucket Lists that holds it ([#2018]).
- Deleting a Bucket List deletes the list, not the Bites.
- Saving a BiteTrail as a Bucket List writes a sell record for that BiteTrail.
- **A Bucket List also holds spots** ([#2500], epic [#2499]): places to try where no Bite exists yet, such as a restaurant or food stand found in a video. A spot is the place only: Google `placeId`, name, address, position, and a `restaurantId` when the place is a known BiteTribe restaurant. It carries no dish, note or link. One list holds a place once, by `placeId`, and at most 300 spots.
- **A spot is tried once one of the owner's Bites was eaten there**, and is never ticked by hand. Tried is computed, never stored: `spotBites` in `utils` applies the rule a restaurant's Bites are found with, `matchRestaurantBites` over the Bites within 200 m of the spot, to the owner's Bites only. Another member's Bite at the place says nothing about the owner's plan.
- The tried-out progress counts spots like Bites: tried Bites plus tried spots, over Bites plus spots.
- **The plan list** ([#2503]): `PlanDataAccessService` in `bite-tribe/home-data-access` reads the list's Bites and the owner's own Bites (`bitesByUser`) beside the store's feeds, and `planItemsOf` builds one list: open items before tried ones, nearest first when the position is known. It reads them again each time the page is entered, so a Bite posted at a spot shows the spot tried on the way back. "Create Bite here" seeds the Create Bite draft with the spot's place, position and, for a known restaurant, its `restaurantId`.
- **Adding a spot** ([#2502]): "Add spot" on a trip's Plan tab or on the Bucket List page searches Google Places by the typed text only (`AddSpotDataAccessService` in `bite-tribe/home-data-access`). Known restaurants are read around the results, within 10 km, and a picked Google place is linked to the known restaurant named alike within 200 m (`knownRestaurantAt`). A known restaurant picked by name has no Google id, so its spot's `placeId` is `restaurant:<restaurantId>`.
- **Planning a trip from a list** ([#2506]): "Plan a trip" on the Bucket List page creates a Trip with the list as its plan (`bucketlistId`, set in the create itself) and opens it. The page lists the owner's Trips that plan from the list, read from My Trips; a list may plan several.
- Spots follow the list's visibility: any member can read a Bucket List, so any member can read its spots.
- Creating a Bucket List from a Bite writes the list and that Bite's membership as one document, so the pair either both exist or neither does. The user is told it worked, or told it failed, only once that write has settled — never on the prompt closing. A list is not created before its Bite is loaded, since an unloaded Bite would leave an empty list behind. This is the contract GitHub issue [#1231] restored, where a first list created from a Bite's empty add dialog reported success and persisted nothing.

## Required Data

Current model fields:

| Field          | Current name in code | Description                               |
| -------------- | -------------------- | ----------------------------------------- |
| Bucket List id | `id`                 | Unique bucket list identifier.            |
| Owner          | `userId`             | User who owns the list.                   |
| Name           | `name`               | User-visible list name.                   |
| Bites          | `biteIds`            | Ordered or stored collection of Bite ids. |

## Optional Data

- `triedOutBites`
- `biteTrailId`
- `spots`
- `createdAt`
- `createdAtTimestamp`
- `updatedAt`
- `updatedAtTimestamp`

## Relationships

```text
Bucket List
|-- User (owner)
|-- Bites
|-- BiteTrail (optional source)
|-- Tried-out Bite status
```

## Lifecycle

```text
Created manually or from BiteTrail
|
Bites added
|
Bites loaded and displayed
|
Bites marked tried or untried
|
List renamed, sorted, mapped, rated, or edited
|
Bites removed or list deleted
```

Current implementation notes:

- Bucket Lists are stored in `/bucketlists/{bucketlistId}`.
- `biteIds` stores the saved Bites.
- `triedOutBites` stores Bite completion with date and timestamp.
- A Bucket List created from a BiteTrail stores `biteTrailId`. When that trail is deleted, `deleteBiteTrailRemainsOnBiteTrailDelete` removes the field and leaves the list, its `biteIds` and its progress as they are; without the link the list no longer offers a rating. See GitHub issue [#2373].
- `My Bucket Lists` orders lists alphabetically by name and offers no sort choice. Lists are looked up by name rather than browsed chronologically, so the page carries a client-side name filter instead. See GitHub issue [#1329].
- Creating a Bucket List from a BiteTrail writes to `/biteTrails/{biteTrailId}/sells`.

## Permissions

- Guest
  - Guest behavior is not the main authenticated app flow today.
- Registered user
  - Create Bucket List.
  - Rename own Bucket List.
  - Delete own Bucket List.
  - Add Bite to Bucket List.
  - Remove Bite from Bucket List.
  - Mark Bite as tried or untried.
  - Save BiteTrail as Bucket List.
  - Rate BiteTrail from a related Bucket List flow.
- Admin
  - No specific Bucket List admin permissions are clearly modeled today.

## Use Cases

Supported today:

- Create Bucket List.
- Create Bucket List and save a Bite.
- Add Bite to Bucket List.
- Remove Bite from Bucket List.
- Rename Bucket List.
- Delete Bucket List.
- View Bucket List.
- View Bucket List on map.
- Mark Bites as tried out by swiping a Bite in the Bucket List detail view and confirming the revealed check; swiping an already tried-out Bite undoes it.
- Save BiteTrail as Bucket List.
- Rate BiteTrail.
- View tried-out progress per Bucket List (progress bar on the Bucket Lists page).

Related future or expanding use cases:

- Completion badges.
- Shared Bucket Lists.
- Better BiteTrail completion journey.

## Related Epics

- BiteTrail gamification
- Marketplace
- BiteTrail packages

## Technical Implementation

Firestore:

```text
/bucketlists/{bucketlistId}
/biteTrails/{biteTrailId}/sells/{sellId}
/biteTrails/{biteTrailId}/ratings/{userId}
```

Frontend and shared model:

```text
libs/bite-tribe-common/model/src/lib/bucketlist.ts
libs/bite-tribe/api/src/lib/bucketlist-api/bucketlist-api.service.ts
libs/bite-tribe/bucketlist/page
libs/bite-tribe/bucketlist/data-access
libs/bite-tribe/store/src/lib/bucketlists
```

Cloud Functions:

```text
No dedicated Bucket List Cloud Function is currently modeled.
```

## Current Limitations

- Bucket List sharing is not modeled.
- Ordering behavior is not formalized beyond stored `biteIds`.
- BiteTrail progress and completion rewards are still evolving.
- Sell records are written when saving BiteTrails, but broader purchase/payment semantics are not complete.

## Future Ideas

- Progress bar.
- Completion badge.
- Shareable Bucket Lists.
- Route planning.
- Smart recommendations based on saved Bites.
- Better BiteTrail completion and rating flow.

## Sources Used

- [Mission](../product/mission.md)
- [Principles](../product/principles.md)
- [Glossary](../product/glossary.md)
- Use Cases section in [SSOT](../README.md)
- [Personas](../product/personas.md)
- [Bite](bite.md)

[#1231]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1231
[#2499]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2499
[#2500]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2500
[#1329]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1329
[#2018]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2018
[#2373]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2373
[#2502]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2502
[#2503]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2503
[#2506]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2506
