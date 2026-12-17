# Implementation - Code Map

## Purpose

The code map helps contributors find the right implementation surface quickly.

## Apps

| Path                                 | Purpose                                                                   |
| ------------------------------------ | ------------------------------------------------------------------------- |
| `apps/bite-tribe`                    | Consumer BiteTribe app shell, assets, app configuration, and locale files |
| `apps/bite-tribe-business`           | Business-facing app shell and assets                                      |
| `apps/bite-tribe-admin`              | Internal operations app shell and assets                                  |
| `apps/bite-tribe-creator`            | Bite Creator web app shell and assets, where BiteTrails are made          |
| `apps/bite-tribe-firebase/functions` | Firebase backend functions, callable APIs, triggers, and scheduled jobs   |
| `apps/bite-tribe-ios`                | Capacitor iOS wrapper                                                     |
| `apps/bite-tribe-android`            | Capacitor Android wrapper                                                 |
| `apps/storybook-host`                | Storybook host for shared and feature UI states                           |
| `apps/bite-tribe-e2e`                | Consumer app Playwright end-to-end tests                                  |
| `apps/bite-tribe-business-e2e`       | Business app Playwright end-to-end tests                                  |
| `apps/bite-tribe-admin-e2e`          | Admin app Playwright end-to-end tests                                     |
| `apps/bite-tribe-creator-e2e`        | Bite Creator app Playwright end-to-end tests                              |

## Consumer Feature Libraries

```text
libs/bite-tribe/<feature>/page
libs/bite-tribe/<feature>/data-access
```

Examples:

- `libs/bite-tribe/bite/page`
- `libs/bite-tribe/bite/data-access`
- `libs/bite-tribe/search/page`
- `libs/bite-tribe/search/data-access`
- `libs/bite-tribe/profile/page`
- `libs/bite-tribe/profile/data-access`
- `libs/bite-tribe/year-recap/page`
- `libs/bite-tribe/year-recap/ui`
- `libs/bite-tribe/year-recap/data-access`

A screen that another feature opens, rather than a route of its own, is a `ui` library: the share
image composer, `libs/bite-tribe/share-image/ui`, is presented as a modal by the Bite details
page, and a feature library may not import another feature library (see
[Implementation - Libraries](libraries.md)). It also draws the images of the year-end recap.
Handing a finished image to an app, the share sheet or the photos is
`libs/bite-tribe/share-image/data-access`, for both.

## Business Feature Libraries

```text
libs/bite-tribe-business/<feature>/page
libs/bite-tribe-business/<feature>/data-access
```

Examples:

- `libs/bite-tribe-business/restaurant/page`
- `libs/bite-tribe-business/restaurant/data-access`
- `libs/bite-tribe-business/dashboard/page`
- `libs/bite-tribe-business/dashboard/data-access`
- `libs/bite-tribe-business/staff/page`
- `libs/bite-tribe-business/staff/data-access`
- `libs/bite-tribe-business/floor-plan/page`
- `libs/bite-tribe-business/floor-plan/data-access`
- `libs/bite-tribe-business/floor-plan/ui`
- `libs/bite-tribe-business/table-management/page`
- `libs/bite-tribe-business/table-management/data-access`

