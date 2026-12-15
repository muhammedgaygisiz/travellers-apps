# UC - Plan A Trip And See Its Route

## Status

**Level:** L1

Built in the app: "My Trips" (issue [#2353]), the trip page (issue [#2354]) and its map
(issue [#2355]), covered end to end by issue [#2350]. Specified in the product interview of 2026-11-28 as epic [#2351].
A user creates a trip from the home menu, and the trip's page lists the Bites they created
in its date range and shows them on a map as a route.

## Goal

A traveller sees the Bites of one trip together: newest first as a list, and in date order
as a route on a map.

This page owns creating, editing and deleting a trip, and reading its Bites and its route.
What a trip is and which Bites belong to it are rules of the [Trip](../domain/trip.md)
domain. A vlog built on a trip and a BiteTrail packaged from one are later epics, [#2357]
and [#2358].

## Actors

- **Bite Creator** - acts: creates, edits and deletes their own trips, and reads them. No
  other role behaves differently here, and no one else can see a trip.

## Guarantees

Once a trip is saved:

| #   | Guarantee                                                                         |
| --- | --------------------------------------------------------------------------------- |
| G1  | The trip is readable and writable by its owner only.                              |
| G2  | Its page lists exactly the owner's Bites created in its range, newest first.      |
| G3  | Its map numbers those Bites in date order and joins them with one straight route. |
| G4  | Deleting it leaves every Bite in place.                                           |

## Flow

- User opens the home menu and picks "My Trips", next to "My Bucket Lists".
- The list shows the user's trips by start date, newest first, each with its date range, and
  "ongoing" on a trip that has started and not yet ended. With no trips, an empty state
  explains what a trip is and offers to create one.
- User creates a trip with a title, a start date and an optional end date. An empty title,
  or an end date before the start date, is refused with the reason.
- User opens a trip. Its page has two tabs ([#2501], epic [#2499]): Plan, the trip's plan,
  and Eaten, the Bites they created in the range, newest first, with their count on the tab
  and an empty state where there are none.
- Without a plan, the Plan tab offers "Create plan list", which creates a Bucket List named
  after the trip and links it, and "Use a Bucket List", a sheet of the user's own lists.
  A linked plan shows its name and how much of it was tried, and can be switched to
  another list or unlinked; unlinking keeps the list.
- Or the trip starts from a Bucket List ([#2506]): "Plan a trip" on the Bucket List page opens
  the trip form with the list's name as the title, and saving creates the trip with the list
  as its plan, in the same write, and opens it on its Plan tab. A list may plan several
  trips; the Bucket List page lists them, and tapping one opens it. Tried is read from all
  of the owner's Bites, so a later trip shows what an earlier one tried.
- On a linked plan, and on the Bucket List page, "Add spot" ([#2502]) opens the Create Bite
  restaurant search titled "Add spot", by the typed text only, without the device position.
  Known BiteTribe restaurants around the Google results show above them. The results show as
  a List or on a Map centred on them, with the device's dot only when it is in view; a pin
  shows the place and "Add as spot". A pick adds the spot and closes the search; the
  list places it by distance like any other open item. A typed name alone is not offered,
  and a place already on the list is not added twice, also when it was first picked from
  the other source: the same restaurant, or the same name within 50 m, is the same place.
- The Plan tab lists the plan's spots and Bites as one list ([#2503]): what is still to try
  first, nearest first when the position is known, then what was tried under "Tried". Spots
  and Bites are cards in the columns of the Bite feed ([#2506]): a spot card is the size of a
  Bite card, with the map's amber pin where the photo would be, the place, its address and
  its distance; a tried spot names the Bite that tried it. A saved Bite still to try wears
  a "Dish · Not tried yet" badge and a dashed blue outline, so it does not read as a Bite
  eaten on the trip. Every tried item carries the Bucket List's tick. The Bucket List page
  shows its spots the same way above its Bites.
- Tapping a spot that is one of BiteTribe's restaurants opens that restaurant's page, under
  the plan's list. Tapping a spot found on Google opens it as the place it most likely is
  ([#2506]): the page of a not-verified restaurant, with the spot's name, address, distance
  and position and the Bites recorded there. Either page then shows "On your plan · <list>",
  with the Bite that tried the spot once it is tried, and the spot's actions: "Create Bite
  here" opens Create Bite on the spot's place, "Navigate" opens the maps app at it (Apple or
  Google Maps on iOS, the chooser on Android, Google Maps on the web, at the Google place
  itself for a spot found on Google), and "Remove from plan" drops it, with an Undo. The
  restaurant page reached from anywhere else shows no plan actions. Back on the plan the
  Bites are read again, so a Bite just posted at the spot shows it tried.
- The trip's map shows one numbered marker per Bite with a position, from 1 for the oldest,
  and a straight line through them in date order. Bites without a position stay in the list
  only. Tapping a marker opens its Bite.
- Beside the route, the trip's map shows the plan's spots still to try as un-numbered pins
  of their own, with a legend telling stops and spots apart ([#2504]). A tried spot drops
  off. Tapping a pin shows the spot's card in the map's side panel, like a stop on the
  route, and tapping the card opens the spot's place page. The plan's saved Bites still to try show
  the same way as blue dish pins, "Dishes to try" in the legend; tapping one opens the Bite
  in the map's side panel, like a stop on the route ([#2506]). A Bucket List's map shows its spots to try
  the same way beside its Bites ([#2506]). A trip with spots to try offers the map even
  before it has a Bite, and the map then opens on the spots.
- User renames or re-dates the trip; its Bites follow the new range.
- User deletes the trip after confirming. Its Bites stay.

## Rules And Invariants

| ID      | Normative statement                                                                               |
| ------- | ------------------------------------------------------------------------------------------------- |
| **R-1** | A trip's Bites are computed from its range and never stored, per [Trip](../domain/trip.md).       |
| **R-2** | The list is ordered by start date, newest first; the trip's Bites by `createdAt`, newest first.   |
| **R-3** | The route is drawn in date order, oldest first, as straight lines. No road routing, no animation. |
| **R-4** | Opening another user's trip id shows a not-found state, never that trip.                          |
| **R-5** | A trip's plan is one of its owner's Bucket Lists; a link to a deleted list reads as no plan.      |

## Authorization

**Enforced.** The Firestore rules on `/trips/{tripId}` allow read, update and delete by the
owner only, operators included in the refusal, and create only with the caller as owner
(issue [#2352]). The Bites are read under the existing `/bites` rules, filtered to the owner.

**Not enforced.** Nothing in the rules stops the owner reading their own Bites outside a
trip's range; the range is a query, not a permission.

## MVP Classification

**[Secondary]** - the launched app works without trips. Epic [#2351] carries board priority
`P0` because it is the next feature selected for execution, not because launch depended on
it.

## App Store Review Area

Not relevant, because a trip is private to its owner, holds only a title and two dates, and
reads Bites the owner already created. The map shows positions those Bites already store and
asks for no location permission.

## Supported Evidence

- `my-trips`, `my-trips/:tripId` and `my-trips/:tripId/map-view` routes.
- `apps/bite-tribe-e2e/src/tests/trip-journey.spec.ts`, which walks the whole flow against
  the emulator: create, the trip's Bites and their order, the numbered route, a re-dated
  trip, delete, and another account's trip id reading as not found.
- `apps/bite-tribe-e2e/src/tests/trip-plan-journey.spec.ts` ([#2505]), the plan journey:
  a new plan list, a spot added by search (Google answered with a fixed place), Create Bite
  from the spot's place page, then the spot tried and the Bite under Eaten. Another account is
  refused relinking the trip's plan and adding spots to it.
- The `/trips` cases in the Firestore rules emulator spec.

## Related GitHub Scope

- Part of epic [#2351].
- Issue [#2352] - the trip model, rules and the query for its Bites.
- Issue [#2353] - "My Trips" in the home menu, with create, edit and delete.
- Issue [#2354] - the trip page and its Bites.
- Issue [#2355] - the trip map and its route.
- Issue [#2350] - the end-to-end test of the journey.
- Issue [#2356] - the photo's capture date, so a late-posted Bite still lands in its trip.
- Epic [#2499] - plan where to eat on a trip; issue [#2501] - the Plan and Eaten tabs;
  issue [#2502] - adding a spot by search, as a list or on a map; issue [#2503] - the plan
  list and the tried state; issue [#2504] - the open spots on the trip map;
  issue [#2505] - the plan journey end to end; issue [#2506] - planning a trip from a Bucket
  List.

## Related Domains

- [Trip](../domain/trip.md)
- [Bite](../domain/bite.md)
- [User](../domain/user.md)

## Related Pages

- [UC - Save And Rate BiteTrails Through Bucket Lists](uc-save-and-rate-bitetrails-through-bucket-lists.md), whose pages the trip pages follow.

[#2350]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2350
[#2351]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2351
[#2352]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2352
[#2353]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2353
[#2354]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2354
[#2355]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2355
[#2356]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2356
[#2357]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2357
[#2358]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2358
[#2499]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2499
[#2501]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2501
[#2502]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2502
[#2503]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2503
[#2504]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2504
[#2505]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2505
[#2506]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2506
