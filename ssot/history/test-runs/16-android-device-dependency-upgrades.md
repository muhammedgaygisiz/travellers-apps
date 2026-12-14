# Test Run 16 - Android Device, Dependency Upgrades Epic

## Purpose

End-of-epic device pass for epic [#2437][#2437] (winter 2026 dependency
upgrades and adoption), run on 13 December 2026 on a **real Android phone**
on top of the whole stack, [#2454] included. It checks that the upgraded
Angular, Ionic, Capacitor plugins and Firebase still carry the native paths
no browser test reaches: permissions, camera, keyboard, sheets, splash and push.

**Result: every native path checked works, except that a push arriving while the app is open shows nothing. Four app defects were filed
([#2489] P0, [#2490], [#2491], [#2493]); none of them comes from the upgrades. iOS was
not run in this pass.**

## Summary

- Date: 13 Dec 2026
- Platform: Android
- Build: local debug build of `2454-select-signal` at `dfeedd2cc` (version 1.4.0, build 104)
- Device: Samsung Galaxy A56 (SM-A566B), Android 17 (SDK 37)
- Backends: the local Firebase emulators first, then bite-tribe-qa for push

## Phase 1 - Local Emulators

A development web bundle served from the Mac on the LAN, with the emulators
listening on `0.0.0.0`.

| Check                                               | Result                                                                            |
| --------------------------------------------------- | --------------------------------------------------------------------------------- |
| Email sign-in                                       | Pass                                                                              |
| Onboarding, all eight steps                         | Pass                                                                              |
| Currency and language selects (Ionic modal)         | Pass: open, scroll to the selection, cancel. Two defects below                    |
| Location, photo-location and notification prompts   | Pass: each native prompt shows and the step confirms                              |
| Keyboard with text and numeric fields               | Pass: the page resizes and the field stays visible                                |
| Coach marks                                         | Pass                                                                              |
| Create Bite: camera hand-off and return             | Pass on a static bundle (see traps)                                               |
| Create Bite: restaurant picker, rating, price, post | Pass: the Bite is first in the feed; the 65 KB photo reached the Storage emulator |
| Dietary filter sheet                                | Pass: opens at 0.5, the handle drags it to 0.75, a drag down closes it            |
| Bitemap and Search                                  | Pass: tiles, a marker and the coach mark; Search opens with its three scopes      |
| Splash on a cold start                              | Pass: the maintainer saw a smooth fade                                            |

## Phase 2 - bite-tribe-qa

`npm run android:qa`, with the build's App Check debug secret registered on
the bite-tribe-qa Android app by the maintainer. Signed in as the seeded
`qa-guest`; `qa-friend` acted from the QA web app.

| Check                               | Result                                                                                                                                                                                  |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App Check with the debug provider   | Pass once the secret was registered; rejected before, as expected                                                                                                                       |
| Push token registration             | Pass                                                                                                                                                                                    |
| Push with the app open              | Delivered, but nothing is shown: the plugin reports it to `pushNotificationReceived`, which only logs it, and no app sets `presentationOptions`. No banner, no in-app message ([#2493]) |
| Push with the app in the background | Pass: "New follow request" in the shade                                                                                                                                                 |
| Tapping the notification            | Pass: opens the follow requests page                                                                                                                                                    |
| Feed photos on scroll ([#2450])     | Pass: all 17 photos loaded lazily while scrolling, none broken                                                                                                                          |

The follow request was withdrawn afterwards, so QA ended as it started. No
Bite was posted, changed or deleted on QA: its Bites back the blog demos.

## Defects Filed

- [#2489] (P0): Home says it couldn't access your location right after
  onboarding allowed it. The only read runs at sign-in, before the grant, and
  nothing reads again until Retry.
- [#2490]: seven currencies (SOS, SDG, SYP, TZS, TOP, TTD, TND) show only
  their code. The Android WebView's `Intl.DisplayNames` returns the code
  itself for them, so the fallback name is never used.
- [#2491]: the language picker opens without a header; the currency picker
  has one.
- [#2493]: a push that arrives while the app is open shows nothing. No app
  sets `presentationOptions`, and the listener only logs it.

## Observations Not Filed

- On onboarding's last step the status icons vanished while Android's
  location indicator showed. It is likely the system, not the app.
- Push arrives on `fcm_fallback_notification_channel`: the app creates no
  channel of its own, so Android settings cannot tell its notification types
  apart. Delivery works.

## Traps

- **Live reload reloads the page after any trip to the background.**
  With `server.url` pointing at `nx serve`, the Vite client loses its socket
  while the app is hidden and reloads on return, so a camera photo was lost
  twice. Serving the built development bundle statically (no Vite client)
  removed it, and the camera then worked. It is the dev server, not the app.
- **Seeded and new Bite photos are broken on a phone** against the emulators:
  their URLs name `localhost` or `127.0.0.1:9199`, which the phone cannot
  reach. The upload itself succeeded.
- **adb drops on the A56** mid-deploy; `adb kill-server && adb start-server`
  brings it back. A failed `cap run` deploy left a production bundle on the
  phone, which signed out after two seconds.

[#2437]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2437
[#2450]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2450
[#2454]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2454
[#2489]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2489
[#2490]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2490
[#2491]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2491
[#2493]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2493

Part of [Test Runs](README.md).
