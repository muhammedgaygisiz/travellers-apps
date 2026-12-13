# Architecture - Capacitor

## Purpose

Capacitor connects the Angular/Ionic apps to native iOS and Android capabilities.

## Native Wrappers

```text
apps/bite-tribe-ios
apps/bite-tribe-android
```

## Main Native Capabilities

- Firebase Authentication.
- Firebase Analytics.
- Firebase Storage.
- Firebase Functions.
- Push notifications.
- Device information for installation labelling.
- Filesystem and local gallery support.
- Geolocation and maps, and a mobile vendor's position in the background.
- Native image handling and compression support.
- Haptic feedback.
- Interface sounds.

## Dependency Rule

When adding or removing native plugins:

- Update the root `package.json` if needed.
- Update the relevant wrapper `package.json`.
- Regenerate wrapper lockfiles from the wrapper directory.
- Run the platform sync target.
- Review generated native diffs.
- Read the plugin's own native diff for the versions crossed, not only its
  changelog. A patch bump can swap the OS intent a method fires; see the Gallery
  Picker Version Pin below for the five weeks that cost.

## Sync Rule

Prefer Capacitor sync over hand-editing generated native dependency files.

### Sync iOS Through The Npm Script

Always sync the iOS wrapper with:

```bash
npm run cap:sync:ios
```

That script is `nx run bite-tribe-ios:sync` with `LANG` and `LC_ALL` pinned to
`en_US.UTF-8`, and the locale is the whole reason it exists. Without it
`pod install` aborts inside the sync with
`Unicode Normalization not appropriate for ASCII-8BIT` from
`Pod::Config#installation_root`: CocoaPods normalizes the installation path and
Ruby refuses to normalize a string tagged `ASCII-8BIT`, which is what a shell
with no UTF-8 locale produces.

Calling `nx run bite-tribe-ios:sync` directly is what reintroduces the failure.
It works from an interactive terminal, which already exports a UTF-8 `LANG`
from the login shell, and fails every time in the shells that do not: agent
runs, scripts, and CI. That asymmetry is why the raw target keeps looking
correct right up until something automated calls it.

The failure is partial, and that is the trap. Capacitor reports `copy ios` as
succeeded, so the web assets do land in `ios/App/App/public`, and only
`update ios` fails. A release that waves the error through wraps the new web
bundle around stale native pods.

Android sync is unaffected and needs no script; it never invokes CocoaPods.

The full procedure is [Implementation - Store Release Steps](../implementation/store-release-steps.md).

## Launch Asset Rule

The launch surfaces — native splash screens, the PWA manifest, and the browser
theme colour — are not free-standing artwork. Their background follows the
app theme in `apps/bite-tribe/src/theme/variables.scss`:

- Light: `$BACKGROUND_COLOR` (`#fff`).
- Dark: `$DARK_BACKGROUND_COLOR` (`#1a1c22`).

