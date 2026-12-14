# Test Run 17 - iOS Device, Dependency Upgrades Epic

## Purpose

End-of-epic iOS device pass for epic [#2437][#2437] (winter 2026 dependency
upgrades and adoption), run on 13 December 2026 right after the Android pass
([Test Run 16]). It checks the native paths the iOS changes touch: Firebase
from Swift Package Manager ([#2445]), the UIScene lifecycle, App Attest, the
camera and photo hand-off, the keyboard and the splash.

The Android run already covered the app's UI against the local emulators, so
this one went straight to bite-tribe-qa.

**Result: sign-in with App Attest, the camera, the keyboard and the splash
pass. Push could not be delivered: bite-tribe-qa has no APNs key ([#2495]).
Delivery and the notification tap stay open for the TestFlight check of
[#2445]. Two defects were filed ([#2494], [#2495]).**

## Summary

- Date: 13 Dec 2026
- Platform: iOS
- Build: development-signed Debug build of `2454-select-signal` at `dfeedd2cc`, `BITETRIBE_FIREBASE_BACKEND=qa`, production web bundle built for QA
- Device: iPhone 12 mini, iOS 26.6.2
- Backend: bite-tribe-qa, signed in as the seeded `qa-guest`

## Results

| Check                                   | Result                                                                                           |
| --------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Launch with Firebase from SPM           | Pass: `[Firebase/Crashlytics] Version 12.19.3`, no native errors in the console                  |
| App Check on a device build             | Pass: App Attest accepted by bite-tribe-qa with no debug token                                   |
| Email sign-in and feed                  | Pass: photos load from Storage, distances shown                                                  |
| Push registration                       | Pass: permission `granted`, APNs registration and an FCM token on QA                             |
| Push delivery                           | Not checked: FCM answered `messaging/third-party-auth-error` "Invalid APNs credential" ([#2495]) |
| Create Bite: camera hand-off and return | Pass: the photo lands in the box; cancelling the camera returns cleanly                          |
| Camera and photo permission prompts     | Defect: both prompts, photos as full access, before the source choice ([#2494])                  |
| Keyboard with text and numeric fields   | Pass: Dish Name and Price stay above the keyboard                                                |
| Splash on a cold start                  | Pass: the maintainer saw a smooth fade                                                           |

Nothing was posted, changed or deleted on QA. The follow request used for the
push attempt was withdrawn.

## Defects Filed

- [#2494]: iOS asks for the camera and full photo-library access before the
  member picks a source. `Camera.requestPermissions()` without arguments
  requests both.
- [#2495]: bite-tribe-qa has no APNs authentication key, so iOS push never
  arrives on QA.

## Not Covered

- Push delivery and the notification tap under UIScene: the [#2445]
  TestFlight check (production's APNs key) is the gate.
- Crashlytics reporting: it has no read API; the SDK started.
- The GoogleAdsOnDeviceConversion privacy report and the App Store upload
  warnings: they need an archive upload.

## Traps

- **iPhone Mirroring takes input only while it is frontmost.** Background
  clicks did nothing, and synthetic typing arrived as a held "a" (the accent
  picker). Taps worked under full-screen control; text has to be typed by
  the tester.
- **The iPhone camera is not available through Mirroring**: the tester takes
  the photo on the phone, and Mirroring reconnects once it is locked again.
- **The QA seed's photo for friend Bites is the BiteTribe logo**, so a feed
  that shows the logo has loaded its photo.
- **Installing over TestFlight keeps the notification grant**, so the
  onboarding prompt is not seen again.

[#2437]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2437
[#2445]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2445
[#2494]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2494
[#2495]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2495
[Test Run 16]: 16-android-device-dependency-upgrades.md

Part of [Test Runs](README.md).
