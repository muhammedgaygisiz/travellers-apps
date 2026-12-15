# UC - Find And Run A Mobile Vendor

## Status

**Level:** L0

Specified, partly built. Issue [#2134] answered what a venue that moves is in BiteTribe on
2026-11-28; the implementation is epic [#2340], issues [#2341] to [#2347], at P4 and P5.
The model ([#2341]) and the hand-set position ([#2342]) are built: the owner marks a held
Restaurant mobile and `food-truck` in the business app and sets, replaces and clears its
current position there; the stored position, its stale time and `currentGeohash`, and the
rules that keep it the holder's. The map and the page ([#2343]) are built: the home feed's
map view has the "Food trucks" layer, and a vendor's page says where it is now, or that this
is unknown, measuring its distance only to its current position. Create Bite and matching
by link ([#2344]) are built: Create Bite offers a vendor where it stands now, and its page
and the owner's dashboard count only the Bites linked to it.
Sharing from the phone app while it is open ([#2345]) is built: the owner's own profile has
a "Your mobile vendor" card with "Share my location" for each held mobile vendor, in the iOS
and Android app only, and a banner with Stop shows on every page while it is on.
Sharing in the background ([#2347]) is built: while sharing, the card offers "Keep sharing in
the background", which asks for background location only then. It is not yet checked on a
device with the screen locked, and Play's background-location declaration is not yet accepted,
so 1.5.0 was released without it; see
[Implementation - Store Declarations](../implementation/store-declarations.md#held-back-from-150).
Linking earlier Bites ([#2346]) is built: Guest Bites in the business app has a "Bites
naming <vendor>" section on a mobile vendor, with or without a menu ([#2479]).

## Goal

Food trucks and street vendors take part in BiteTribe: a guest finds one where it is now,
posts a Bite that counts for it wherever it parked, and can follow it; its owner tells
BiteTribe where it is.

## Actors

- **Bite Creator** - acts: finds a mobile vendor on the map, opens its page, picks it when
  posting a Bite, follows it.
- **Restaurant Owner** - acts: marks a held restaurant mobile, sets its current position by
  hand in the business app, or shares it from the BiteTribe phone app, and links the earlier
  Bites that name it.

## Mobile Vendor Contract

- **What it is.** A Restaurant with the `mobile` flag. It keeps its regular fixed address and
  `position`. A food truck also states the `food-truck` category ([#2131]); a mobile vendor
  may state any category. The rule is on the [Restaurant](../domain/restaurant.md) domain page.
- **The current position.** On top of the fixed one, set by its owner in one of two ways:
  - by hand in the business app ([#2342]), for heavy trucks that move about once or twice a
    day: a tap on the map or the browser's location. It is stale at the end of the day in
    the owner's local time; setting it again replaces it, and clearing it ends the day early;
  - by tracking from the BiteTribe phone app ([#2345]), for vendors on the move most of the
    time, such as bicycle vendors in Vietnam. Switching it on writes the position at once and
    replaces a hand-set one. It then reports when 60 seconds have passed or the phone moved 50
    metres, never more than once every 15 seconds, while the app is open, and each report is
    stale 15 minutes after it. Stop deletes the position, so the vendor reads as unknown at
    once. Sharing is held in memory: it survives the background, where no report is written,
    and is off once the app is killed.
  - in the background ([#2347]), when the owner turns on "Keep sharing in the background"
    while sharing. Only that switch asks for background location: Always on iOS, "Allow all
    the time" on Android. Granted, the same reports go on with the app in the background and
    the screen locked, until Stop: in the app, on the banner, or on the notification Android
    shows the whole time, while iOS shows its location indicator. Refused, the switch stays
    off, the card says why, and sharing goes on while the app is open. The choice ends with
    sharing. One vendor is shared at a time from a phone, and when
    several phones share the same vendor the last report wins. When no position reaches the
    phone for 2 minutes nothing is reported, so the banner turns amber and says the location
    isn't reaching guests, the card says what to check, and the phone starts watching again
    until a position taken since then arrives ([#2483]). The phone's last known position,
    handed back when watching starts again, does not count ([#2485]).
- **Stale means unknown.** A current position past its stale time reads as "location unknown
  right now" everywhere.
- **The map** shows a mobile vendor at its current position and hides it while that is
  unknown ([#2343]). Its page still opens, says where it is now or that this is unknown, and
  shows its fixed address apart from it.
- **Bites are matched by link only** ([#2344]). Create Bite offers a mobile vendor at its
  current position, and picking it links the Bite. The vendors are read again each time
  Create Bite opens, so a vendor that moved is offered where it stands now and one whose
  position was cleared or went stale is not offered ([#2478]); the fixed restaurants keep
  their read, which GPS jitter does not repeat ([#2308]). The vendor is read once more when
  the Bite is posted: if its position is unknown by then, the Bite goes up unlinked, with its
  name and position, for the owner to link from Guest Bites. The list does not change while
  Create Bite is open. Its page, rating, Bites list and the
  owner's dashboard ([#2133]) count the Bites linked to it, wherever they were eaten; distance
  and name do not count for it. Linked Bites are already left out of restaurant candidate
  clustering ([#1523]).
- **Earlier Bites are linked by the owner** ([#2346]). A Bite posted without the link, or
  before the restaurant was mobile, counts for nothing until its owner links it. On a mobile
  vendor, Guest Bites in the business app lists, above the dish linking, the Bites that name
  the vendor and are linked to no restaurant, from anywhere, newest first: at most 100, found
  among the newest 3000 unlinked Bites, by the name rule `matchRestaurantBites` applies to a
  fixed restaurant. A Bite not visible to guests, or one the owner dismissed, is left out.
  Link sets the Bite's `restaurantId`, so it counts for the vendor at once and moves down
  among the Bites waiting for a dish; it also leaves its pending restaurant candidate, which
  is deleted once empty. "Not ours", after a confirmation, records the Bite under the
  restaurant's `dismissedBiteLinks` and it does not come back; the Bite itself is unchanged.
  A vendor without a menu reaches Guest Bites too, from its overview beside "Create menu",
  with this section alone and the number of Bites naming it on the button ([#2479]).
  The three callables, `listUnlinkedBitesForRestaurant`, `linkBiteToRestaurant` and
  `dismissUnlinkedBite`, admit only an account holding the restaurant, or an operator, and
  only a mobile restaurant. The list matches by name only, so a Bite that names the vendor
  differently is not found, and an unlinked Bite older than the newest 3000 is not read.
- **Following** works as for any restaurant ([#2132]). Followers get no push about a new
  location, as no follower gets a push about a restaurant ([#2318]).

## MVP Classification

**[Secondary]** - BiteTribe works without mobile vendors; they widen who can take part, at P4
and P5 behind the restaurant-owner features of epic [#2123].

## App Store Review Area

Relevant since [#2345], whose tracking while the app is open uses the existing when-in-use
permission. Background sharing ([#2347]) adds the Always permission with its own purpose
string, `UIBackgroundModes` `location`, `ACCESS_BACKGROUND_LOCATION` and a foreground
service of type `location`, and the privacy policy says when location is used in the
background. What the stores are told, and the Play declarations still to be accepted before
a build with it rolls out, are in
[Implementation - Store Declarations](../implementation/store-declarations.md).

## Out Of Scope

- Schedules or announced future locations.
- Any push to followers about a location.
- A position history for guests.

## Related GitHub Scope

- Issue [#2134] specified mobile venues. Part of epic [#2123].
- Epic [#2340] implements them: [#2341] the model, [#2342] the hand-set position, [#2343]
  the map and page, [#2344] Create Bite and matching by link, [#2345] tracking while the app is
  open, [#2346] linking earlier Bites, [#2347] background tracking, and [#2349] the launch-readiness
  test, on the emulator until it has no findings and then on QA, never production.
- Issue [#2479], found in the first run of [#2349], opens Guest Bites to a vendor without a
  menu: only the Bites naming it, reached from the overview beside "Create menu", with their
  count.
- Issue [#2478], found in the first run of [#2349], reads the vendors again each time Create
  Bite opens and checks the vendor again when the Bite is posted.
- Issue [#2483], found in the second run of [#2349], keeps tracking going after a location
  error on iOS, and tells the owner when no position reaches guests.
- Issue [#2485], found in the third run of [#2349], keeps the warning when the phone hands
  back its last known position on watching again, so it shows after 2 minutes, not about 4.

## Related Domains

- [Restaurant](../domain/restaurant.md)
- [Bite](../domain/bite.md)

## Related Pages

- [UC - Browse Restaurants And Places](uc-browse-restaurants-and-places.md) - the restaurant
  page a mobile vendor's page extends.
- [UC - Maintain Restaurants In The Business App](uc-maintain-restaurants-in-the-business-app.md)
  - where the owner marks the vendor mobile and sets its position.
- [UC - Detect Restaurant Candidate](uc-detect-restaurant-candidate.md) - why linked Bites
  leave clustering alone.

[#1523]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1523
[#2123]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2123
[#2131]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2131
[#2132]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2132
[#2133]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2133
[#2134]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2134
[#2308]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2308
[#2318]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2318
[#2340]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2340
[#2341]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2341
[#2342]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2342
[#2343]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2343
[#2344]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2344
[#2345]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2345
[#2346]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2346
[#2347]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2347
[#2349]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2349
[#2478]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2478
[#2479]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2479
[#2483]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2483
[#2485]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2485
