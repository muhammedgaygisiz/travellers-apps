# Implementation - Store Declarations

## Purpose

Store declarations owns what BiteTribe has told Apple and Google **about** the
app, as opposed to what it shows in the listing: the app-content declarations,
the privacy nutrition labels, the age rating, the data-collection and deletion
answers, and the Digital Services Act trader status.

[Implementation - Store Listing Assets](store-listing-assets.md) owns the listing itself — identity,
copy, screenshots and the per-slot state of both consoles.
[Implementation - Store Release Steps](store-release-steps.md) owns the console procedure.

## Why It Exists

Store declarations should help answer:

> What did we tell the stores this app does, and does the codebase still back it?

These answers have their own clock. A declaration goes stale when the app's data
practices change or when a store's own rules change, not when a release ships —
and a wrong one is a removal risk rather than a cosmetic defect. The age rating
was over-declared on three counts the codebase does not support, and that is
recorded below rather than silently corrected.

## Declarations

Play's ten app-content declarations are all complete. **Apple's are complete
too**: the nutrition labels were published on 21 August 2026 and the age-rating
questionnaire was corrected and saved on 30 August 2026. This paragraph read
"Apple's equivalents are not started" until then, while the subsection directly
below it recorded the labels as published - a contradiction inside one page, and
the reason a reader trusting the summary would have re-done finished work.

| Declaration      | Value                                                                                                            |
| ---------------- | ---------------------------------------------------------------------------------------------------------------- |
| Privacy policy   | `https://bite-tribe.web.app/privacy`                                                                             |
| Account deletion | `https://bite-tribe.web.app/account-deletion`                                                                    |
| Content rating   | 12+ / Teen                                                                                                       |
| Target age group | 18 and over - now the outlier, see below                                                                         |
| Ads              | none in this build                                                                                               |
| Data shared      | none                                                                                                             |
| Data collected   | name, email, user IDs, other info (pronouns), precise location, photos, crash logs, app interactions, device IDs |
| Account creation | username and password, and OAuth                                                                                 |
| Security         | encrypted in transit                                                                                             |

