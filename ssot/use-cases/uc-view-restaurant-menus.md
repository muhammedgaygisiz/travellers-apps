# UC - View Restaurant Menus

## Status

**Level:** L1

Supported today, and since issue [#370] by a reader with no BiteTribe account at all.
A restaurant that carries a menu resolves to this page, which renders the categories and
their priced dish rows and turns any item into a prefilled Bite. Its whole read is
accounted for: the contract below names the three states the page may be in and what each
one is allowed to claim, and `Reading A Menu Without An Account` names the four ways a
public read can be refused. Maintaining a menu is not done here -
[UC - Maintain Restaurants In The Business App](uc-maintain-restaurants-in-the-business-app.md) owns that, and since [#370]
that includes producing the code a restaurant prints.

## Goal

Users can inspect menu information connected to a Restaurant and its Bites.

This page owns what a menu shows to whoever is reading it - with an account or without
one - and how it answers a read that is slow, empty or unresolvable, including whether an
item the kitchen has taken off today reads as unavailable. Since issue [#370] that covers
the published menu a restaurant puts behind a printed code, which is a restaurant's menu
read by a stranger rather than anything to do with a table.

Editing a menu belongs to
[UC - Maintain Restaurants In The Business App](uc-maintain-restaurants-in-the-business-app.md), which also produces the code
the published address is printed on; the Bite the prefilled form goes on to create to
[UC - Create And Maintain Personal Bites](uc-create-and-maintain-personal-bites.md); and ordering from a menu at a table to
[UC - Order At The Table Through A QR Code](uc-order-at-the-table-through-a-qr-code.md), which reaches this page's public read
from its own scan and owns nothing about it.

## Actors

- **Bite Creator** - acts: opens a menu from a restaurant, reads its categories and prices,
  and creates a Bite from an item.
- **Restaurant Owner** - not an actor here, and named because it maintains the menu this page
  reads and prints the code that leads to it; see `Status`.
- The published address is also read by somebody with **no account at all**. That is not an
  actor either: [User Roles](../product/user-roles.md) lists the _unauthenticated visitor_ under _Not roles_, and a
  published menu is one of the open routes it names. What such a reader is shown, and what
  they are not, is `Reading A Menu Without An Account`.

## Flow

- User opens a restaurant menu from a Bite.
- A signed-in user also reaches a menu with no Bite in front of it, by scanning the code a
  restaurant printed. `restaurant/:restaurantId/menu` resolves that restaurant's menu and
  hands the navigation on to `restaurant/:restaurantId/menu/:menuId`, which is the address
  the page is keyed on; both carry the auth guard, so this is the app's own menu page with
  its chrome and its Bite button (issue [#370]). Every other way in still arrives through a
  Bite, which is why the older route carries a `:biteId` it does not read.
- A reader with no account gets the published page instead; see
  `Reading A Menu Without An Account`.
- User can create a Bite from a menu item, which opens the Bite form prefilled with that Restaurant and dish. The prefilled draft is scoped to that one creation session; see [UC - Create And Maintain Personal Bites](uc-create-and-maintain-personal-bites.md).
- A dish other people have written about carries one line under its name: how many Bites name it, and their average rating where any of them rated it (issue [#1113]). Tapping it opens those Bites in a sheet - photo, rating and comment, and nothing else: no author, no likes and nothing to tap through to, because somebody reading this is choosing between two pizzas and every affordance is a way out of that decision. A dish nobody has written about says nothing at all, and a dish whose Bites carry no rating prints the count alone (`RD-TS-52`). The aggregates arrive as one read for the whole menu, and a read that fails leaves the menu exactly as it was before this issue rather than failing to load.
- A dish or variant the restaurant has declared dietary labels for carries them under its description (issue [#2194]): each label it fits as served, high-risk ones (gluten-free, lactose-free, nut-free, halal, kosher) set apart from lifestyle ones, each label it can be made to fit as "Vegan on request", and above them the line "The restaurant says this is:", which matches a Bite's "The creator says this was:" (issue [#2414]). A value the vocabulary does not know is not shown. The same row renders on the published and the ordering menu. On the member's menu a label diners voted on takes a row of its own with how many of them agree and a bar of how they split, and a member taps the label to vote (issue [#2197]); the published and the ordering menu offer no vote. Issue [#2414] replaces the row and the bar with a dispute count inside each disputed label's chip, and lets a member tap a label, or the one `Disagree?` link per dish, to open a dispute sheet; it drops the confirmation. A label diners' disputes removed is struck through as removed after diner reports, on all three, and is never shown as a label (issue [#2198]). A member with a label among their dietary choices sees the member's menu filtered by them: the dishes that fit as served in their categories, and apart from them, under their own heading, those that can be made to fit; with no dish fitting as served the page says so. The published and the ordering menu are never filtered (issue [#2200]). The vocabulary, the votes and the rule that every label names its source are [UC - Find Dishes That Fit A Dietary Choice](uc-find-dishes-that-fit-a-dietary-choice.md)'s.
- A category with no dish in it is not shown to a reader, on the app's menu, the published page or the ordering screen (issue [#2280]): it is the owner's work in progress, and "No items in this category yet" told a guest only that the menu was unfinished. A category holding only extras is not shown either. The business editor still lists every category.
- An item the kitchen is not serving reads as unavailable. `MenuItem.isAvailable` is absent-means-available, read through `isMenuItemAvailable`, and written by the business menu editor and nowhere else ([UC - Maintain Restaurants In The Business App](uc-maintain-restaurants-in-the-business-app.md)). Since issue [#923] a dish carrying `false` renders dimmed, with its price struck through and a translated `Not available` beside it, and the button that would create a Bite from it is disabled. The backend reads the same flag, so [UC - Order At The Table Through A QR Code](uc-order-at-the-table-through-a-qr-code.md) refuses to order such a dish and its add-to-cart button is disabled here too. Nothing in production sets the flag yet, because the business app has not launched.

## Menu Page State Contract

Issue [#1382]
gave the menu page an answer for every way its read can end. Before it, the page
rendered its final layout immediately and filled in as data arrived, so a menu
that had not loaded yet was indistinguishable from a Restaurant that genuinely
has no menu.

- Exactly one of three things is true at any moment: the menu is shown, the menu
  is still being read, or the menu is reported as unresolvable. The empty state
  ("no items here yet") belongs to a menu that loaded and really has no items,
  and can no longer be reached while a read is in flight.
- A read still in flight is answered by skeletons that trace this page's own
  shape - the full-bleed header photo, the place name, and the categories with
  their dish rows, priced on the right - so what stands in for the page looks
  like the page rather than like some other one. A Restaurant with no photo
  renders no header element at all once the read has settled, rather than
  reserving space for an image with no source.
- A menu that cannot be resolved - the document does not exist, the read failed,
  or it never came back within eight seconds - is reported by a blocking alert
  that refuses backdrop dismissal and offers the way back next to the read
  again, the same answer [UC - Inspect Bite Details](uc-inspect-bite-details.md) gives a failed Bite read.
  The skeletons stay underneath it, so nothing behind the alert claims the
  Restaurant has no menu.
- The alert waits for the active language before it is written. It translates
  synchronously, so a failure reported on a cold start straight onto a menu
  route would otherwise put raw keys on screen - the defect issue [#1186] fixed
  elsewhere.
- The alert is taken down with the page that raised it. Ionic mounts overlays on
  the app root, and one left behind sits over whatever the user navigated back
  to with a backdrop that swallows every tap (issue [#1304]).
- The failure is recorded against the menu id it belongs to, so a failure
  carried over from a menu left behind never describes the menu now on screen.
- A route without a `menuId` is not a failure. Nothing has been asked for.

## Reading A Menu Without An Account

A restaurant publishes its menu at `m/:restaurantId` and prints that address on a code of
its own - a window sticker, a menu card, a table tent. Issue [#1102] built the page; issue
[#370] gave it a way in, and with it the independence that makes it a menu rather than a
table feature: the code is produced on the restaurant's own page, it names a restaurant
rather than a table, and a restaurant with no floor plan, no tables and no ordering can
publish one. What [UC - Order At The Table Through A QR Code](uc-order-at-the-table-through-a-qr-code.md) does is arrive here from a
scan of its own.

- **The menu is served by a callable, not by a read rule** (`RD-TS-7`). A page that renders
  a restaurant's name needs a document that also carries its owner, its claim status and its
  whole ordering configuration; `loadPublicMenu` assembles three fields instead. It takes a
  restaurant and not a token, because a restaurant that publishes a link may have no printed
  codes at all.
- **Four refusals, all about there being nothing to read**: the restaurant does not exist, the
  restaurant is not one whose menu may be published under its name, it names no menu, or the
  menu has no item in any category. None is about ordering, and the last is deliberately
  weaker than the scan's own: a menu whose every dish is marked off cannot be ordered from
  and is still worth reading.
- **Only a held restaurant may publish** (`RD-PM-5`). An unheld restaurant's menu is whatever
  was derived from other people's Bites, and putting that on a public page under the
  restaurant's name states prices nobody there ever confirmed. A restaurant whose assignment
  was revoked is refused for the same reason.
- **The published page renders less than the page next door.** No chrome, because the reader
  did not arrive from anywhere inside the app; and no button that turns a dish into a Bite,
  because it would open a sign-up for a product they came here to read a menu of. The
  renderer itself is the same one - two menu renderers is how two menus start disagreeing
  about what an unavailable dish looks like.
- **It offers the app under the menu rather than over it** (issue [#370]). It is the one
  surface where somebody who has never heard of BiteTribe is holding a BiteTribe page, and an
  interstitial in front of a restaurant's menu is the wall the address exists to remove. The
  offer renders nothing inside the native wrapper, so a reader who already has the app is not
  offered it.
- **Somebody who has the app and is signed in to it is not shown this page.** The printed
  address is one address for everybody who points a camera at it, and the route decides:
  a member is handed the app's own menu page, and everybody else - an anonymous table guest
  included - reads the published one. The menu is resolved before that redirect, so a
  restaurant that printed a code and has no menu settles on the refusal above rather than on
  a route that would send it back.
- **A member who has not finished onboarding reads this page** (issue [#1654]). The app's own
  menu page carries the auth guard and the onboarding gate with it, so handing them there
  would put the assistant in front of the menu - leaving somebody who has the app worse off
  than a stranger. The member is handed on only when the gate would let them through: the
  completion flag is set, or the assistant was dismissed for the session. That question has
  one reader, `isReleasedFromOnboarding` in `bite-tribe/onboarding-guards`, shared with the
  gate itself, and an answer it cannot obtain leaves the reader on this page.

## MVP Classification

**[MVP]** - the whole page. A restaurant with a menu offers a button that lands here, so
this page is reachable in the shipped app and a page that misreports whether a menu exists
is a defect at launch rather than a missing extra.

## App Store Review Area

Relevant on one count only, and it changes no declaration. Issue [#370] added `/m/*` to the
associated domains, so a scanned menu code opens the app rather than a browser tab. The
entitlement and the host were already declared and in use; this is a path under the same
host, on all three hosts that serve the build.

Nothing here requests a permission. The page reads a menu by the route's `menuId` and asks
the device for nothing - not the camera, since a printed code is scanned by the phone's own
camera app and BiteTribe never opens a scanner. The restaurant selector it uses returns the
restaurant with or without a GPS position, leaving `distance` unset without one (issue
[#1653]), so a declined location permission degrades nothing on the menu or business
restaurant pages. The save path reads the restaurant id from the route regardless, because
that is the id the rules authorise against. The published read sends no user identifier and is attested by App Check alone, so
no privacy label entry changes. Table ordering shares this page's library and belongs to
[UC - Order At The Table Through A QR Code](uc-order-at-the-table-through-a-qr-code.md).

## Supported Evidence

- `bite/:biteId/restaurant/:restaurantId/menu/:menuId`
- `restaurant/:restaurantId/menu` and `restaurant/:restaurantId/menu/:menuId`
- `m/:publicRestaurantId`, and `loadPublicMenu`
- Menu API.
- Business `restaurant/:restaurantId/menu/:menuId`.

## Related GitHub Scope

- Epic [#734], the `User wants to see a menu of a restaurant` epic, covered menu
  functionality and the actions around menu items. Closed as completed.
- Issue [#735] is the `Restaurant Interaction Platform` epic - floor plan, tables, QR
  ordering and Bites from orders - and is open. It reaches menu items only through table
  ordering, which [UC - Order At The Table Through A QR Code](uc-order-at-the-table-through-a-qr-code.md) owns; it is not this page's
  future work.
- Issue [#1382] owns the state contract above. Closed as completed.
- Issue [#1102] built the published menu page, its callable and its refusals. Closed as
  completed; it sat under the table epic because that is where the need first appeared.
- Issue [#370] gave the published address a code to be printed on, the associated-domain
  entry that opens it in the app, and the in-app route a scan lands on. Closed as completed,
  and it delivered issue [#371], the same feature from the restaurant's side.
- Issue [#1654] leaves a member with unfinished onboarding on the published page rather
  than sending them through the assistant.
- Issue [#2194] shows a dish's dietary labels as declared by the restaurant. Part of epic [#2193].
- Issue [#2200] filters the member's menu by their dietary choices. Part of epic [#2193].
- Issue [#2198] shows a label diners' disputes removed as removed. Part of epic [#2193].
- Issue [#1653] keeps the business restaurant page, and with it the code that leads here,
  rendered when the device reports no GPS position.

## Related Domains

- [Restaurant](../domain/restaurant.md)
- [Bite](../domain/bite.md)

## Related Pages

- [Recorded Decisions](../decisions/recorded-decisions.md) - `RD-PM-1` to `RD-PM-7` bind this page, `RD-TS-7` binds the callable it reads through, and `RD-TS-52` binds the Bite signal on a dish row
- [Personas](../product/personas.md) - the audiences the `Actors` mapping displaced: the food lover, the traveler,
  and the restaurant owner or business maintainer
- [UC - Maintain Restaurants In The Business App](uc-maintain-restaurants-in-the-business-app.md) - the business menu route named in
  `Flow` and `Supported Evidence`, and the editing this page does not do
- [UC - Browse Restaurants And Places](uc-browse-restaurants-and-places.md) - the restaurant page whose menu button lands here
- [UC - Create And Maintain Personal Bites](uc-create-and-maintain-personal-bites.md) - the prefilled Bite an item creates
- [UC - Inspect Bite Details](uc-inspect-bite-details.md) - the failed-read answer this page's alert is modelled on
- [UC - Order At The Table Through A QR Code](uc-order-at-the-table-through-a-qr-code.md) - table ordering, which shares this page's
  library and owns [#735]

[#734]: https://github.com/muhammedgaygisiz/travellers-apps/issues/734
[#735]: https://github.com/muhammedgaygisiz/travellers-apps/issues/735
[#923]: https://github.com/muhammedgaygisiz/travellers-apps/issues/923
[#1186]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1186
[#1304]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1304
[#1382]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1382
[#370]: https://github.com/muhammedgaygisiz/travellers-apps/issues/370
[#371]: https://github.com/muhammedgaygisiz/travellers-apps/issues/371
[#1102]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1102
[#1653]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1653
[#1654]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1654
[#1113]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1113
[#2193]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2193
[#2194]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2194
[#2198]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2198
[#2280]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2280
[#2197]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2197
[#2414]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2414
[#2200]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2200
