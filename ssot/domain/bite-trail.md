# Bite Trail

## Purpose

A BiteTrail is a curated journey made from multiple Bites.

It packages local food knowledge into a discoverable experience that users can follow, save, rate, and eventually buy or claim through the marketplace.

## Why It Exists

The goal of a BiteTrail is to help a user answer:

> Which curated food journey should I follow?

BiteTrails turn isolated food discoveries into a guided sequence or collection with creator, location, and price context.

## Business Rules

- A BiteTrail has one owner.
- A BiteTrail contains many Bites.
- A BiteTrail has a name, description, location, price, currency, and image.
- A BiteTrail can be free when `price` is `0`.
- A BiteTrail can be saved as a Bucket List.
- A BiteTrail can have sell records.
- A BiteTrail can have user ratings.
- A BiteTrail should preserve the authenticity of its underlying Bites.
- A BiteTrail should be useful as a journey, not just a loose list.
- A paid BiteTrail is sold through store in-app purchase. Its Bites are readable only by the owner and by verified buyers, and a non-buyer sees a preview. See [Monetization](../product/monetization.md) and [epic-1125][#1125].
- A creator receives 80 percent and BiteTribe 20 percent of net proceeds, meaning the amount remaining after the store commission. Gross-based wording cannot be honoured and must never be used.
- A creator cannot publish a paid BiteTrail before identity verification, payout onboarding and creator terms are complete.
- Unpublishing a paid BiteTrail does not revoke access for existing buyers. A refund does.

## Required Data

Current model fields:

| Field        | Current name in code   | Description                                 |
| ------------ | ---------------------- | ------------------------------------------- |
| BiteTrail id | `id`                   | Unique BiteTrail identifier.                |
| Owner        | `ownerId`              | User or creator that owns the BiteTrail.    |
| Name         | `name`                 | User-visible BiteTrail title.               |
| Bites        | `biteIds`              | Bites included in the journey.              |
| Image        | `imagePath`            | Display image for the BiteTrail.            |
| Image status | `imageStatus`          | `pending`, `failed`, `uploaded`, `refused`. |
| Refusal      | `imageRefusalCategory` | Why the image check refused the photo.      |
| Image check  | `imageCheckNextAt`     | When an unanswered check runs again.        |
| Owner image  | `ownerImagePath`       | Display image for the owner.                |
| Owner name   | `ownerName`            | Owner's display name, kept current.         |
| Location     | `location`             | Human-readable location context.            |
| Description  | `description`          | Explanation of the journey.                 |
| Price        | `price`                | Price of the BiteTrail.                     |
| Currency     | `currency`             | Currency of the price.                      |

## Optional Data

- `soldCount`
- `image`
- `createdAt`
- `createdAtTimestamp`
- `updatedAt`
- `updatedAtTimestamp`

Related subcollection data:

- `sells`
- `ratings`

## Relationships

```text
BiteTrail
|-- User (owner)
|-- Bites
|-- Bucket Lists (saved user copies)
|-- Market Place
|-- Sells
|-- Ratings
```

## Lifecycle

```text
Curated by owner
|
Bites selected
|
Metadata and image added
|
Published to biteTrails
|
Visible in Market Place
|
Opened as detail and map
|
Saved as Bucket List
|
Rated or counted as sold
|
Edited by its owner, live as saved
|
Deleted by its owner or an Operator
```

Current implementation notes:

- BiteTrails are stored in `/biteTrails/{biteTrailId}`.
- Creating a BiteTrail with a photo writes it `pending` and uploads the photo into `images/biteTrails/{biteTrailId}/`. `setBiteTrailImagePathOnUpload` alone writes `imagePath`, once the image check passed the photo; a refused photo is deleted and the trail gets `imageStatus: refused` with `imageRefusalCategory` (issue [#2141]). A photo the check could not judge stays `pending`, with `imageCheckAttempts`, `imageCheckNextAt` and `imageCheckPath`, until `recheckPendingImages` publishes it, refuses it, or marks it `failed` after about 16 hours (issue [#2142]). A photo stored before the image check is checked once by the `image-moderation-backfill` migration, which takes a refused one down with its `imagePath` (issue [#2143]). `firestore.rules` refuses an owner's create or update that writes `imagePath`, `imageRefusalCategory`, `image`, the `imageCheck*` fields, or any `imageStatus` but `pending` and `failed`.
- The marketplace loads BiteTrails from the `biteTrails` collection.
- `soldCount` is derived by counting `/biteTrails/{biteTrailId}/sells`.
- Saving a BiteTrail as Bucket List writes a sell record.
- Ratings are stored under `/biteTrails/{biteTrailId}/ratings/{userId}`.
- A trail is live from creation; there is no draft or unpublished state. Its owner edits it in place: every field the create form sets, and a replacement photo, which the image check publishes while the current one stays (issue [#2372]). Bucket lists saved before an edit keep the `biteIds` they copied. Deleting one is final. The client deletes the document, and `deleteBiteTrailRemainsOnBiteTrailDelete` removes its `sells` and `ratings`, every object under `images/biteTrails/{biteTrailId}/`, and the `biteTrailId` of each bucket list saved from it, which keeps its own `biteIds` (issue [#2373]).

## Permissions

- Guest
  - Guest behavior is not the main authenticated app flow today.
- Registered user
  - View BiteTrails.
  - Open BiteTrail detail and map.
  - Save BiteTrail as Bucket List.
  - Rate a BiteTrail once.
  - Edit or delete a BiteTrail it owns, in the Bite Creator app.
- BiteTrail Creator (`creator`, `RD-UR-12`)
  - Create a BiteTrail from its own Bites, in the Bite Creator app (issue [#2328]).
- Admin
  - Delete any BiteTrail; the rules admit an Operator, and the same trigger cleans up after it.
  - Moderation and publishing control are otherwise future or operational capabilities, not clearly modeled today.

## Use Cases

Supported today:

- Create, edit and delete a BiteTrail in the Bite Creator app ([UC - Create A BiteTrail](../use-cases/uc-create-a-bitetrail.md)).
- View BiteTrails in Marketplace.
- Open BiteTrail detail.
- Open BiteTrail map.
- Save BiteTrail as Bucket List.
- Count sells.
- Rate BiteTrail.

Related future or expanding use cases:

- Select Bites from assigned users.
- Show free BiteTrail content.
- Monthly BiteTrail contest.
- Completion badge.
- Paid marketplace purchase flow.

## Related Epics

- BiteTrail packages
- Marketplace
- BiteTrail gamification
- [epic-1125][#1125] paid BiteTrails and creator revenue share

## Technical Implementation

Firestore:

```text
/biteTrails/{biteTrailId}
/biteTrails/{biteTrailId}/sells/{sellId}
/biteTrails/{biteTrailId}/ratings/{userId}
/bucketlists/{bucketlistId}
/bites/{biteId}
```

Frontend and shared model:

```text
libs/bite-tribe-common/model/src/lib/bite-trail.ts
libs/bite-tribe-common/model/src/lib/bite-trail-rating.ts
libs/bite-tribe/api/src/lib/bite-trail-api/bite-trail-api.service.ts
libs/bite-tribe/bite-trail/data-access
libs/bite-tribe/bite-trail/page
libs/bite-tribe-common/bite-trail
libs/bite-tribe-creator/bite-trails
libs/bite-tribe-creator/create-bite-trail
```

Cloud Functions:

```text
apps/bite-tribe-firebase/functions/src/functions/bite-trails/set-bite-trail-image-path-on-upload.ts
apps/bite-tribe-firebase/functions/src/functions/bite-trails/delete-bite-trail-remains-on-bite-trail-delete.ts
```

Storage:

```text
images/biteTrails/{biteTrailId}/{filename}
```

## Current Limitations

- BiteTrail ownership works through owner fields, and a trail is owned by the account that created it. Team or assigned-user workflows do not exist: creating a trail curates the creator's own Bites only.
- Paid purchase semantics are not complete; current sell records are lightweight.
- Completion progress and badges are not complete.
- Ranking, curation quality, and duplicate handling are not formalized.

## Future Ideas

- Paid BiteTrail purchase.
- Free BiteTrail claim flow.
- Creator BiteTrail dashboard.
- Assigned-user Bite selection.
- Completion badge.
- Monthly contest.
- Progress visualization.
- Curator analytics.

## Sources Used

- [Mission](../product/mission.md)
- [Principles](../product/principles.md)
- [Glossary](../product/glossary.md)
- Use Cases section in [SSOT](../README.md)
- [Personas](../product/personas.md)
- [Bite](bite.md)
- [Bucket List](bucket-list.md)

[#1125]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1125
[#2141]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2141
[#2142]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2142
[#2143]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2143
[#2328]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2328
[#2373]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2373
[#2372]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2372
