# UC - Discover Bites

## Status

**Level:** L1
Supported today. The feed, its map view, search and filter, and the location-bounded
loading with its timeouts and error separation all ship. The Pro widening of the radius is
specified but not built, [epic-1122][#1122]. Of [epic-2384][#2384], which shows the Bites
of the people a member follows, the `Your tribe` page and the tribe slot on home both
ship.

## Goal

Any account can discover real dishes nearby or in a broader feed before deciding what to
eat. This page owns the home feed, its map view, and the location-based loading behind
them, and the `Your tribe` page and the tribe slot above the feed of
[epic-2384][#2384].

## Actors

- **Bite Creator** — browses the feed and the map, searches and filters, and is the
  account whose position bounds what the feed loads.

## Flow

- User opens the home feed.
- User browses Bites.
- User can switch to map view.
- Map zoom controls and zoom gestures are available to every user regardless of subscription tier.
- Tapping a marker previews what it stands for without leaving the map, and both maps that open a marker do it the same way: the home map and the search map. A phone shows the preview in a drawer dragged up from the bottom; a screen 768px and wider shows it in a panel at the left of the map, with a close button. Tapping the map background closes it, and tapping the preview opens the Bite or result. The search preview is read-only: a Bite, City or Country result shows its Bite card, a Restaurant result its list row. Both maps render the shared `bt-map-selection`. See issues [#1789] and [#2078].
- User can filter or search within the feed.
- A member with a label among their dietary choices sees the feed and the home map filtered by them, and can switch the filter off or limit it to what restaurants declare from a chip above the feed and over the map ([#2200]). The rule of what fits is [UC - Find Dishes That Fit A Dietary Choice](uc-find-dishes-that-fit-a-dietary-choice.md)'s.
- The home map offers a "Food trucks" layer, off by default and remembered on the device, that adds mobile vendors at their current position; the feed's list never shows them ([#2343]). What the layer shows is [UC - Find And Run A Mobile Vendor](uc-find-and-run-a-mobile-vendor.md)'s.
- An empty feed and an empty search result are two different states and never share their copy. `No bites found. Be the first one.` invites a first Bite and is only correct when there is nothing to show; a search that excluded everything names the term instead and offers to clear it, because the Bites are still there and the next action is to change the search, not to create. See issue [#1331].
- On a desktop browser (1024px and wider), a search whose results are Bites (Bite, City or Country) shows them as the feed's cards in the same two- or three-column grid; phones, and User and Restaurant results, keep the list. See issue [#1791].
- Nearby Bites can be loaded through backend-assisted location loading.
- The feed, the three searches and the weekly page offer another user's Bite only once its photo is uploaded. A Bite whose photo is still pending or never arrived reaches its own poster and nobody else, so the feed never carries a card no viewer can judge; the poster keeps it, with the retry and a line saying nobody else can see it. The filter runs before any cap, so a page still fills with Bites the viewer can see. See issue [#1717] and [Bite](../domain/bite.md).
- `loadBitesByLocation` loads a fixed 15 km radius around the reported position. This radius is the free tier. Loading a position other than the current one, or a radius beyond 15 km, becomes a Pro capability through [epic-1122][#1122]. See [Monetization](../product/monetization.md).
- When live Bite updates add markers, the map should preserve the user's current pan and zoom after the initial marker fit.
- Every step of a feed load is bounded in time, and the loading state always resolves into either bites or a named failure. The position read gives up after fifteen seconds and the `loadBitesByLocation` call after twenty, because both sit in front of the Home skeleton: iOS hands the position request to CoreLocation without a timeout of its own, so a device that produced no fix — the state a phone can sit in right after regaining connectivity — kept the feed hidden until the app was force-quit, the case in GitHub issue [#1230].
- A position read that lands under the movement threshold ends the initial load itself, because it deliberately skips the refetch and no later event would clear the loading state.
- The skeleton stands in only for a feed that is not there yet. Once bites are on screen, a resynchronization reports itself through the header progress bar and leaves them readable and navigable.
- On the first home load of an account, the Bites arrive together with the year-end recap card and the tribe slot above them, so nothing moves under the member's finger ([#2545]). The skeleton stays until the card and the slot have their answer, at most two seconds after the feed is ready. What is not there by then stays away until the next visit to home or a pull to refresh (`HomeArrivalService`).
- A feed synchronization that fails or runs out of time raises its own error, separate from the location error, and offers a retry. The two are kept apart so a stalled feed is never reported as a location problem, and a location error never outlives the read that produced it.
- The Bites of the people a member follows reach them without changing the home feed ([epic-2384][#2384]). The home title, its Search, Bitemap and sort chips, and its feed of everyone stay as they are.
  - **Who counts.** Every account the member follows, and a private one only where its owner accepted the follow, minus every pair blocked in either direction: the rule the new-Bite push already applies, per [UC - Manage Profile And Social Graph](uc-manage-profile-and-social-graph.md). Only new, listable Bites count; likes, saves and ratings do not.
  - **Tribe slot.** Built ([#2388]); its rail rule is [#2470]'s. In the place of the follow suggestions card, a slot that is always present and changes density rather than appearing and disappearing with each post. It reads the member's timeline once per home load - opening the app, pulling the feed to refresh, or the member's following count changing after a follow or an unfollow - with the position the feed already holds; the slot never asks for location. While a timeline Bite was created less than 24 hours ago and its entry carries no `viewedAt`, the slot is a rail headed `N new from your tribe`, N counting every such Bite, of those Bites newest first, at most ten, wherever they were eaten. Each card shows the photo, the dish, the author and how long ago it was posted, and beneath them the distance when the Bite is within 10 km, otherwise its city, falling back to its country. A Bite under 2 hours old carries a `New` badge. A ring around the photo shows the time the Bite has left in the rail: full when posted, shrinking clockwise from the top left to nothing at 24 hours, recomputed every minute while home is shown and when the app returns to the foreground. Under three Bites the rail ends with a card that opens the follow suggestions beneath it. Opening a Bite's detail page, from the rail, the feed or anywhere else, sets `viewedAt` on the member's own timeline entry for it, and the Bite leaves the rail at once; nothing else marks it viewed, so a Bite that only scrolled past stays. Once no Bite qualifies - every one opened or older than 24 hours - the slot is one line, and the whole line opens the `Your tribe` page: with Bites within 10 km, `Your tribe has N Bites within 10 km` beside up to three of their authors' faces; with Bites only further away, or no position - location refused, or the web build before the feed read one - the most recent Bite's author, city and age, falling back to its country, then to no place, and to "someone from your tribe" for an author whose private profile the member cannot read. With no timeline Bite at all, or a timeline that could not be read, the follow suggestions card as before, close button and seven-day dismissal included. The rail has a `See all` that opens the `Your tribe` page, and each one-line state ends in a chevron. The 10 km radius is the follow suggestions' own.
  - **`Your tribe` page.** Built ([#2387]). A page of its own, reached from the side menu's `Your tribe` entry and from the slot's `See all`. It is titled `Your tribe` with the count of its Bites and a back button, and lists every visible Bite of the member's timeline with the home feed's sort chip, distance first, and a Bitemap chip whose map shows the page's Bites and no others. It has no filters. A Bite whose timeline entry outlives its listability, or whose author the member has just unfollowed, is left out at read time rather than waiting for the trigger that removes the entry, so an unfollow shows on the next visit; the page reads the timeline again on every visit. A member whose tribe has no Bites sees the follow suggestions, without the home card's close button, under a line inviting them to follow people, instead of an empty list. A read the rules refuse shows the feed's load error, never an empty tribe.
- Regaining connectivity while the app is in the foreground resynchronizes the feed once. Nothing else covers that transition: the app-state hooks only run on a background round trip, so a user who saved a Bite offline and switched the radio back on stayed on what the offline session had produced.

## MVP Classification

**[MVP]** — the home feed and its map view, search and filter, the distinct empty-feed and
empty-search states, nearby loading at the fixed 15 km radius, the bounded load with its
separated location and synchronization errors, and the resynchronization on regaining
connectivity. All of it ships today.

**[Secondary]** — loading a position other than the current one, and any radius beyond
15 km. Specified as a Pro capability under [epic-1122][#1122] and not built. See
[Monetization](../product/monetization.md).

**[Secondary]** — the `Your tribe` page and the tribe slot of [epic-2384][#2384], both of
which ship.

## App Store Review Area

Relevant. Nearby loading reads the device position, so the location permission and its
purpose string are exercised here, although the permission itself is requested during
onboarding rather than from this flow — see [UC - Guide New Users After Registration](uc-guide-new-users-after-registration.md).
**Precise Location** under App Functionality is already declared in
[Implementation - Store Declarations](../implementation/store-declarations.md). The tribe
slot and the `Your tribe` page of [epic-2384][#2384] use the position the feed already
reads and ask for no permission of their own.

## Supported Evidence

- `home`
- `home/map-view`
- `your-tribe`, `your-tribe/map-view`, `YourTribeService` in `bite-tribe/store`
- The tribe slot: `decideTribeSlot` in `model`, `TribeSlotService` in `bite-tribe/store`, `bt-tribe-slot` in `bite-tribe/tribe-slot-ui`, rendered by `HomeComponent` for `HomeContainer` alone
- `loadTimelineBites`
- `loadBitesByLocation`
- Bite API loading by location.
- Shared `bt-map` marker update behavior.

## Related GitHub Scope

- Part of [epic-1122][#1122], which specifies loading a position other than the current one and any radius beyond 15 km as a Pro capability. Not built.
- Issue [#1230] is the CoreLocation timeout defect the bounded position read (15s) and feed load (20s) now guard against.
- Issue [#1331] separated the empty-feed and empty-search-result copy.
- Issue [#1789] moved the home map's preview into a side panel on wide screens.
- Issue [#2078] gave the search map the home map's marker preview on every width.
- Issue [#1717] lists only Bites with an uploaded photo to anybody but their poster.
- Issue [#2022] draws the map dark in dark mode, from the same OpenStreetMap tiles so every restaurant, café and bar icon stays on it.
- Issue [#2200] filters the feed and the home map by the member's dietary choices. Part of epic [#2193].
- Issue [#2343] adds the "Food trucks" layer to the home map. Part of epic [#2340].
- Part of [epic-2384][#2384], which shows the Bites of the people a member follows without changing the home feed. Its story [#2385] keeps a timeline of those Bites per member, built in the backend, and [#2386] fills it once for follows made before it, from the admin app. Its story [#2387] is the `Your tribe` page and its side-menu entry, and [#2388] is the tribe slot on home. Both are built. [#2470] replaces the slot's rail rule: the tribe's Bites of the last 24 hours until they are opened, wherever they were eaten.

## Related Domains

- [Bite](../domain/bite.md)
- [User](../domain/user.md)
- [Restaurant](../domain/restaurant.md)

## Related Pages

- [Personas](../product/personas.md) — the audiences this feed serves: Food lover, Traveler, Bite creator
- [Monetization](../product/monetization.md)
- [epic-1122][#1122]
- [Implementation - Store Declarations](../implementation/store-declarations.md)
- [UC - Guide New Users After Registration](uc-guide-new-users-after-registration.md)
- [UC - Find And Run A Mobile Vendor](uc-find-and-run-a-mobile-vendor.md) — owns what the home map's "Food trucks" layer shows
- [UC - Manage Profile And Social Graph](uc-manage-profile-and-social-graph.md) — owns the follow relation and the follow suggestions the tribe slot reads

[#1122]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1122
[#1230]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1230
[#1331]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1331
[#1717]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1717
[#1789]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1789
[#1791]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1791
[#2078]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2078
[#2022]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2022
[#2200]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2200
[#2193]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2193
[#2340]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2340
[#2343]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2343
[#2384]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2384
[#2385]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2385
[#2386]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2386
[#2387]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2387
[#2388]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2388
[#2470]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2470
[#2545]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2545