The Apple nutrition labels are answered from this same list, so the two stores
describe one set of data flows. Revisit both when the AdMob epic
[epic-1123][#1123] lands, since `Ads` becomes true at that point.

### The Age Rating Was Over-Declared

Corrected on 30 August 2026, from **18+ to 13+**, after reading the questionnaire
against the codebase rather than against itself.

| Rating surface     | Before                          | After                             |
| ------------------ | ------------------------------- | --------------------------------- |
| Main rating        | 18+, 173 countries or regions   | **13+**, 171 countries or regions |
| Second tier        | -                               | 16+, 2 countries or regions       |
| Brazil             | A16                             | A16                               |
| Korea              | 19+                             | **15+**                           |
| Pre-iOS-26 devices | 17+ global, regional exceptions | **12+** global                    |

Five answers changed. Two were new questions Apple added and nobody had answered,
which is what blocked submission; three were pre-existing and wrong.

| Answer                         | Was      | Now            | Evidence                                                                                                                                                                             |
| ------------------------------ | -------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Social Media                   | blank    | **Yes**        | A discovery feed that spreads user Bites to many users is exactly Apple's definition. Unanswered questions block `Next`, so this was the actual submission blocker                   |
| Social Media Disabled Under 13 | blank    | **No**         | The app calls no Declared Age Range API and does no age assurance, so under-13 users are not handled specially. Answering yes would have been a claim about code that does not exist |
| Advertising                    | Yes      | **No**         | No AdMob dependency in `package.json`, no ad code in `libs/` or `apps/`, and the Declarations table above already says `Ads: none in this build`                                     |
| Messaging and Chat             | Yes      | **No**         | No messaging route exists. The only conversation surface is the review thread under a Bite, which is public user-generated content and is already declared separately                |
| Alcohol, Tobacco, or Drug Use  | Frequent | **Infrequent** | **This was the 18+ driver.** Correcting Advertising and Messaging alone left the calculated rating at 18+; only this moved it                                                        |

The alcohol answer is the judgement call, so it is worth stating the reasoning
rather than just the result. References do exist - restaurant menus list drinks
and a Bite can be of a beer - but Apple defines Frequent as content users
_regularly_ encounter, and a dish-photo feed is not that. Infrequent, "users
will rarely encounter this content", is the honest reading. It is also what Play
concluded independently: Play rates the same product 12+ / Teen.

Availability improved as a side effect. The restricted-countries warning went
from Afghanistan and Morocco, **plus** Iraq, Libya, Maldives, Saudi Arabia and
the United Arab Emirates if the category is Entertainment, Lifestyle or Games,
**plus** Brazil if the category is Games, down to Afghanistan and Morocco alone.

**The lesson is that a declaration is a claim about the code and should be
checked against it.** Three of these had been sitting in the console asserting
features the app has never had, and the cost was not abstract: 18+ on a
restaurant-discovery app is a reach penalty on every store surface that filters
by age.

**One inconsistency is left, and it now points the other way.** Play's
`Target age group` is still declared as 18 and over, which was presumably set to
match the old Apple 18+. With Apple at 13+ and Play's own content rating at
12+ / Teen, that Play answer is the odd one out and should be revisited in the
console.

### Apple Nutrition Labels

Completed and **published** on 21 August 2026, and extended on 15 December 2026 with
the three dietary types and the second purpose of Product Interaction. Twelve data types, every one
**linked to the user's identity** and **none used for tracking**, with the Play
equivalent alongside. Pronouns get a row of their own only because Play splits
them out; on Apple they are the same `Other User Content` type:

| Apple category | Type                          | Purpose                                    | Play equivalent                |
| -------------- | ----------------------------- | ------------------------------------------ | ------------------------------ |
| Contact Info   | Name                          | App Functionality                          | Name                           |
| Contact Info   | Email Address                 | App Functionality                          | Email address                  |
| Location       | Precise Location \*           | App Functionality                          | Precise location \*            |
| User Content   | Photos or Videos              | App Functionality                          | Photos                         |
| User Content   | Other User Content            | App Functionality                          | –                              |
| User Content   | Other User Content (pronouns) | App Functionality                          | Other info                     |
| Identifiers    | User ID                       | Analytics, App Functionality               | User IDs                       |
| Identifiers    | Device ID                     | App Functionality                          | Device or other IDs            |
| Usage Data     | Product Interaction           | Analytics, App Functionality               | App interactions               |
| Diagnostics    | Crash Data                    | Analytics                                  | Crash logs                     |
| Health         | Health                        | App Functionality, Product Personalization | Health info                    |
| Sensitive Info | Sensitive Info                | App Functionality, Product Personalization | Political or religious beliefs |
| Other Data     | Other Data Types              | App Functionality, Product Personalization | Other info                     |

App Store Connect keeps the linked answer per purpose. A purpose added to an existing type
is published as **not linked**, although the dialog shows `Yes`, unless `Yes` is clicked
again. After publishing, check that the Product Page Preview has no "Data Not Linked to
You" block. There is no draft: the last button of each dialog publishes at once.

\* Also collected in the background while an owner shares a mobile vendor's position with
"Keep sharing in the background" on ([#2347]). Neither form has a background question, so
the row's answers stay; the background use is declared to Apple in the review notes and to
Play in its location-permissions form. See below.

Three answers that needed evidence rather than assumption:

- **Linked to identity — yes, for everything.**
  `setupAnalyticsAndCrashlytics` in
  `libs/common/ta-firestore/src/lib/auth.service.ts` calls
  `FirebaseAnalytics.setUserId` and `FirebaseCrashlytics.setUserId` with the
  Firebase `uid`. Analytics and crash data would otherwise have been declared
  unlinked, which is the common default and would have been wrong here.
- **Tracking — no, for everything.** No AdMob, no ATT usage, and no
  `NSUserTrackingUsageDescription` in `Info.plist`. Revisit with
  [epic-1123][#1123]: requesting the IDFA forces Device ID to be declared as used
  for tracking.
- **Search History — not declared.** `search_performed` in
  [Implementation - Analytics Events](analytics-events.md) carries no parameters, so the query text
  never leaves the device as analytics.

`Other User Content` has no Play counterpart because Play's taxonomy has no
generic user-generated-content type beyond photos, messages and files. Bites
carry review text, ratings, prices and place names, which Apple expects under
that heading. The divergence is a taxonomy difference, not an inconsistency.

Pronouns, an optional free-text profile field since [#1826], need no new Apple
type: they are text the user writes and publishes on their own profile, used for
app functionality only, which is `Other User Content`, so the nutrition label is
unchanged. Play has no such catch-all, and its `Personal info - Other info` type
names gender identity among its examples, so the Play Data safety form declares
pronouns as `Other info` - the second `Other User Content` row above. Saved and
sent for Google's review on 14 November 2026 ([#1864]):

- **Collected:** yes. **Shared:** no; the value never leaves BiteTribe's own
  Firebase project.
- **Processed ephemerally:** no; it is stored on `/users/{uid}`.
- **Required or optional:** optional, shown as optional on the listing.
- **Purpose:** App functionality only. Not Analytics, since no event carries the
  value, and not Personalization or Advertising.

The privacy policy lists pronouns among the account data it collects.

`Purchases` is left undeclared on both stores: paid BiteTrails are
[epic-1125][#1125] and are not in the shipped build.

The Privacy Policy URL on the App Privacy page is set to the same
`https://bite-tribe.web.app/privacy` that Play carries.

`Diagnostics` is deliberately not declared alongside `Crash logs`. The workspace
ships `@capacitor-firebase/crashlytics` and no Performance Monitoring SDK, so
crash logs cover what is actually collected.

### Name Was Missing

Corrected on 21 August 2026 and submitted for Google's review. `Name` was
undeclared while the app collects a display name — `claimDisplayName`,
`/users/{uid}.displayName`, shown publicly on profiles and Bites — and takes one
from Google or Apple sign-in.

Declared as collected, not shared, not ephemeral, **optional**, for app
functionality and account management. Optional because the display-name control
in the onboarding identity step carries no `Validators.required`, so a user can
finish onboarding without one.

An under-declaration is the direction that carries policy risk: the app was
collecting a data type the store listing did not name.

### Account Creation Is Correctly Declared

Play's account-creation question has six options, and both `Username and
password` and `OAuth` are selected. That matches the code — `signInWithGoogle`
and `signInWithApple` in `libs/common/ta-firestore/src/lib/auth.service.ts`, with
buttons on the login page — and it matches the privacy policy, which names
Google and Apple sign-in.

Verified against the prod Firebase project rather than the code alone: all three
providers are enabled, and real accounts exist with Google and with Apple
provider links, including an Apple private-relay address.

Recorded because the option list runs past the fold in the console, and reading
only the visible rows makes it look as though the app declares
password-only sign-in.

### Data Deletion Is Two Questions

The summary row collapses two answers, which makes the second look stale:

- Account deletion — provided, with the URL above.
- "Do you provide a way for users to request that some or all of their data is
  deleted, **without requiring them to delete their account**?" — answered No.

The second answer is currently accurate, but only because no page backs it.
Users can already delete individual Bites, delete bucket lists, and remove Bites
from bucket lists without touching their account, which would justify a Yes.
Selecting Yes makes a **Delete data URL** mandatory, and Google requires that
page to name the app, spell out the steps to request deletion, and list which
data is deleted or kept with any retention period.

Publishing such a page — `/account-deletion` is the template — is what turns
this answer into a Yes. Until then, leaving it at No is the honest answer.

Both public URLs render, but a cold load of the privacy policy can hit the App
Check gate and show the security-check screen first. A store reviewer opening
that link from a fresh browser can see it, which makes it a review risk rather
than a cosmetic one.

### Saving A Share Image Changes No Declaration

Save image in the share image composer of [UC - Share A Bite To Social Media](../use-cases/uc-share-a-bite-to-social-media.md) (issue [#1732])
puts an image the user composed on their device into their own photos. Nothing
leaves the device, so neither the nutrition labels nor Play's Data safety form
change. It does add two platform entries, both write-only:

- **iOS:** `NSPhotoLibraryAddUsageDescription`, localized in every
  `InfoPlist.strings`. The plugin asks for add-only access
  (`PHAccessLevel.addOnly`), so the app can never read the library through it.
  This is separate from the existing `NSPhotoLibraryUsageDescription`, which
  belongs to choosing a Bite photo.
- **Android:** `WRITE_EXTERNAL_STORAGE`, limited by `android:maxSdkVersion="28"`
  to Android 7 to 9. From Android 10 the image goes into `MediaStore`, which
  needs no permission. Play's photo and video permissions policy concerns reading
  media (`READ_MEDIA_IMAGES` and its predecessors) and is not touched.

### Opening Instagram And Facebook Changes No Declaration

The composer's direct hand-off (issue [#1730]) gives the image to Instagram or
Facebook on the device, at the user's request. BiteTribe sends nothing to Meta
itself and adds no Meta SDK, so the nutrition labels and Play's Data safety
form stay as they are; the only Meta value in the app is the public App ID the
Stories APIs require ([UC - Share A Bite To Social Media](../use-cases/uc-share-a-bite-to-social-media.md) `R-28`). It adds
two platform entries, both for detecting whether the apps are installed:

- **iOS:** three `LSApplicationQueriesSchemes` entries, `instagram`,
  `instagram-stories` and `facebook-stories`, next to the existing `maps` and
  `comgooglemaps`. The Instagram Post hand-off saves the image first, through
  the `NSPhotoLibraryAddUsageDescription` and add-only access that Save image
  already declared above; it asks for nothing new and never for read access.
- **Android:** a `<queries>` block naming the two packages,
  `com.instagram.android` and `com.facebook.katana`. That is the narrow form
  Google Play expects; the app does not ask for `QUERY_ALL_PACKAGES`.

### The Always Location Key

`Info.plist` declares `NSLocationAlwaysAndWhenInUseUsageDescription` next to
`NSLocationWhenInUseUsageDescription`, localized in every `InfoPlist.strings`.
It was added with the when-in-use text in issue [#2070], when BiteTribe never
asked for Always: `IONGeolocationLib`, the native library of
`@capacitor/geolocation`, contains a call to `requestAlwaysAuthorization`, and
App Store Connect's binary scan flags that symbol whether it runs or not. Build
101 (1.2.0) drew an `ITMS-90683: Missing purpose string` delivery issue for it.

Since [#2347] the key has its own text in every variant, because BiteTribe now
asks for Always, from one place only: "Keep sharing in the background" on a
mobile vendor's card. It says that the location is used in the background only
for that, until the owner stops sharing. See
[Background Sharing Of A Vendor's Position](#background-sharing-of-a-vendors-position).

### Sharing A Mobile Vendor's Position Changes No Declaration

An owner can share a mobile vendor's position from the phone app while it is
open (issue [#2345], [UC - Find And Run A Mobile Vendor](../use-cases/uc-find-and-run-a-mobile-vendor.md)). Checked against
the table rather than assumed:

- **No new permission.** It uses the when-in-use grant the app already asks
  for, and the watch stops when the app goes to the background. Background
  sharing ([#2347]), the next section, is what added the Always permission.
- **Nothing new collected.** Precise Location is already declared under App
  Functionality. The stored value is the vendor's current position, which goes
  stale 15 minutes after the last report and is deleted by Stop.
- **Not shared.** A guest seeing the vendor where it stands is a use the owner
  starts for their own business, so Play does not count it as sharing.
- **Guideline 5.1.1.** The iOS purpose string named only tagging a Bite and
  nearby Bites. Both location keys in `Info.plist` and every
  `InfoPlist.strings` variant now add that a mobile vendor's location is shown
  to guests while it is shared, and the privacy policy's location section says
  the same in every published language.

### Background Sharing Of A Vendor's Position

Since [#2347] an owner who shares a mobile vendor's position can turn on "Keep
sharing in the background", and the reports go on with the app in the background
and the screen locked, until Stop. Checked against the table rather than assumed:

- **New permissions.** iOS: Always, asked only from that switch, with its own
  purpose string (above) and `UIBackgroundModes` `location`; the system shows
  its location indicator while it runs. Android: `ACCESS_BACKGROUND_LOCATION`,
  asked only from that switch, and a foreground service of type `location`
  (`FOREGROUND_SERVICE_LOCATION`) whose notification stays up with Stop. The
  plugin's geofencing receivers are removed from the merged manifest, so
  nothing of it starts on its own after a reboot.
- **Nothing new collected.** The same Precise Location, for the same App
  Functionality, stored the same way: stale 15 minutes after the last report and
  deleted by Stop. Not shared, as above.
- **The privacy policy** says location is used in the background only where it
  says so, and its vendor item says sharing goes on in the background when the
  owner turns that on, in every published language.

**The console answers below are not given yet**, and Play's must be accepted
before a build with background sharing rolls out:

| Store | Surface                                                    | Answer                                                                                                                                                                                                                                                        |
| ----- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Apple | Nutrition label, `Location - Precise Location`             | Unchanged: App Functionality, linked to identity, not tracking. The label has no background question                                                                                                                                                          |
| Apple | App Review notes                                           | Background location is used only while a mobile vendor's owner shares its position with "Keep sharing in the background" on, until Stop; Always is asked only from that switch (guidelines 5.1.1 and 2.5.4). Name a review account that holds a mobile vendor |
| Play  | Data safety, `Location - Precise location`                 | Unchanged: collected, not shared, not ephemeral, optional, App functionality                                                                                                                                                                                  |
| Play  | App content, `Location permissions` (background location)  | Core feature: a street vendor's owner shares where the vendor stands so guests can find it, also with the phone locked, until they stop. A video showing the switch, the system prompt, the notification with Stop, and the vendor on a guest's map           |
| Play  | App content, `Foreground service permissions` (`location`) | User-initiated location sharing for a mobile vendor, shown in an ongoing notification with Stop and ended by Stop. The same video                                                                                                                             |

#### Held Back From 1.5.0

No released build has background sharing. 1.5.0 (105) was built from the tag
`build-1.5.0-105` on the branch `2347-hold-back-background-sharing`, which
reverts it, while `develop` keeps it. **A release cut from `develop` ships it**,
so these come first:

- **A prominent disclosure in the app**, shown before the system prompt, that
  names location and its use in the background. The switch's hint line is not
  one. It goes before `requestBackgroundLocationPermission` in
  `VendorSharingService.setBackground`.
- **A video**, 30 seconds or shorter, recorded on Android, that shows the
  disclosure, the system prompt and the feature in the background.
- **A core feature.** Play approves background location only for one, and expects
  the store description to mention it.
- **A run on a device with the screen locked**, on iOS and Android.

Until then, a release needs the same revert on a branch of its own, and its tag
pushed from there.

### Precise Location Is A Declaration Of Its Own

Since December 2026 Play asks every app with `ACCESS_FINE_LOCATION` to declare
why approximate location is not enough, under **App content → Location
permissions**. The Console's compliance deadline is 28 January 2027. Saved on
15 December 2026, and it goes to review with 1.5.0. BiteTribe's answers:

- **Search nearby:** Bites and restaurants around the user, with their distance.
- **Location tagging by user:** Create Bite offers the restaurant the user is at.
- **Live tracking:** a mobile vendor's owner shares its position while the app is
  open ([#2345]).
- **One-time location sharing:** a guest may share the position once when
  confirming a table; the check compares it at 500 m.

### Measuring The Share Funnel Changes No Declaration

The six `share_*` events of issue [#1733] go through the same Firebase Analytics
setup as every other product event, so they fall under the **Product
Interaction** (Play: App interactions) row above, already declared for Analytics
and already linked to identity through `setUserId`. Checked against the table
rather than assumed:

- **No User Content.** The image shows a dish name, a place and possibly the
  sharer's display name, and **none of them is an event parameter**
  ([Implementation - Analytics Events](analytics-events.md), `UC-SBS` `R-24`).
  The parameters are the Bite's id and enums: menu entry, format, layout,
  action and failure reason. A Bite id names a document the share link already
  carries in the open; it is not the content.
- **No Photos.** The composed image never reaches analytics or any server.
- **No new identifier.** The events carry no uid of their own; the user link
  is the existing `setUserId`.

### The AI Description Changes No Declaration

**Generate** on the Bite form (issue [#2030], [Architecture - AI](../architecture/ai.md)) sends the
dish name, restaurant, position and photo the form holds to a Cloud Function,
which passes them to Gemini on Vertex AI. Checked against the table rather
than assumed:

- **Not shared.** Google Cloud processes the data on BiteTribe's behalf, as
  it already does for Firestore and Storage. Play excludes transfers to a
  service provider acting for the developer from "shared", and Apple counts
  such a processor's handling as BiteTribe's own collection.
- **Nothing new collected.** Photos and Precise Location are already declared
  under App Functionality, and the dish name and restaurant are part of the
  Bite the user is about to post. The answer is not stored; the only new
  record is a per-user count of the day's descriptions.
- **The privacy policy names it.** Its third-party services list gained a
  Gemini entry saying what is sent and when.

### The Automatic Content Check Changes No Declaration

The text check (issue [#1610]) and the image check (epic [#2137], [Architecture - AI](../architecture/ai.md)
`The Content Check` and `The Image Check`) send what a member publishes to
Gemini on Vertex AI before or as it is published: the text of a review, reply,
display name, profile or Bite, and every Bite, profile, restaurant and Bite
Trail photo, plus a one-off check of the photos stored before the check
existed ([#2143]). Checked against the table rather than assumed:

- **Not shared.** The same processor as the AI description above: Google Cloud
  judges the content on BiteTribe's behalf, so it is neither Play's "shared"
  nor a third-party collection for Apple.
- **Nothing new collected.** Photos and Other User Content are already
  declared under App Functionality, and every item checked is one the member
  is publishing anyway. The record kept is a verdict in the server-only
  `contentChecks/{sha256}`, filed under a hash of the text or image rather
  than the content, and a refusal's Cloud Logging entry, which carries a text
  cut to 300 characters but no image data. Both serve the app's own
  moderation, which is App Functionality, and neither is used for analytics,
  personalization or advertising.
- **The privacy policy names it.** The third-party services list gained a
  third Gemini entry, `privacy-policy-services-ai-moderation`, saying what is
  checked, when, and that only the verdict is kept under a hash. Naming the
  other systems the policy still leaves out stays with [#2086]; this entry
  only brings the Gemini line, which the policy already named one use at a
  time, up to the uses the code has.

### The Restaurant Follower Push Changes No Declaration

Following a restaurant (issue [#2132]) and the push its owners get for it
(issue [#2318]) add no new kind of data. The follow is an app interaction, which
is declared. The push goes through the push tokens that are already declared as
device IDs. Its text names the restaurant and never the guest, so nothing about
the follower reaches the owner but the fact that somebody followed. FCM delivers
it as a processor, so `Data shared` stays none. The permission prompt is
unchanged. Neither the Apple nutrition labels nor Play's Data safety form change.

### The Follow Timeline Changes No Declaration

The timeline (issue [#2385]) is a copy, kept by triggers, of data already
declared: each entry names a Bite and its author, and carries the Bite's own
position and city, which are declared as Precise Location under App
Functionality. Who receives an entry follows from the follow graph, an app
interaction. Only the member reads their timeline, and it is deleted with the
account. Nothing leaves Firebase, so `Data shared` stays none, and neither the
Apple nutrition labels nor Play's Data safety form change.

### Opened Tribe Bites Change One Declaration

Since [#2470] the tribe slot stores, on the member's own timeline entry, when they
opened a followed account's Bite (`viewedAt`), so the rail drops it on every
device. That is a record of how the member used the app, kept on the server and
linked to their account, for a feature of the app: Apple's **Product
Interaction** ("saved place in a game, video, or song, or other information about
how the user interacts with the app") and Play's **App interactions**, both
declared so far for Analytics alone. **The console answers below were given
on 15 December 2026**: Apple's is published, and Play's is saved and goes to review with
1.5.0:

| Store | Data type                          | Answer                                                                                    |
| ----- | ---------------------------------- | ----------------------------------------------------------------------------------------- |
| Apple | `Usage Data - Product Interaction` | Add App Functionality to the existing Analytics purpose; linked to identity, not tracking |
| Play  | `App activity - App interactions`  | Add App functionality to the existing Analytics purpose; collected, not shared            |

What backs those answers: only the member reads their timeline, no analytics event
carries a Bite id from it, and `deleteOwnAccount` deletes the timeline with the
account. Nothing leaves Firebase, so `Data shared` stays none.

### Dietary Choices Change Two Declarations

Since [#2196] a member can store dietary choices on their private `settings/{uid}`
([UC - Find Dishes That Fit A Dietary Choice](../use-cases/uc-find-dishes-that-fit-a-dietary-choice.md)). Some of them - halal, kosher, avoiding pork or
alcohol, gluten-free, lactose-free, nut-free - reveal religion or health, which GDPR Art. 9
treats as special-category data, so they are stored only with the member's consent. **The
two console answers below were given on 15 December 2026**, after the feature had been live
since 1.3.0: Apple's is published, and Play's is saved and goes to review with 1.5.0:

| Store | Data type                                                                                                                                         | Answer                                                                                                                                                                           |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Apple | `Sensitive Info` for the religious choices, `Health` for the intolerances; the lifestyle choices are `Other Data Types`                           | Linked to identity, not used for tracking, App Functionality, and Product Personalization for the filters of [#2200]                                                             |
| Play  | `Personal info - Religious or philosophical beliefs`, `Health and fitness - Health info`, and `Personal info - Other info` for the lifestyle ones | Collected, not shared, not ephemeral, optional, App functionality, and Personalization for the filters of [#2200]. Never Analytics or Advertising, because neither receives them |

What backs those answers: the rules let no other account read the document, no analytics
event or user property carries a choice (`RD-DC-3`), and `deleteOwnAccount` deletes the
document. The privacy policy describes the choices in its section `1.5 Dietary Choices`, in
all fourteen languages. The ad exclusion of [#2201] must keep the `Not shared` answer true
by never sending the choices to the ad network; whether using them to pick ad categories on
the device counts as an advertising purpose is a question for that story.

## The DSA Trader Decision

Declared **non-trader** on 30 August 2026, at account level, covering the 27 EU
territories.

Two things this page previously said about the DSA were wrong, and both mattered
enough to change the decision, so they are corrected here rather than quietly
overwritten.

**"Apple removes apps from the EU App Store without it" is about not declaring
at all, not about declaring non-trader.** Apple requires a declaration either
way - "Even if you don't distribute apps in the EU, you'll still need to declare
a trader status." Declaring non-trader keeps the app in the EU. What happens is a
disclosure: "If you're not a trader, consumers in the EU will be informed that
consumer rights stemming from applicable consumer protection laws won't apply to
contracts between you and them." The removal risk attaches to leaving the field
undeclared, which is what the red banner was warning about.

**Trader status does not force a home address into public view.** For an
individual membership Apple asks for "Address **or P.O. Box**", with a receipt or
bill proving association with the alternate address. So the choice was never
"publish where you live or lose the EU".

### Why non-trader is the accurate answer today

Apple's stated factors, against the app as it actually is:

| Factor                                                     | BiteTribe                                      |
| ---------------------------------------------------------- | ---------------------------------------------- |
| Revenue from the app - in-app purchase, paid, ad-sponsored | None. Free, no IAP, and no ad code exists      |
| Commercial practices toward consumers                      | None shipped                                   |
| Developed in connection with a trade or profession         | The deciding factor, and the owner's to assess |

Apple's own example is the one that fits: "if you're a hobbyist and you developed
your app with no intention of commercializing it, you may not be considered a
trader."

### What makes it stop being accurate

The monetization epics. Apple names an **ad-sponsored** app explicitly among the
trader factors, so [epic-1123][#1123] - Stage 1 in [epic-1121][#1121]'s sequencing, and the
first release that earns anything - is the crossing point, even though no user
pays. [epic-1122][#1122] is Stage 0 and sells nothing, so the entitlement foundation
can ship with the status unchanged.

The declaration is reversible at two levels, both confirmed present in the
console: account level under Business, and per app under App Information ->
App Store Regulations & Permits -> Digital Services Act.

**Reversible does not mean cheap.** Switching to trader triggers contact details,
two-factor validation of both a phone and an email, uploaded documentation
verifying name and address, payment account details, and then verification by
Apple on their timetable. That is why it is filed as [#1433] under
[epic-1123][#1123] rather than left as a note: it has to start while that epic is in
progress, not when its build is ready.

This is a compliance self-assessment rather than a configuration value, and
Apple's guidance says to consult a legal advisor where the status is uncertain.

## Related Pages

- [Implementation - Store Listing Assets](store-listing-assets.md)
- [Implementation - Store Listing Translations](store-listing-translations.md)
- [Implementation - Store Release Steps](store-release-steps.md)
- [Current State - Release State](../current-state/release-state.md)
- [Architecture - Auth](../architecture/auth.md)

[#1121]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1121
[#1122]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1122
[#1123]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1123
[#1125]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1125
[#1433]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1433
[#1610]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1610
[#1730]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1730
[#1732]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1732
[#1733]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1733
[#1826]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1826
[#1864]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1864
[#2030]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2030
[#2070]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2070
[#2086]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2086
[#2137]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2137
[#2143]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2143
[#2132]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2132
[#2318]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2318
[#2196]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2196
[#2200]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2200
[#2201]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2201
[#2345]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2345
[#2347]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2347
[#2385]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2385
[#2470]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2470