`floor-plan` is the one feature with a third library. It was also the one that
existed as half a pair for a while: issue [#1081] added the data-access half so
persistence, rules and conflict handling could be settled and tested before an
editor existed, and issue [#1082] added the `page` half with the editor.

The third library, `floor-plan/ui`, holds the canvas. It is a `type:ui` library
in the `scope:bite-tribe-business` scope - the shape `libs/bite-tribe/coach-mark`
already uses in the consumer scope - rather than another component inside the
page library, because `@nx/enforce-module-boundaries` forbids `type:ui` from
importing `type:data-access`. That makes the canvas structurally unable to read
or write a room: it takes a `Room` and the items standing in it, draws them, and
reports back the geometry a gesture produced. Issue [#1083] added the palette and
the edit geometry beside it - pure functions over millimetres for snapping,
clamping, resizing and rotation - while the layout being edited, its undo history
and every write stayed in `page`. See [Floor Plan](../domain/floor-plan.md).

Issue [#1087] put the printed QR code in the same library, for the same reason:
`table-qr-code.ts` turns a token into an SVG path and knows nothing about where
the token came from, and `TableQrCodeComponent` draws it. The sheet that decides
which tables to print, asks the backend for their tokens and carries the print
stylesheet is in `page`, and its route is
`restaurant/:restaurantId/floor-plan/qr-codes`.

`table-management` is the live room staff open during service (issue [#1093]).
It has no `ui` library of its own and deliberately reuses `floor-plan/ui`: the
plan an owner arranges and the plan a host reads are the same drawing, and they
are the same drawing because they are the same renderer. The canvas gained a
`readOnly` mode and a status mark per table for it; everything about _what_ a
table is doing - which room is open, how the states are listened to, how long a
table has held its status - is in `table-management`.

Its `data-access` half listens and calls one callable. Issue [#1092] made
`transitionTableState` the only writer of a table state and `firestore.rules`
refuses every client write to the collection, so there is no Firestore write
path here to add by accident. It also holds `TableTransitionQueueService`
(issue [#1096]), which is where a transition goes when there is no signal to send
it on: a durable queue in device storage, keyed per account, minting the
idempotency key and replaying in order when the connection returns. Sending,
persisting and classifying a failure are data-access work; _when_ to replay and
what to say about a refusal stay in the page's integration service. Its
route, `restaurant/:restaurantId/tables`, is also the one route in the business
app a **staff** account is meant to reach, so it carries
`restaurantAccessGuard` (owner or staff of that restaurant) rather than the
owner-only `ownedRestaurantGuard` every editing route carries.

The business app holds only what a restaurant does to its own data. Migrations,
restaurant-candidate verification, the unmatched Bite places and the
new-restaurant form they open left for the admin app with issue [#1473].

## Admin Feature Libraries

```text
libs/bite-tribe-admin/<feature>/page
libs/bite-tribe-admin/<feature>/data-access
```

A feature with a read surface uses the same `page` / `data-access` pair the
other two apps do. `shell`, `start` and `dashboard` stay flat because they have
no reads of their own; the pair is added per feature when one does, not
pre-emptively.

Examples:

- `libs/bite-tribe-admin/shell`
- `libs/bite-tribe-admin/start`
- `libs/bite-tribe-admin/dashboard`
- `libs/bite-tribe-admin/user-management/page`
- `libs/bite-tribe-admin/user-management/data-access`
- `libs/bite-tribe-admin/migrations/page`
- `libs/bite-tribe-admin/migrations/data-access`
- `libs/bite-tribe-admin/restaurants/page`
- `libs/bite-tribe-admin/restaurants/data-access`
- `libs/bite-tribe-admin/bites/page`
- `libs/bite-tribe-admin/bites/data-access`

`migrations/page` holds one page per migration rather than one page listing all
of them, because each is its own entry on the admin dashboard (issue [#1473]).

## Creator Feature Libraries

```text
libs/bite-tribe-creator/<feature>/page
libs/bite-tribe-creator/<feature>/data-access
```

The Bite Creator app (issue [#2130]) is where BiteTrails are made. Creation
moved here from the business app with that issue, so the business app holds
only what a restaurant does to its own data.

Examples:

- `libs/bite-tribe-creator/shell`
- `libs/bite-tribe-creator/start`
- `libs/bite-tribe-creator/bite-trails/page`
- `libs/bite-tribe-creator/bite-trails/data-access`
- `libs/bite-tribe-creator/create-bite-trail/page`
- `libs/bite-tribe-creator/create-bite-trail/data-access`

## Shared Libraries

| Path                                   | Purpose                                                                                                    |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `libs/bite-tribe/api`                  | Shared client-side Firebase, Firestore, Storage, and API helpers                                           |
| `libs/bite-tribe/restaurant`           | Restaurant **view** for the consumer app; editing is business-only                                         |
| `libs/bite-tribe/store`                | App-wide NgRx state, selectors, router state, and the effects every app runs                               |
| `libs/bite-tribe/consumer-store`       | The consumer app's own NgRx effects, registered only by the consumer shell                                 |
| `libs/bite-tribe-common/model`         | Shared domain model types used across multiple libraries                                                   |
| `libs/bite-tribe-common/bite`          | Shared Bite UI/domain support                                                                              |
| `libs/bite-tribe-common/bite-trail`    | Shared BiteTrail UI/domain support                                                                         |
| `libs/bite-tribe-common/map`           | Shared map functionality                                                                                   |
| `libs/bite-tribe-common/opening-hours` | Weekly opening-hours editor, shared by the business edit-restaurant page and the admin new-restaurant form |
| `libs/common/ui`                       | Shared reusable UI components                                                                              |
| `libs/common/utils`                    | Shared utilities, paths, icon registration, and helpers                                                    |
| `libs/common/toast`                    | `ToastService`, the only way either app raises a toast                                                     |
| `libs/common/ta-firestore`             | Firebase bootstrap and Firestore integration support                                                       |
| `libs/common/geolocation`              | Shared geolocation support                                                                                 |
| `libs/common/haptics`                  | `HapticsService`, the only way either app plays haptic feedback                                            |
| `libs/common/sounds`                   | `SoundsService`, the only way bite-tribe plays an interface sound                                          |
| `libs/common/push-notifications`       | Push notification support                                                                                  |

## Backend Functions

```text
apps/bite-tribe-firebase/functions/src/functions
apps/bite-tribe-firebase/functions/src/index.ts
```

Function files are named after the behavior they expose, such as `search-bites.ts`, `load-leaderboard.ts`, and `set-bite-image-path-on-upload.ts`.

## Related Pages

- [Implementation - Libraries](libraries.md)
- [Implementation - Feature Patterns](feature-patterns.md)
- [Implementation - Firebase Functions](firebase-functions.md)

[#1081]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1081
[#1082]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1082
[#1083]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1083
[#1087]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1087
[#1092]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1092
[#1093]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1093
[#1096]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1096
[#1473]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1473
[#2130]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2130
