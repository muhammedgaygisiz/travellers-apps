# Implementation - Store Release Steps

## Purpose

Store release steps records how a release reaches TestFlight, the App Store and
Google Play.

The build-and-upload half runs in CI. `.github/workflows/native-release.yml`,
under [issue #1181][#1181], builds and signs both artifacts from the release tag,
uploads the `.ipa` to TestFlight and leaves the `.aab` as a draft on Play Open
Testing. Every release since build 98 has gone this way. See
[Implementation - Release And Build Workflow](release-and-build-workflow.md) for
the jobs and their secrets.

The console halves below - App Store Connect and the Play Console - are manual.
CI produces, signs and uploads the artifact; a person still decides what to
submit.

The workstation sections, iOS archive and Android signed bundle, are the
fallback for a release CI cannot build. Their entry condition below applies only
to that path.

[Release Workflow](../overview/release-workflow.md) owns the surrounding order. This page owns the console
details that page deliberately does not repeat.

## Entry Condition

Do not start until the release branch exists, the production web bundle has
passed its debug-token check, and both Capacitor syncs have run:

```bash
NX_APP_BITE_TRIBE_APP_CHECK_ENFORCED=true npx nx build bite-tribe --configuration=production
npm run cap:sync:ios
npx nx run bite-tribe-android:sync
```

The native wrappers bundle `dist/apps/bite-tribe`, so an unsynced wrapper ships
the previous build's web assets without any visible error.

### UTF-8 Requirement For The iOS Sync

`npm run cap:sync:ios` exists for one reason: it pins `LANG` and `LC_ALL` to
`en_US.UTF-8` before handing off to `nx run bite-tribe-ios:sync`.

CocoaPods refuses to run under a non-UTF-8 locale. With `LANG` unset the shell
falls back to `C`, and `pod install` dies inside the sync with

```text
Unicode Normalization not appropriate for ASCII-8BIT (Encoding::CompatibilityError)
```

which reads like a CocoaPods bug rather than a missing environment variable.

This is invisible from a normal Terminal session, because an interactive macOS
shell already exports a UTF-8 `LANG`. It appears in exactly the places that do
not: non-interactive shells, agent-driven runs, and CI. It is the same class of
problem as the JDK requirement below — an environment prerequisite that is
silently satisfied when a human runs the command by hand.

`nx run bite-tribe-ios:sync` still works when the shell already has a UTF-8
locale. Prefer the npm script so it works either way.

## iOS - Archive And Upload

1. `npx nx run bite-tribe-ios:open` opens the wrapper in Xcode.
2. **Product → Clean Build Folder**.
3. Set the run destination in the toolbar to **Any iOS Device (arm64)**. An
   attached device or a simulator destination cannot be archived for the store.
4. **Product → Archive** and wait for the archive build to finish.
5. The Archives window opens. Confirm the selected archive shows the expected
   `<version> (<build number>)`, for example `1.0.1 (92)`.
6. **Distribute App → App Store Connect → Distribute**.
7. Wait for `Upload for App Store Connect` to complete, then **Done**.

While the upload runs, start the Android build; the two are independent.

## Android - Signed Bundle

```bash
npm run release:android
```

The signed bundle lands at:

```text
apps/bite-tribe-android/android/app/build/outputs/bundle/release/app-release.aab
```

Gradle signs it directly, so the Android Studio wizard is no longer part of a
release.

`tools/build-android-release.mjs` does three things the raw Gradle target does
not:

1. Resolves a usable JDK, so no `JAVA_HOME` export is needed.
2. Fails when the bundle is unsigned, which is otherwise a silent outcome.
3. Fails when the bundle is signed with the wrong key, before it can be
   uploaded and rejected by Play.

It exits non-zero on any of those, so it is safe to chain.

`npx nx run bite-tribe-android:bundle` remains available as the bare Gradle
target, but it performs none of those checks — prefer the npm script.

### JDK Requirement

Gradle does not accept a JDK newer than 24. A shell whose default is newer — a
Homebrew JDK 25, for example — fails during configuration with
`Unsupported class file major version`. The npm script handles this by searching
`JAVA_HOME`, then the JDK bundled with Android Studio, then any JDK 21 or 17 the
system reports, and it names the problem if none is usable.

Android Studio's own build always used its bundled JDK, which is why the wizard
never hit this.

### Signing Configuration

`apps/bite-tribe-android/android/app/build.gradle` resolves the release signing
config from `apps/bite-tribe-android/android/keystore.properties`, falling back
to environment variables so CI can sign without a file on disk:

| Property        | Environment variable          |
| --------------- | ----------------------------- |
| `storeFile`     | `BITETRIBE_KEYSTORE_FILE`     |
| `storePassword` | `BITETRIBE_KEYSTORE_PASSWORD` |
| `keyAlias`      | `BITETRIBE_KEY_ALIAS`         |
| `keyPassword`   | `BITETRIBE_KEY_PASSWORD`      |

The file is four lines:

```properties
storeFile=/absolute/path/to/bitetribe.jks
storePassword=
keyAlias=First Key
keyPassword=
```

Rules:

- `keystore.properties`, `*.jks`, and `*.keystore` are gitignored. The signing
  key and its passwords must never reach the repository.
- **Do not quote any value.** This is a Java properties file, not a shell
  script: a value runs to the end of the line, so spaces are already preserved.
  Writing `keyAlias="First Key"` makes the alias literally contain the quote
  characters, and signing then fails with a misleading `No key with alias`. A
  literal backslash in a path must be doubled; forward slashes need nothing.
- Capacitor sync does not regenerate `app/build.gradle`, so the signing block
  survives `nx run bite-tribe-android:sync`.
- When neither the file nor the environment variables are present, the release
  build stays **unsigned** rather than failing. That keeps debug work and
  contributors without the key unblocked, but it makes an unsigned bundle a
  silent outcome. `npm run release:android` closes that gap by refusing to
  finish on an unsigned or wrong-key bundle. Verifying by hand:

```bash
jarsigner -verify apps/bite-tribe-android/android/app/build/outputs/bundle/release/app-release.aab
```

`jar verified.` is the expected output. The accompanying PKIX
`unable to find valid certification path` warning is normal and not a problem:
Android upload keys are self-signed, so there is no CA chain to build.

Confirm it is the right key, not merely a key. The upload certificate is:

```text
Owner:  C=CH, ST=Berne, L=Berne, CN=Muhammed Veysel Gaygisiz
SHA256: 34:67:17:77:36:90:77:DD:04:C6:90:9B:D9:22:C2:F8:F6:99:FC:02:D4:28:07:08:12:2C:59:46:50:45:27:AF
Valid:  29 Dec 2025 to 23 Dec 2050
```

```bash
keytool -printcert -jarfile apps/bite-tribe-android/android/app/build/outputs/bundle/release/app-release.aab
```

A different fingerprint means the wrong keystore was used and Play will reject
the upload. The same value appears in the Play Console under
**App signing → Upload key certificate** — not the _App signing key
certificate_ shown beside it, which is Google's own key. BiteTribe is enrolled
in Play App Signing, so this keystore is the upload key only, and Google can
reset it if it is ever lost.

### Android Studio Fallback

Only needed when Gradle signing is unavailable, for example on a machine that
has the key in Android Studio's password store but not in
`keystore.properties`:

1. `npx nx run bite-tribe-android:open`.
2. **Build → Generate Signed App Bundle or APK…** → **Android App Bundle** →
   **Next**.
3. Confirm the key store path, passwords, and alias → **Next**.
4. Select the **release** variant → **Create**, then use the **locate** link in
   the notification to find the `.aab`.

The signing key is a workstation credential either way. It is not in the
repository, and the release cannot be produced on a machine that does not hold
it.

## Store Build Notes

Both stores receive the same text, generated from the changelog produced by
`npm run increment-build-number-and-generate-changelog`.

- Source range: from `### Features` up to, but not including, `### Chores`.
- Summarize that range into user-facing build notes.
- Keep the summary at or under **230 characters** so it fits both the App Store
  Connect _What to Test_ field and the Play Console release-notes field without
  a second edit.

The wider range — `### Features` through the end of `### Chores` — is used for
the GitHub release body, not for store notes. See [Release Workflow](../overview/release-workflow.md).

## App Store Connect - TestFlight

1. Open App Store Connect and sign in. The `App upload complete` dialog in Xcode
   links straight there.
2. **Apps → BiteTribe → TestFlight**.
3. Wait until the new build finishes processing.
4. Hover the build row's **GROUPS** cell and click the **+** that appears.
5. Select **External Groups → External Testers**.
6. Paste the store build notes into the **What to Test** modal.
7. **Submit for Review**. External TestFlight distribution is gated on Apple's
   beta app review; internal testers already have the build.

### Encryption Compliance Rule

The build row must **not** show **Missing Compliance**.
`apps/bite-tribe-ios/ios/App/App/Info.plist` declares:

```xml
<key>ITSAppUsesNonExemptEncryption</key>
<false/>
```

That answers the export-compliance question at build time, so App Store Connect
stops asking per build. It declares that BiteTribe uses no non-exempt
encryption, which matches the code: there is no cryptography dependency in the
workspace and no proprietary crypto in the wrapper. All encryption is HTTPS/TLS
through the operating system and the Firebase SDKs.

Capacitor sync does not regenerate `Info.plist`, so the declaration survives
every `nx run bite-tribe-ios:sync`.

Before build 93 this was answered by hand for every upload — _App Encryption
Documentation_ → standard encryption algorithms → France **No** → Save. If the
prompt ever reappears, the key has been lost from `Info.plist`; restore it
rather than answering the modal again.

Two consequences to keep in mind:

- Apple no longer asks the France question, but France's own encryption rules
  are not waived by the plist. Revisit before distributing there;
  [Current State - Release State](../current-state/release-state.md) carries that as a launch checklist item.
- The declaration is an export-compliance statement, not a build setting. If
  BiteTribe ever adds its own cryptography, this key has to be re-evaluated —
  the non-exempt path needs `true` plus an `ITSEncryptionExportComplianceCode`.

## Google Play Console - Open Testing

1. Open the Play Console app dashboard in a new tab, keeping App Store Connect
   open.
2. **Test and release → Testing → Open testing**.
3. CI has already uploaded the bundle and left a **Draft** release named after
   the marketing version. Choose **Edit release** on it. Only when the upload
   was skipped: **Create new release** and upload the `.aab` by hand.
4. Confirm the bundle is `<build> (<version>)`, for example `102 (1.3.0)`.
5. In **Release notes**, replace **every** placeholder block with the store
   build notes for that locale. Leave the tags themselves intact.
6. **Next**, then **Save**.
7. On the `Go to Publishing overview?` dialog, choose **Go to overview**.
8. Confirm the new release appears in the Changes list, then
   **Submit N changes for review**.
9. Confirm the `Send changes for review?` modal with **Send changes for
   review**.

Play Open Testing releases are not live for testers until Google's review
completes, in the same way TestFlight external distribution waits on Apple.

## Google Play Console - Promoting To Production

Executed for the first time on 31 August 2026, promoting build 96 for the soft
launch. Promotion reuses the bundle already on Open Testing; nothing is
rebuilt or re-uploaded.

**Promote release** is offered only for a release already sent or live. To send
a new build to Open Testing and Production in one submission, which is how
every release since build 99 has gone: **Production → Create new release → Add
from library**, tick the build, paste the same notes, **Next**, **Save**. Both
releases then appear in Publishing overview, and one **Submit 2 changes for
review** sends them together. Production rollout defaults to 100% in every
country the track already targets. The numbered steps below are the promotion
path, for a build that is already on Open Testing.

1. **Test and release → Testing → Open testing**.
2. On the release, **Promote release → Production**.
3. The form arrives pre-filled with the bundle, the release name and the
   release notes. Confirm it reads `Release notes provided for 11 of 11
languages` before continuing - the placeholder trap above applies here too.
4. **Next**, to _Preview and confirm_.
5. A first production release fails here with `No countries or regions have
been selected for this track`. Follow **Add countries / regions**, select
   the scope, and **Save**. The country list is per track: Open Testing's 12
   countries do not carry over.
6. **Return to the draft release and save it.** This is the step that is easy
   to miss. Saving the countries stages only the countries; the release itself
   is still a draft and does not appear in Publishing overview. Go back to
   **Production → Releases**, reopen the draft, **Next**, **Save**.
7. In **Publishing overview**, confirm the release is listed alongside the
   country changes before submitting. Submitting without it would open the
   territories with no production build behind them.
8. **Submit N changes for review** and confirm.

One warning appears on every promotion and does not block it: no native debug
symbols. It is accepted, because the only native libraries are stripped AndroidX
prebuilts; see
[R8 And The Crash Mapping](release-and-build-workflow.md#r8-and-the-crash-mapping).
Since [issue #1449][#1449] the bundle carries its own R8 mapping, so the deobfuscation
warning that earlier builds raised no longer appears.

### Release Notes Are One Block Per Locale

Play pre-fills the release-notes field with one block per listing locale, and
the listing is localized: `en-US`, `am`, `ar`, `de-DE`, `es-ES`, `fr-FR`, `id`,
`it-IT`, `ja-JP`, `ko-KR`, `pt-BR`, `th`, `tr-TR`, `zh-CN`.

**A block left unedited is published verbatim.** Testers in that language see
`Enter or paste your release notes for de-DE here`. This step used to say to
replace the text "between the existing `<en-US>` tags", which was written when
both listings were English-only, and following it literally would have shipped
placeholder text to ten locales. Caught during the build 96 release, before
submission.

Rules:

- Translate the notes rather than repeating the English. A language is not
  finished until it is actually in that language, which is the standard
  [Implementation - Store Listing Translations](store-listing-translations.md) already holds the listing to.
- Play allows 500 characters per locale, which is looser than the 230-character
  summary the notes are written to, so a translation that runs longer than the
  English is fine. French is reliably the longest.
- Cross-check terminology against [Implementation - Store Listing Translations](store-listing-translations.md),
  which carries the ten-locale listing copy, rather than translating each
  release from scratch.
- App Store Connect's **What to Test** takes a single box, so the English note
  is written to serve both stores. Keep it free of platform-specific phrasing
  for that reason: an Android permission fix listed in a TestFlight note is
  noise to an iOS tester.

## Rules

- Produce both artifacts from the same synced working tree. A wrapper synced
  between the iOS archive and the Android bundle produces two artifacts that do
  not correspond to the same web build.
- Confirm the version and build number in the Xcode Archives window before
  distributing. The Organizer is the last point where a stale build number is
  cheap to catch.
- Record the source commit for every uploaded artifact. Neither store exposes
  it, and [Current State - Release Candidate Test Charter](../current-state/release-candidate-test-charter.md) needs it to bind a
  test run to code.
- Do not archive from a simulator or device destination, and do not upload a
  debug-variant Android bundle.

## Related Pages

- [Release Workflow](../overview/release-workflow.md)
- [Implementation - Release And Build Workflow](release-and-build-workflow.md)
- [Architecture - Capacitor](../architecture/capacitor.md)
- [Current State - Release Candidate Test Charter](../current-state/release-candidate-test-charter.md)
- [Current State - Release State](../current-state/release-state.md)

[#1181]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1181
[#1449]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1449