Issue [#1203]
closed the gap left when the current palette landed: splash and manifest still
carried the previous warm palette (`#fffbef`, `#00365f`, the orange splash
canvas) while the app itself had already moved to the neutral background.

The generator sources live in `apps/bite-tribe-ios/assets` and feed both
platforms:

```text
splash.png        2732x2732, light background + apps/bite-tribe/src/logo.svg
splash-dark.png   2732x2732, dark background + apps/bite-tribe/src/logo.svg
icon-only.png     app icon mark
icon-foreground.png / icon-background.png   Android adaptive icon layers
```

Regenerate with:

```bash
npm run ios-asset-generator:generate-ios:bite-tribe
npx capacitor-assets generate --android --androidProject apps/bite-tribe-android/android --assetPath apps/bite-tribe-ios/assets
```

The Android run also rewrites the launcher icon (`mipmap-*`,
`mipmap-anydpi-v26/ic_launcher*.xml`) and reformats `AndroidManifest.xml`. The
committed adaptive icon uses `@color/ic_launcher_background`, not the generated
inset mipmap. Keep only the `drawable*/splash.png` output from that run unless
an icon change is the actual intent.

Web launch colours live in `apps/bite-tribe/src/manifest.webmanifest`
(`theme_color`, `background_color`) and the `theme-color` meta pair in
`apps/bite-tribe/src/index.html`. The `apple-splash-*` startup images in
`apps/bite-tribe/src/assets/icons` come from
`npm run pwa-asset-generator:generate:bite-tribe`, which renders on white and
therefore already matched the light background.

## Service Worker Rule

The Angular service worker (`ngsw`) is web-only. `apps/bite-tribe` keeps building it (`serviceWorker: true`), so the PWA is unchanged, but the shell registers it only outside a native platform (issue [#1067]).

`libs/bite-tribe/shell/src/lib/service-worker.ts` splits this in two:

- `isServiceWorkerEnabled` - returns `!isDevMode() && !Capacitor.isNativePlatform()` and feeds `provideServiceWorker` in `libs/bite-tribe/shell/src/lib/app.config.ts`.
- `disableServiceWorkerOnNative` - wired as a non-blocking app initializer, unregisters a worker that an earlier native build registered and clears the `ngsw:` caches once no worker controls the document. It never rejects, so a failed cleanup cannot block startup.

The native apps load the same web build from `dist/apps/bite-tribe` inside a WebView, so a registered worker answers from its own cache after a store update: the user still sees the previous build - old build number, old resources - until ngsw has fetched the new version and the WebView is restarted. The native update already ships and versions the web assets, so on native that caching layer only adds a stale window.

Two consequences to keep in mind:

- Do not gate this on the build configuration. Web and native ship the same bundle, so the decision has to stay a runtime platform check.
- Existing native installs need one more app start before the cleanup runs. On the first start after the update the old worker still serves the old bundle, so the new code is not executing yet.

The update handling in `libs/bite-tribe/consumer-store/src/lib/service-worker/effects.ts` keeps its `hybrid` guard. `SwUpdate.versionUpdates` is `NEVER` while the worker is disabled, so on native the effect is inert either way.

### A Ready Web Version Is Announced, Not Forced

On the web no dialog opens when a new version is deployed (issue [#2135]). `VERSION_DETECTED` is only logged while ngsw downloads in the background. On `VERSION_READY` the effect calls `AppUpdateService.announce` (`libs/common/utils/src/lib/app-update.ts`): the header menu button in `libs/common/ui/page/src/lib/page.component.html` gets a badge, and the menu shows a row under the version row, with a reload icon and the translated `app-update-available` label. Tapping it activates the new version and reloads.

The rule from issue [#1904] stays: a tab that is hidden when the version becomes ready, or that the member leaves while the row waits, applies the update itself, so a background tab does not stay on an old build for days.

The row names no version number. The web app deploys on every merge to `develop` while version and build change only at a release, so a number would mostly repeat the current one.

### Translations Are Revalidated, Not Cached For An Hour

Firebase Hosting answers every file it has no rule for with `cache-control: max-age=3600`. The Transloco catalogues under `/assets/i18n/` have no content hash in their name, so a tab that no service worker controls (a first visit, or one that ended before `registerWhenStable:30000` registered the worker) got the new `index.html` and new bundles on reload but the previous catalogue from the HTTP cache, for up to an hour. The next load was controlled by the newly installed ngsw, which checks hashes and cache-busts, which is why a second refresh used to fix it.

The `bite-tribe` hosting target in `firebase.json` therefore sends `Cache-Control: no-cache` (revalidate by ETag) for `/assets/i18n/**`, `/`, `/index.html`, `/ngsw.json`, `/ngsw-worker.js` and every app route that falls through to `index.html`. The app-route glob excludes the function rewrites (`/s`, `/eat`, `/download`, `/unsubscribe`), which set their own `Cache-Control`, and the static `/imprint`, `/assets` and `/media` paths. Hashed bundles keep the default. Verified on 19 November 2026 against the hosting emulator, where develop's headers plus the production default kept the old catalogue after a reload and the new headers did not (issue [#2135]).

## Contextual Permission Rule

OS permission prompts must only follow a contextual user action. They must
never appear cold from login, app startup, passive page loading, or background
initialization.

Onboarding is the primary first-run request surface. Explicit setup or recovery
actions may request later when the user understands what capability they are
enabling.

Three permissions follow this: location, notifications, and media location. Each
has an onboarding step that explains before it asks, and each has a recovery
surface in Settings for the users that step cannot reach - a denial, a revoke,
or an account that onboarded before the step existed. For notifications, issue
[#1184] adds
**Receive notifications on this device** in Settings as a second contextual
surface, and issue
[#1386] adds
two more in the same section: **Turn on notifications** next to the muted-device
explanation, and the installation's own switch when the user flips a muted
device back on. All three are contextual — the user asked for notifications on
this device — and all three route through `enablePushOnThisDevice`.

## Media Permission Rule

`libs/common/media-location` owns the Android `ACCESS_MEDIA_LOCATION`
permission - the grant that decides whether a photo picked from the gallery
still carries the position it was taken at. Android strips that metadata for
any caller without the grant, and it is the **grant** that lifts the redaction,
not the manifest declaration.

The grant is necessary but **not sufficient**. Which intent the picker fires
decides whether there is an unredacted photo to hand over at all, and the
Android Photo Picker redacts unconditionally no matter what is granted. See the
Gallery Picker Version Pin below; assuming the permission is the whole story is
what sent issue [#1414]'s first diagnosis in the wrong direction.

The library splits this the same way `push-notifications` and `geolocation` do:

- `getMediaLocationPermissionState` / `hasMediaLocationPermission` - read the OS
  state, never prompt. `prompt` still has an unspent OS prompt; `denied` does
  not, and only the settings page can undo it. Callers must branch on the two.
- `requestMediaLocationPermission` - shows the prompt.
- `openMediaLocationSettings` - the app's page in the system settings, through
  `libs/common/app-settings`. There is no per-permission page, so it opens app
  details, which carries the permission list.

Everything but Android reports `unsupported`. iOS hands the metadata over with
the photo library grant the camera plugin already owns, and the web build reads
the chosen file directly.

### Who May Ask

Three surfaces, all contextual, in the sense the Contextual Permission Rule
above requires:

- The onboarding `photos` step, which is the primary one and where most users
  answer. It is filtered out of the assistant where the permission is
  `unsupported`.
- The **Photo locations** section in Settings, for a user who skipped the step,
  revoked the grant, or onboarded before the step existed.
- The recovery action on the Bite form's position modal, which appears only
  once a gallery photo has actually come back without a position.

**The gallery picker must never ask.** `pickImageFromGallery` in
`libs/common/ui/image-upload` reads and picks; it requests nothing. Asking
there put an OS prompt between the user and their photo, and under "Allow
limited access" Android made them select the photo twice - once on the grant
screen, once in the picker. See GitHub issues [#1394] and [#1409].

`FilePicker.pickImages({ limit: 1 })` is the picker, and the limit is
load-bearing: at the default `0` the plugin sets `EXTRA_ALLOW_MULTIPLE` and the
gallery opens in multi-select mode with a confirming tap, while only the first
file is ever read.

### Gallery Picker Version Pin

**`@capawesome/capacitor-file-picker` is pinned to `8.0.2`. Do not bump it
without reading this section and GitHub issue [#1414].**

`8.0.3` rewrote `pickImages` to fire the Android Photo Picker
(`ActivityResultContracts.PickVisualMedia`) instead of `Intent.ACTION_PICK`.
The Photo Picker redacts a photo's location unconditionally and ignores
`ACCESS_MEDIA_LOCATION`, so the gallery position stopped working the moment the
bump landed - silently, in `834221e5` on 20 Jul 2026, a dependency-alignment
commit that flagged no behaviour change. Nothing tested the Android gallery
position for the five weeks until run 10 of the test charter found it dead.

| Version          | `pickImages` fires   | Photo position  |
| ---------------- | -------------------- | --------------- |
| `8.0.1`, `8.0.2` | `Intent.ACTION_PICK` | reads correctly |
| `8.0.3`, `8.0.4` | `PickVisualMedia`    | always absent   |

The pin is a holding position, not a resting place. Upstream
[PR #893][#893] made
the change for a real reason: OEM gallery apps with an old `targetSdkVersion`
answer `ACTION_PICK` with a raw `file://` URI, which an app holding no storage
permission cannot read. Pinning brings that defect back for those devices.

Two things bound the risk:

- **The fallback in `pickGalleryFile`.** An unreadable pick - a `file://` path,
  or empty data, which is how the plugin reports the `EACCES` it swallowed -
  retries through `FilePicker.pickFiles`, whose `ACTION_GET_CONTENT` Android 13
  and later route to the Photo Picker. The retry costs a second selection and
  returns no position, but the image loads instead of failing silently.
- **The install base.** At the time of the pin, GA4 showed 21 identifiable
  Android app devices: 9 Pixel, 9 Samsung, 3 Xiaomi, no Motorola and no budget
  MediaTek brands. One Xiaomi was old enough to plausibly be affected. The
  trade rests on that distribution, so it is worth re-reading the numbers when
  the brand mix changes rather than treating the pin as settled.

The durable fix is an app-owned Capacitor plugin firing `ACTION_PICK` with a
Photo Picker fallback natively - upstream's fix plus the case they did not need

- or the opt-in picker location API arriving in the August 2026 mainline
  update. Either removes the pin.

### Nothing Is Stored

There is no account-level flag for this, for the reason issue [#1184] established
for notifications: the grant is a fact about one OS installation. A reinstall or
a revoke in system settings resets it while a stored flag would survive, so
every surface reconciles against the live state and a denial is not written
anywhere.

## Push Permission Rule

`libs/common/push-notifications` splits this in two:

- `initPushListeners` - registers listeners and refreshes the FCM token when permission was already granted. Runs on login (`initAfterLogin$` in the store app effects) and never prompts.
- `requestPushPermission` - shows the prompt and registers on grant. It may be
  called from the onboarding notification step or the explicit Settings setup
  action, and returns `granted` / `denied` / `unsupported` to drive that local
  workflow.
- `enablePushOnThisDevice` - `requestPushPermission` followed by the token
  write. Both contextual surfaces call this rather than the prompt alone, so a
  grant always leaves a registered installation behind.

Do not call `requestPushPermission` from app startup or a login path. A cold
ask there spends the OS prompt before the user has any context for the
decision.

Issue [#1184] retires `Settings.pushNotifications`. Onboarding registers the
current installation after a grant and accepts a denial without saving an
account-level notification preference.

## Push Installation Rule

The contract from issue [#1184] separates installation identity, the FCM
delivery address, BiteTribe delivery state, and OS permission:

- A random installation UUID is generated once and persisted with Capacitor
  Preferences. It is reused across launches and token rotations and resets
  naturally after reinstall.
- Only registration creates the id. Listing installations uses the non-creating
  read, so a surface that can never register a token — the web build, or a
  device where push was never set up — leaves no identity behind and simply
  matches no row.
- Push-token documents carry the installation ID, platform, device label
  metadata, OS version, app version, `lastSeenAt`, and their own `enabled`
  state.
- The OS version comes from `@capacitor/device`, never from the user agent
  (issue [#1263]). See the Device Metadata Source Rule below.
- The raw FCM token is not the primary user-facing device label.
- There is at most one active token per installation. Token rotation inherits
  the existing `enabled` state and cleans the superseded token and reverse
  index.
- Registration and login refresh must never silently change an existing
  installation from disabled to enabled.
- Settings lists registered installations and marks the local match as **This
  device**. Legacy tokens without installation metadata remain manageable
  through an **Unknown device** fallback.
- OS permission is checked only for the current installation and displayed
  separately from the backend `enabled` state. Separately, not independently:
  the current installation's switch shows what actually arrives, so a missing OS
  permission renders it off whatever `enabled` says, and switching it back on
  asks the OS instead of writing the flag (issue
  [#1386]).
  See the OS Permission Reflection Rule below.
- The installation list is account data, so it is listed and switchable from
  every signed-in surface, including a platform that cannot receive push
  itself. Only registering _this_ device is platform-gated: the web build says
  it cannot receive notifications and still manages the user's phones.
- Permanent installation deletion or revocation is outside issue [#1184].

`libs/common/push-notifications` owns this contract:

- `getInstallationId` / `describeCurrentInstallation` - installation identity
  and the device metadata that labels it.
- `registerPushInstallation` / `registerCurrentPushInstallation` - the
  enabled-preserving upsert plus superseded-token cleanup.
- `loadPushInstallations` / `setPushInstallationEnabled` - the Settings list and
  its per-installation delivery switch.
- `getPushPermissionState` / `openPushSettings` - the current device's OS state
  and its recovery route.
- `enablePushOnThisDevice` - the contextual setup action shared by onboarding
  and Settings.

Backend delivery filtering stays in `getTokens`, which skips a token whose
`enabled` is `false` and keeps delivering to a legacy token that has no flag.

### OS Permission Reflection Rule

Only `granted` means delivery. Every other state mutes the device, and the UI
must say so rather than treat the difference as "not decided yet" (issue
[#1386]).

The two platforms report a revoked permission differently, which is what made
this a rule rather than a detail:

- iOS reports a permission the user turned off in Settings as `denied`.
- Android does not. Capacitor derives its state from
  `checkSelfPermission` plus a cached "never ask again" flag, so revoking
  `POST_NOTIFICATIONS` in system settings returns the permission to an unspent
  `prompt`. Reading `denied` as the only muted state left a registered Android
  device showing its switch fully on while nothing could arrive.

What follows from it:

- `denied` and `prompt` select the recovery action, never whether to show one.
  An unspent prompt is offered as the OS dialog, because it is the shorter route
  back; the system settings page is offered alongside it, because a request the
  OS silently drops would otherwise be a dead end.
- The muted state is stated only where registering the device is not already the
  answer. A device that never registered is told to register, not that something
  is blocking it.
- The judgement covers the current installation alone. Another device's OS grant
  is its own and cannot be read from here.

### Android Settings Route Rule

iOS reaches its own settings page through the `app-settings:` URL scheme and App
Launcher. Android has no such URL, which is why a revoked `POST_NOTIFICATIONS`
had no route back at all.

The route is a native intent, fired by an `AppSettings` plugin that is part of
the Android wrapper rather than an npm dependency:
`apps/bite-tribe-android/android/app/src/main/java/com/bitetribe/app/AppSettingsPlugin.java`,
registered in `MainActivity` before `super.onCreate` builds the bridge. It tries
`ACTION_APP_NOTIFICATION_SETTINGS` first — the app's own notification page,
carrying exactly the switch the user came for — and falls back to
`ACTION_APPLICATION_DETAILS_SETTINGS`, which exists on every Android version the
app supports. It resolves whether a page opened, so a caller can keep guiding
the user instead of appearing to do nothing.

`libs/common/app-settings/src/lib/app-settings.ts` is the web-side proxy. It
started in `push-notifications` and moved into a library of its own when media
location, which has the same Android gap for `ACCESS_MEDIA_LOCATION`, became its
second caller.

Recovery is recognised on re-entering the Settings page, which reloads the
installation list and re-reads the permission. Returning from the system
settings page to a Settings page that is still mounted does not re-read it — the
same limitation iOS has, and not addressed by [#1386].

See [issue-1386](../history/records/issue-1386.md) for what reading a revoked Android permission as "not decided
yet" cost.

### Device Metadata Source Rule

The two halves of a device row have different truth requirements, so they have
different sources (issue
[#1263]).

- The **device label** stays derived from `navigator.userAgent`. It only has to
  make a row recognisable among a user's own devices, and no user agent lies
  about being an iPhone or a Pixel 7.
- The **OS version** is read from `@capacitor/device`. WKWebView freezes the
  version it announces in its user agent — a device on iOS 26.5.2 still reports
  `OS 18_7 like Mac OS X` — so a parsed value is not a stale approximation but a
  false statement, displayed to the user and persisted with the push token.
- Both native platforms read the same native source. The Android user agent
  happens to be truthful about the version, but a field is not trusted for being
  accidentally right.
- The web build asks for no version: a browser has no device OS worth printing
  next to its name.
- A failed native read yields an empty version, never the frozen user-agent
  value. The row then reads `iOS` alone, which is less than the truth but never
  against it, and `toOsLabel` in the Settings service already drops an absent
  version — the same path a legacy token takes.
- Dropping the version from the iOS label entirely was considered and rejected:
  the field exists to disambiguate a user's own devices, and a real version does
  that while an absent one does not.

## Location Permission Rule

Location follows the same contextual rule as push. Onboarding explains what the
position is used for before the primary request (epic [#850], issue [#1023]), while
an explicit later recovery action may request an unspent permission or guide a
denied user to device settings.

`libs/common/geolocation` splits this in two:

- `getCurrentPosition` - reads the position on an existing grant and never prompts; it errors instead when permission is not granted, and callers already treat a missing position as non-fatal. Every position read goes through it: the login path (`dispatchGpsPosition` in `initAfterLogin$`) and the Bite details distance (`positionLoader` in `libs/bite-tribe/details/data-access`). Do not re-implement the check/read inline — that is how a stray `requestPermissions` call gets reintroduced.
- `watchPosition` - follows the position with high accuracy on an existing grant until the returned function stops it, and never prompts: like `getCurrentPosition` it errors instead. Its one caller is sharing a mobile vendor's position (`libs/bite-tribe/vendor-sharing/data-access`, issue [#2345]), which stops the watch when the app goes to the background, unless "Keep sharing in the background" is on, and asks for an unspent permission only from its own "Share my location" switch, an explicit action.
- `watchPositionInBackground` - the same watch, but it goes on with the app in the background and the screen locked, through `@capgo/background-geolocation` (issue [#2347]): a foreground service of type `location` with a notification on Android, the location indicator on iOS. It never prompts. `requestBackgroundLocationPermission` asks for Always on iOS and "Allow all the time" on Android, plus Android's notification permission, and `getBackgroundLocationPermissionState` reads it without asking. The one caller is the vendor's "Keep sharing in the background" switch, and the only one that may ask for background location. iOS shows the Always prompt once per install and answers a later request with silence, so after the first ask a `when-in-use` state is read as refused rather than asked again.
- `getLocationPermissionState` - reads the OS state and never prompts. `prompt`
  still has an unspent OS prompt; `denied` does not, and only the settings page
  can undo it; `unsupported` is the web build, which has nothing to pre-check.
  Callers must branch on the three. It is the only permission read the library
  offers: a boolean `hasLocationPermission` sat beside it until issue [#1412] and
  reported `true` on web, which reads as a grant to anyone reconciling against
  it.
- `requestLocationPermission` - shows the prompt. Called from onboarding or an
  explicit location setup/recovery action, and returns `granted` / `denied` /
  `unsupported` so the caller can continue its contextual workflow.
- `openLocationSettings` - the app's own page in the system settings, the only
  route back from a denial. iOS only; see the Denied-Permission Recovery Rule.

`getCurrentPosition` bails out before reading when permission is undecided on a native platform. `checkPermissions` never prompts, but `getCurrentPosition` does — the native plugin asks the OS itself — so the guard, not the absence of a `requestPermissions` call, is what keeps the login path silent.

Do not call `requestLocationPermission` from app startup, a login path, or
passive position loading.

### Live State Rule

The onboarding location step reads the live OS state on arrival and treats a
`granted` permission as an answer already given, exactly as the photos and
notification steps do. `settings.location` records what a user once chose on
some install; the grant is a fact about this one, so the flag decides nothing
about whether the step still has a question (issue
[#1412]).

- The stored flag cannot stand in for the state in either direction. It survives
  a reinstall or a revoke that resets the grant, and it is absent — or a stored
  `false`, indistinguishable from "never asked" — on a device where the
  permission is already granted. Requiring both is what asked a returning user
  to grant something the OS had already answered.
- Only `granted` is prefilled. `denied` keeps the step's two buttons, because
  the OS may still have a prompt with a rationale to spend and the buttons
  coming back are the only route left to a user who changed their mind;
  `unsupported` keeps them because the web build's browser asks on the first
  read.
- The read happens once, when the assistant initializes. A grant made in system
  settings while the assistant is open is not picked up until the next start —
  the same limitation Settings has, and not addressed by [#1412].
- This is the assistant's half of what issue [#1386] fixed for notifications in
  Settings. See the OS Permission Reflection Rule above.

### Denied-Permission Recovery Rule

A denial is not just a failed read: the OS ignores every further permission
request, so the system settings page is the only way back. Recovery surfaces
must therefore branch on the state, not on the failure (issue [#1183]).

- The refused read carries the reason. `LocationPermissionNotGrantedError`
  holds the `permissionState` that blocked it, so no caller has to ask the OS a
  second time to find out. `dispatchGpsPosition` forwards it on
  `Error loading GPS position`, and it is undefined when the read failed for
  some other reason — no fix, a browser refusal — where the settings page would
  not have been the obstacle.
- Copy names the handoff. A `denied` state gets its own explanation and an
  action labelled as opening the settings page. Wording that promises an in-app
  switch (`enable-location`) is only correct for `prompt`, where an OS prompt is
  still available.
- Success clears the error. Every successful read resets
  `errorLoadingGpsPosition`, including
  `Updated GPS position without reload` — restoring access rarely moves a user
  past the 100 m reload threshold, so that is exactly where the recovered read
  lands.
- The return trip is a refresh. `AppForegroundService` re-reads the position on
  any foreground event that finds a location error pending, without waiting out
  `FOREGROUND_REFRESH_THRESHOLD_MS`; the settings round trip is far shorter
  than that threshold.
- `openLocationSettings` is iOS-only. It reports `false` on every other
  platform, so a caller must not present the handoff as guaranteed.

## Haptic Feedback Rule

Haptics play through one service, `HapticsService` in `libs/common/haptics`, and
only as one of eight named intents (epics [#1633] and [#1740], issues [#1634] and
[#1743]). Each intent calls the method of the same name on `BiteHaptics`, a local
Capacitor plugin that is part of the bite-tribe native wrappers rather than an npm
dependency, and that plays the platform's own haptic primitive:

| Intent      | iOS                                                 | Android                                     | Reserved for                                       |
| ----------- | --------------------------------------------------- | ------------------------------------------- | -------------------------------------------------- |
| `press`     | `UIImpactFeedbackGenerator(.rigid)`                 | `VIRTUAL_KEY`                               | A finger landing on a pressable control            |
| `release`   | `UIImpactFeedbackGenerator(.soft)` at intensity 0.6 | `VIRTUAL_KEY_RELEASE` (API 27+)             | The finger lifting off, completing the press       |
| `tick`      | `UISelectionFeedbackGenerator.selectionChanged()`   | `SEGMENT_TICK` (API 34+), else `CLOCK_TICK` | One discrete step of a continuous gesture          |
| `selection` | `UIImpactFeedbackGenerator(.light)`                 | `KEYBOARD_TAP`                              | A frequent, low-stakes tap                         |
| `confirm`   | `UIImpactFeedbackGenerator(.medium)`                | `CONFIRM` (API 30+)                         | A deliberate, less frequent action completing      |
| `warning`   | `UIImpactFeedbackGenerator(.heavy)`                 | `LONG_PRESS`                                | The confirming tap on an irreversible action, only |
| `success`   | `UINotificationFeedbackGenerator` `.success`        | `CONFIRM` (API 30+)                         | The successful outcome of an action, never a tap   |
| `error`     | `UINotificationFeedbackGenerator` `.error`          | `REJECT` (API 30+)                          | The failed outcome of an action, never a tap       |

- **Platform primitives, not a waveform.** `@capacitor/haptics` plays a raw
  `VibrationEffect.createWaveform` on Android - its Light impact is 50 ms at
  amplitude 110, a soft buzz on most hardware - and creates a fresh, unprepared
  generator per call on iOS, so the pulse can arrive after the frame it belongs
  to. Android's `BiteHapticsPlugin.java` (next to `AppSettingsPlugin.java`,
  registered in `MainActivity` before `super.onCreate`) plays a
  `HapticFeedbackConstants` value through the WebView's
  `performHapticFeedback`. Below the API level a constant needs, the intent
  plays the waveform `@capacitor/haptics` played for it before, so an older
  device feels no change; on API 30+ no intent plays a waveform.
- **A pre-warmed engine on iOS.** `BiteHapticsPlugin.swift` holds one generator
  per style for the app's lifetime, prepares them all on load, and calls
  `prepare()` again after each play. It is the first plugin that lives in the
  iOS wrapper, which Capacitor's npm discovery cannot see, so
  `BridgeViewController.swift` - the `CAPBridgeViewController` subclass
  `SceneDelegate` creates as the window's root - registers it in
  `capacitorDidLoad()`.
- **`@capacitor/haptics` is the fallback, and stays installed.** When
  `Capacitor.isPluginAvailable('BiteHaptics')` is false - a build without the
  local plugin - each intent plays its former `@capacitor/haptics` call
  (`press`, `release` and `tick` play Light impact), so nothing goes silent.
  The package also stays because Ionic's own components (`ion-toggle`,
  `ion-segment`, `ion-picker`, pull-to-refresh) play through it.
- **A native change ships with a store build.** The local plugin is native
  code, so a change to it reaches users only with a new store build on both
  platforms, never as a web-bundle-only update.
- **No raw vibration.** The service exposes no `vibrate({ duration })`
  passthrough, and no call site imports `@capacitor/haptics` or `BiteHaptics`
  directly. Apple's
  and Android's haptics guidelines both steer away from an arbitrary buzz in
  favour of named, reusable patterns, and one intent keeps one meaning
  everywhere.
- **Native only.** Every intent returns without reaching either plugin when
  `Capacitor.isNativePlatform()` is false. The `@capacitor/haptics` web
  implementation falls back to `navigator.vibrate`, which is not part of the
  vocabulary.
- **Never rejects.** A failure from the native call is swallowed, the same
  posture `ToastService.present()` holds, so a call site fires and forgets it
  without a try/catch.
- **Toast outcomes play automatically.** `ToastService.present()` plays
  `success` or `error` from its `outcome`, so every toast in both apps carries
  its haptic and a call site that raises a toast adds none (issue [#1635]).
- **The Bite reaction plays `selection` on release, in place of `release`.**
  `LikesComponent` in `libs/bite-tribe-common/bite` fires it at the top of
  `onLikeSelected`, before the branch that decides direction, so liking,
  un-liking and switching reaction type each play it exactly once. It is not
  fired from the store's outcome: the reaction is optimistic, raises no toast
  and has no outcome haptic of its own, which is the frequent, low-stakes case
  `selection` exists for (issue [#1637]). The reaction options sit under
  `btPressable="release-off"`, so the shared listener plays `press` on
  touch-down and leaves the release to `selection` - one intent per tap (issue
  [#1747]). The chip that opens the options is an ordinary control and plays
  `press` and `release`.
  The chosen emoji pops on the same frame; [Implementation - Ionic Patterns](../implementation/ionic-patterns.md) owns how
  (issue [#1749]).
- **Destructive confirmations play `warning` on release, in place of
  `release`.** The four alerts that ask before a destructive action - delete
  Bite, unfollow on both the followers list and a profile, and block on a
  profile - give their confirming button a `handler` that fires it ([#1636]).
  The handler runs on the tap, where the earlier `didDismiss` hook ran only
  after the alert had animated away. Each alert carries
  `btPressable="release-off"`, so both its buttons play `press` on touch-down;
  the confirming one then plays `warning` and the cancelling one plays nothing,
  because a tap that commits nothing must not feel like one that does (issue
  [#1747]). No other call site uses `warning`.
- **Press and release play from one delegated listener (bite-tribe only).**
  `providePressFeedback` in `libs/bite-tribe/shell/src/lib/press-feedback.ts`,
  registered once in the bite-tribe `appConfig`, listens on the document for
  `pointerdown`, `pointerup`, `pointercancel` and `pointerleave` (capture,
  passive, never `preventDefault`). It resolves the surface with `closest()`:
  `ion-button`, `ion-fab-button`, `ion-chip`, `ion-tab-button`,
  `ion-back-button`, `ion-menu-button`, an `ion-alert`'s `.alert-button` and
  `[btPressable]` play `press` on touch-down and `release` on a touch-up
  inside; a tappable `ion-item` row plays `press` only. Under
  `btPressable="release-off"` - on the surface or an ancestor - a surface plays
  `press` only, because the call site plays a semantic intent on release in
  place of `release` (below); the value modifies the surfaces under it and does
  not make its own element pressable. On `pointerdown` the `bt-pressed` class is added and `press` is
  played in the same handler, so what is seen and what is felt start on the same
  frame. A surface inside `ion-content` waits until the finger has rested for
  50 ms (`SCROLL_INTENT_MS`) before doing either, because every scroll starts
  with a touch-down on whatever is under the thumb (issue [#1872]): a finger
  moving more than 3 px (`REST_JITTER_PX`) starts the wait over, and a scroll or
  swipe that declares itself plays nothing at all. A tap that lifts sooner plays
  only the `press` haptic: its click may start a page transition on that lift,
  so no press animation or second tick may be left to run behind it. The wait is
  short so that an ordinary tap is still down when it runs out and gives way
  under the finger. Surfaces outside it - toolbars, the tab
  bar - and an `ion-alert`'s buttons have nothing scrolling under them and press
  on touch-down. A cancel - `pointercancel`, which is also how the browser reports a
  scroll taking the gesture over, the pointer leaving the surface, a touch-up
  outside it, or the pointer travelling more than 10 px (`DRAG_CANCEL_PX`) -
  removes the class and plays nothing. The travel limit exists because a
  gesture Ionic handles itself, such as swiping a feed card's `ion-item-sliding`
  open or dragging the map drawer, fires no `pointercancel` (issue [#1765]). Disabled surfaces
  (`disabled`, `aria-disabled="true"`, `.button-disabled`, `.item-disabled`) and
  anything under `[btPressable="off"]` get neither. Two details are easy to get
  wrong:
  - **A row is tappable by property, not attribute.** Ionic does not reflect
    `ion-item`'s `button` to an attribute, and a bound `[routerLink]` leaves no
    attribute either, so `ion-item[button]` alone misses most rows. The listener
    also reads the `button` property and `href`, which Ionic's router-link
    directive sets on the item - the same test Ionic uses to render the row as a
    button or link.
  - **"Inside" is decided by coordinates.** Touch pointers are implicitly
    captured by the element they went down on, so the `pointerup` target is the
    surface even when the finger was lifted elsewhere. The listener compares the
    lift point with the surface's bounding box.

  `bite-tribe-business` and `bite-tribe-admin` do not register it (epic
  [#1740], issue [#1744]).

- **What the user sees is the pressed state, and it lives in CSS.** The
  listener also puts `bt-press-feedback` on the document element and, after a
  release inside a surface, `bt-released` on it for 300 ms. The styles behind
  those classes are owned by [Implementation - Ionic Patterns](../implementation/ionic-patterns.md#pressed-state)
  (issue [#1745]).

- **Star ratings play `tick`, once per star.** `star-rating`
  (`libs/common/ui/star-rating`) is the one continuous control in bite-tribe
  that Ionic does not already give haptics to. A finger going down on the row
  starts a drag: the stars follow it, and every change of the value they show -
  a tap that changes the rating, or the drag crossing into another star - plays
  `tick` once and pops that star on the same frame. Moving within one star plays
  nothing, a cancelled drag commits nothing, the rating commits once when the
  finger lifts, and a read-only rating plays nothing. A drag that jumps several
  stars between two pointer events plays one tick, not one per star skipped,
  because stacking ticks in one frame reads as a single buzz. The pop is a
  180 ms scale and is switched off under `prefers-reduced-motion: reduce`, as is
  the mouse-only hover enlargement (issue [#1748]). `ion-toggle`, `ion-segment`
  and `ion-picker` play Ionic's own selection haptics and are left alone.
- **Once per discrete event.** No call site plays an intent on every
  pointer-move frame, keystroke or scroll tick.
- **Switchable per device, in bite-tribe.** `HapticsService` reads one
  `Preferences` key, `haptics-enabled`, once at start-up and caches it; while it
  is off, every intent returns before reaching either plugin. An absent key
  means on, and only `'false'` turns it off, so every device that predates the
  switch keeps its haptics. A choice made before the start-up read settles wins
  over the stored value. The flag lives in this common library, but only the
  bite-tribe settings page offers a control for it - what that row does is owned
  by [UC - Configure Personal Settings](../use-cases/uc-configure-personal-settings.md) - so the other apps keep haptics on. It cannot
  reach Ionic's own component haptics (`ion-toggle`, `ion-segment`,
  `ion-picker`, pull-to-refresh), because those call `@capacitor/haptics`
  directly. Epic [#1633] relied on the OS setting alone; epic [#1740] added the
  switch once press and release played on almost every tap (issue [#1746]).
- **No permission, no store declaration.** Neither plugin needs a runtime
  permission, privacy nutrition label entry or store review declaration on
  either platform, and the setting above stays on the device and is never
  collected.

## Sound Rule

Sounds play through one service, `SoundsService` in `libs/common/sounds`, and
only as one of two named intents (epic [#1742], issue [#1843]). Each intent calls
the method of the same name on `BiteSounds`, a local Capacitor plugin in the
bite-tribe native wrappers built like `BiteHaptics`, which plays one of the two
files bundled by issue [#1842] through the platform's own UI-sound path. Where
the files come from and how loud they are is owned by
[Implementation - Store Listing Assets](../implementation/store-listing-assets.md#bundled-audio).

| Intent        | iOS file          | Android resource        | Reserved for        |
| ------------- | ----------------- | ----------------------- | ------------------- |
| `posted`      | `posted.caf`      | `raw/sound_posted`      | A Bite being posted |
| `celebration` | `celebration.caf` | `raw/sound_celebration` | A celebrated first  |

- **Not through the web layer.** Web Audio in the Android WebView plays on the
  media stream at media volume, which epic [#1742] rules out, so the service
  plays nothing off a native build and no call site plays audio from the web.
- **iOS: System Sound Services.** `BiteSoundsPlugin.swift`, next to
  `BiteHapticsPlugin.swift` and registered in `capacitorDidLoad()` of
  `BridgeViewController.swift`, creates one `SystemSoundID` per file with
  `AudioServicesCreateSystemSoundID` when it loads and plays it with
  `AudioServicesPlaySystemSound`. A system sound mixes with other audio, never
  takes the audio session and does not play while the ring/silent switch is on
  silent, so the plugin does not touch `AVAudioSession` at all. That is the
  behaviour of the `ambient` category without changing the app-wide session.
- **Android: the system stream.** `BiteSoundsPlugin.java`, next to
  `BiteHapticsPlugin.java` and registered in `MainActivity` before
  `super.onCreate`, loads both files into one `SoundPool` when it loads, with
  `AudioAttributes` `USAGE_ASSISTANCE_SONIFICATION` and
  `CONTENT_TYPE_SONIFICATION`, so they play on the system stream at system
  volume. It never requests audio focus, so the user's music keeps playing at
  its own volume.
- **Silent mode means silent.** On Android a sound plays only when
  `AudioManager.getRingerMode()` is `RINGER_MODE_NORMAL` and the interruption
  filter is `INTERRUPTION_FILTER_ALL`, so vibrate, silent and Do Not Disturb all
  mean no sound. On iOS the ring/silent switch does the same through System
  Sound Services.
- **No volume of its own.** Neither plugin sets a level beyond full scale of
  the system stream; the system volume and the files' own level are the only
  levels.
- **Switchable per device.** `SoundsService` reads one `Preferences` key,
  `sounds-enabled`, once at start-up and caches it in an `enabled` signal, with
  `setEnabled()`, exactly as `haptics-enabled` works above. Only `'false'`
  turns sounds off, so a fresh install has them on and the phone's silent mode
  is what keeps them quiet at the table. While it is off, no intent reaches the
  plugin. The user flips it from the `Sounds` row in settings, directly below
  `Haptic feedback` and shown on native builds only, through
  `SettingsDataAccessService.setSoundsEnabled()` (issue [#1844]); what the
  row offers is owned by
  [UC - Configure Personal Settings](../use-cases/uc-configure-personal-settings.md).
- **Never stacked.** A play that starts within `SOUND_LENGTH_MS` (300 ms, the
  longest a bundled file may be) of the last one that reached the plugin is
  dropped, so two moments landing together sound once. A play the setting or a
  native failure stopped does not hold the window.
- **No fallback, never rejects.** There is no `@capacitor/*` fallback: when
  `Capacitor.isPluginAvailable('BiteSounds')` is false the intent resolves
  silently, which is the safe default for sound. Any native failure is
  swallowed, and a file that cannot be loaded leaves its intent silent.
- **No passthrough.** The service exposes no `play(file)`, and no call site
  imports `BiteSounds` directly, so one intent keeps one meaning everywhere.
  `posted` is called from `confirmCreated` in `BiteService`
  (`libs/bite-tribe/bite/page`), next to the `bite-created-successfully`
  toast (issue [#1845]); `celebration` is called from `celebrate()` in
  `CelebrationService` (`libs/common/celebration`), so every celebrated moment
  plays it with its toast (issue [#1846]). See the Celebration Rule in
  [Implementation - Ionic Patterns](../implementation/ionic-patterns.md#celebration-rule).
- **A native change ships with a store build**, as for haptics.
- **No permission, no store declaration.** Playing bundled UI sounds needs no
  microphone or audio permission, no `UIBackgroundModes` audio entry, no
  manifest entry and no privacy nutrition label entry, and the setting stays on
  the device.

## Keyboard Resize Rule

`@capacitor/keyboard` runs with its defaults: no `Keyboard` block in either
`capacitor.config.ts`, so the resize mode is `native`. When the on-screen
keyboard opens, the plugin shrinks the web view to the space above it - but
only once the keyboard animation has run, so `keyboardDidShow` can arrive while
`window.innerHeight` is still the full screen. The `resize` event follows when
the frame changes.

Nothing scrolls a focused field into view inside a page. `getIonicConfig()`
turns Ionic's `scrollAssist` and `scrollPadding` off, and WebKit only scrolls
the document, never the `ion-content` scroller in its shadow root. On the iOS
simulator `scrollIntoView` on the field moved that scroller by one pixel.

- **Anything pinned to the bottom of a scroll area lands on the focused input.**
  `position: sticky; bottom: 0` or `fixed` follows the shrunken edge, which is
  where the input sits. The onboarding step navigation did exactly that on iOS
  (issue [#1883]).
- **A page with a bottom-pinned control takes it out of pinning while the
  keyboard is open**, and pins it again when the keyboard closes. Both plugins
  fire `keyboardWillShow` / `keyboardWillHide` on `window` before the keyboard
  animates; Ionic's `ion-app` relays the `Did` pair as `ionKeyboardDidShow` /
  `ionKeyboardDidHide`, which also fire in a browser through the visual
  viewport. Listen for both.
- **A page with a field low enough to end up under the keyboard scrolls it into
  view itself.** Measure how far the field overhangs the visible bottom and
  call `scrollByPoint` on its `ion-content` by that much, on `keyboardDidShow`,
  `ionKeyboardDidShow` and every `resize` while the keyboard is open. The calls
  made before the web view shrank find no overhang and do nothing.
  `OnboardingPage` is the reference for both rules.
- **The resize mode stays app-wide `native`.** Switching it to `none` or `body`
  would change the keyboard on every screen to fix one layout, and `none` puts
  the burden of keeping an input visible on each page instead.
- **Checking it.** A browser cannot open a keyboard: shrink the viewport to the
  space above the keyboard, scroll the field to the bottom edge and fire the
  `window` event. On the iOS simulator, switch the software keyboard on before
  tapping the field - a hardware keyboard hides it, and a field focused before
  the keyboard appeared gets no keyboard events. `console.log` does not reach
  the system log in a dev build, so read layout values from text written into
  the page.

## Social Share Hand-Off Rule

The share image composer of [UC - Share A Bite To Social Media](../use-cases/uc-share-a-bite-to-social-media.md) opens Instagram and
Facebook directly through `SocialShare`, a local Capacitor plugin in both
wrappers (issue [#1730]), behind the typed bridge in `libs/common/social-share`.
`@capacitor/share` only opens the system share sheet; it cannot write to the
Stories pasteboard on iOS or send a targeted intent on Android.

| Target          | iOS                                                                                                                             | Android                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Instagram Story | Pasteboard `com.instagram.sharedSticker.backgroundImage`, then `instagram-stories://share?source_application=<id>`              | `com.instagram.share.ADD_TO_STORY` to `com.instagram.android`, extra `source_application`                        |
| Facebook Story  | Pasteboard `com.facebook.sharedSticker.backgroundImage` and `com.facebook.sharedSticker.appID`, then `facebook-stories://share` | `com.facebook.stories.ADD_TO_STORY` to `com.facebook.katana`, extra `com.facebook.platform.extra.APPLICATION_ID` |
| Instagram Post  | Saved add-only with `PHPhotoLibrary`, then `instagram://library?LocalIdentifier=<id>`                                           | `ACTION_SEND` to `com.instagram.android`                                                                         |

- **The App ID is wrapper configuration.** Meta's public App ID - registered in
  issue [#1729], recorded in [Marketing - Social Media Channels](../marketing/social-media-channels.md) - is `MetaAppID` in the iOS
  `Info.plist` and the `meta_app_id` string resource on Android. The web layer
  never handles it. The App Secret and the client token are never in the
  repository, and no Meta SDK is installed (`UC-SBS` `R-28`).
- **The keys are Meta's documented ones, not the issue's shorthand.** Issue
  [#1730] names a `source_application` pasteboard key on iOS and a
  `com.facebook.platform.APP_ID` extra on Android. Meta's Stories documentation
  puts Instagram's App ID in the URL's `source_application` query and Facebook's
  in `com.facebook.sharedSticker.appID` on iOS and
  `com.facebook.platform.extra.APPLICATION_ID` on Android, so those are what the
  plugins send.
- **The pasteboard expires and stays local.** Each Stories item is written with
  `expirationDate` five minutes ahead and `localOnly` (`UC-SBS` `R-25`), so it neither
  outlives the hand-off nor reaches other devices through Universal Clipboard.
- **Add-only, always.** The iOS Instagram Post hand-off asks for
  `PHAccessLevel.addOnly` and takes the asset's local identifier from the
  creation request's placeholder, because add-only access can never look the
  asset up afterwards (`UC-SBS` `R-27`).
- **Explicit intents through the existing `FileProvider`.** Android shares the
  cache file through the wrapper's `${applicationId}.fileprovider`, which is
  `exported="false"`; every intent names its package and grants
  `FLAG_GRANT_READ_URI_PERMISSION` only (`UC-SBS` `R-26`). It starts the activity for a
  result because Instagram and Facebook identify the sender with
  `getCallingPackage()`, which is only set that way.
- **Detection needs a declaration on each platform.** `canShareTo` asks
  `canOpenURL` on iOS, which answers only for schemes in
  `LSApplicationQueriesSchemes` (`instagram`, `instagram-stories`,
  `facebook-stories`), and resolves the target's own intent on Android, which
  sees only the packages under `<queries>` (`com.instagram.android`,
  `com.facebook.katana`). A failed check reads as not installed, so the menu
  hides the entry rather than offering an app it cannot reach (`UC-SBS` `R-12`).
- **Registration.** Like `BiteHaptics` and `SaveImage`, it is registered by
  `BridgeViewController` on iOS and in `MainActivity` before `super.onCreate`
  on Android.

## iOS Scene Lifecycle Rule

**The iOS app runs under the UIScene lifecycle.** Capacitor 8.5 adopted it
because Xcode 27 requires it, and the app adopted it with Capacitor 8.6
([#2438]).

- `SceneDelegate.swift` creates the window and its root
  `BridgeViewController` in code. `Main.storyboard` is no longer named in
  `Info.plist`, whose `UIApplicationSceneManifest` declares one scene and no
  `UISceneStoryboardFile`, so iOS does not build a second, unused bridge
  controller on launch.
- URL opens and universal links arrive in `SceneDelegate` and are forwarded to
  `SceneDelegateProxy`, which keeps the App plugin's `appUrlOpen` and
  `getLaunchUrl()` working. Custom handling for either goes there, never into
  `AppDelegate`, where iOS no longer calls `application(_:open:options:)` or
  `application(_:continue:restorationHandler:)`.
- `AppDelegate` keeps launch (App Check provider and `FirebaseApp.configure()`)
  and the remote-notification callbacks, which iOS still delivers to it.
- iOS no longer calls the AppDelegate's foreground and background methods.
  Code that reacts to them observes the `UIScene` notifications instead; the
  JS `pause` and `resume` events already follow the scene.

## Background Location Plugin Rule

Background location goes through `@capgo/background-geolocation`, pinned at
`8.6.5` (issue [#2347]). It was chosen over
`@capacitor-community/background-geolocation`, whose 1.3 line still installs
on Capacitor 8 but whose 2.0 needs Capacitor 9, because it reads and asks for
background access on its own (`checkPermissions` tells Always from While Using
on iOS and reports `ACCESS_BACKGROUND_LOCATION` on Android), which the rule
"refusing Always leaves foreground sharing working" depends on. Neither plugin
puts an action on its Android notification.

- **Stop on the notification** comes from `VendorSharingNotificationPlugin.java`
  in the Android wrapper. It posts the plugin's notification again under the
  plugin's own id (`28351`) and channel, with Stop added, which Android treats
  as an update of the foreground service's notification; Stop reaches the web
  layer as `stopRequested`. The id and channel are read from the plugin's
  source, so a plugin bump that changes them leaves the notification without
  Stop: check them on every bump.
- **Geofencing is not used.** The plugin's geofence receivers are removed in
  the app's `AndroidManifest.xml` with `tools:node="remove"`.
  `RECEIVE_BOOT_COMPLETED`, which the plugin also declares, stays: WorkManager
  declares it as well and reschedules its work with it after a reboot.
- **The channel name** is the app string
  `capacitor_background_geolocation_notification_channel_name`, translated in
  the wrapper's `values-*` folders; the notification's own words and Stop come
  from Transloco.
- **iOS JavaScript in the background.** The reports are written by the web
  layer, so they reach Firestore with the screen locked only while iOS keeps
  the web view's JavaScript running beside the location updates. That is still
  to be shown on a device. If it is not so, the plugin's native delivery (`url`
  and `headers` on `start`) is the way to write without JavaScript, which needs
  an authenticated HTTPS endpoint that does not exist yet.

## Web Plugin Loading Rule

On the web, Capacitor builds a plugin's JavaScript implementation on its first call and does not share that load. Every call that arrives while the first load is still in flight gets **an instance of its own**, and later calls go to whichever instance was built last. A plugin that keeps state on its web instance splits that state across instances.

`@capacitor-firebase/firestore` is such a plugin. It numbers snapshot listeners per instance and keeps their unsubscribe functions in a per-instance map. Signing in starts several listeners at once, so they all came back as id `"1"`, each on a different instance. `removeSnapshotListener` reaches only the last instance, so it removed whichever listener that instance held. The store's single profile snapshot then kept listening for the rest of the session, and the first-country celebration's listener could be the one that went quiet. Which one it hit depended on which registration resolved first, so the failure was intermittent. See issue [#1835].

**Load a stateful web plugin with one awaited call before anything uses it concurrently.** `preloadFirestoreWebPlugin` in `libs/common/ta-firestore` does this for Firestore. It runs in the startup initializer before `authService.initialize()`, and calls `removeSnapshotListener` with an id nothing holds: that loads the implementation and changes nothing. Native platforms go through the bridge, never build a web instance, and skip it.

A plugin whose web implementation holds no state across calls is unaffected. A new one that does, such as listener or watch bookkeeping, gets the same preload. `preload-firestore-web-plugin.spec.ts` reproduces the race against the real `@capacitor/core`, so a Capacitor upgrade that fixes the loader shows up there as a failing test.

## Code Anchors

```text
apps/bite-tribe-ios/capacitor.config.ts
apps/bite-tribe-android/capacitor.config.ts
apps/bite-tribe-ios/assets
apps/bite-tribe/src/manifest.webmanifest
apps/bite-tribe/src/index.html
apps/bite-tribe-ios/package.json
apps/bite-tribe-android/package.json
libs/bite-tribe/shell/src/lib/service-worker.ts
libs/bite-tribe/shell/src/lib/press-feedback.ts
libs/common/geolocation
libs/bite-tribe/vendor-sharing
apps/bite-tribe-android/android/app/src/main/java/com/bitetribe/app/VendorSharingNotificationPlugin.java
libs/common/haptics
libs/common/ui/star-rating
apps/bite-tribe-android/android/app/src/main/java/com/bitetribe/app/BiteHapticsPlugin.java
apps/bite-tribe-ios/ios/App/App/BiteHapticsPlugin.swift
apps/bite-tribe-ios/ios/App/App/BridgeViewController.swift
libs/common/sounds
apps/bite-tribe-android/android/app/src/main/java/com/bitetribe/app/BiteSoundsPlugin.java
apps/bite-tribe-ios/ios/App/App/BiteSoundsPlugin.swift
libs/common/social-share
apps/bite-tribe-android/android/app/src/main/java/com/bitetribe/app/SocialSharePlugin.java
apps/bite-tribe-ios/ios/App/App/SocialSharePlugin.swift
libs/common/toast/src/lib/toast.service.ts
libs/bite-tribe-common/bite/src/lib/bite.component.ts
libs/bite-tribe-common/bite/src/lib/likes/likes.component.ts
libs/bite-tribe/followers/page/src/lib/components/followers-list/followers-list.component.ts
libs/bite-tribe/profile/page/src/lib/components/profile-page/profile.component.ts
libs/common/push-notifications
libs/bite-tribe/onboarding/page/src/lib/components/onboarding-page
libs/common/networkstatus/feature
libs/common/image-compression
libs/common/ta-firestore/src/lib/preload-firestore-web-plugin.ts
```

## Current Limitations

- Native plugin changes must be reflected consistently in root and wrapper package files.
- Android and iOS generated files should be treated as sync output, not hand-maintained source of truth.
- `@capawesome/capacitor-file-picker` is held at `8.0.2` and cannot be upgraded without losing the Android gallery photo position. See the Gallery Picker Version Pin above.
- A patch release of a native plugin can change which OS intent is fired, and therefore what the app is handed, without saying so. Read the Android or iOS diff of a native plugin bump, not just its version number.

[#850]: https://github.com/muhammedgaygisiz/travellers-apps/issues/850
[#893]: https://github.com/muhammedgaygisiz/travellers-apps/issues/893
[#1023]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1023
[#1067]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1067
[#1183]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1183
[#1184]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1184
[#1203]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1203
[#1263]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1263
[#1386]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1386
[#1394]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1394
[#1409]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1409
[#1412]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1412
[#1414]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1414
[#1633]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1633
[#1634]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1634
[#1635]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1635
[#1636]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1636
[#1637]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1637
[#1729]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1729
[#1730]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1730
[#1740]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1740
[#1742]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1742
[#1743]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1743
[#1744]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1744
[#1745]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1745
[#1746]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1746
[#1747]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1747
[#1748]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1748
[#1749]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1749
[#1765]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1765
[#1835]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1835
[#1842]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1842
[#1843]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1843
[#1844]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1844
[#1845]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1845
[#1846]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1846
[#1872]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1872
[#1883]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1883
[#1904]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1904
[#2135]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2135
[#2345]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2345
[#2347]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2347
[#2438]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2438
