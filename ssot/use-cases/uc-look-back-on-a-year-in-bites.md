# UC - Look Back On A Year In Bites

## Status

**Level:** L1

In progress, epic [#2536]. The member's figures, the foodie type, the tribe's totals and the dates ([#2537]), the home page card and the slides ([#2538]), sharing a slide as an image ([#2539]), the push ([#2540]) and the foodie type characters ([#2541]) are built. Since [#2551] an operator opens the recap, and the push follows the opening.

## Goal

At the end of the year, a member looks back at what they ate and where, and at what the whole tribe did, in slides that only say what their Bites support.

This page owns the recap: which Bites it counts, which slides it has, the foodie types, the tribe's totals and when it is open. Sharing a slide as an image builds on [UC - Share A Bite To Social Media](uc-share-a-bite-to-social-media.md), and the push follows [UC - Receive App Notifications And Engagement Updates](uc-receive-app-notifications-and-engagement-updates.md).

## Actors

- **Bite Creator** - acts: opens the recap of their own year, and may share a slide.
- **Registered user** without a Bite in the year - acts: opens the tribe's year.
- **BiteTribe Operator** - acts: opens the recap in the admin app once the build that shows it can be downloaded from both stores.
- **Tagged user** - does not act. Their name can appear to the member who tagged them, and to nobody else.

## Guarantees

| #   | Guarantee                                                                                        |
| --- | ------------------------------------------------------------------------------------------------ |
| G1  | Every figure is the member's own year as it stands at that moment, or a total of the whole tribe |
| G2  | No slide is empty, shows a zero in place of a missing figure, or says what the member did not do |
| G3  | No member is compared with another: there is no rank, no percentile and no average               |
| G4  | Nothing reveals a religion or a health condition: dietary labels and choices are not read at all |
| G5  | A member's figures are stored nowhere, and the tribe's totals name no person and no Bite         |

## Flow

- Nothing opens the recap by itself. An operator opens it in the admin app, for web, iOS and Android at once, by the rules of `R-24` to `R-26`. From then until 31 January 24:00, `Europe/Zurich`, a card on the home page opens it.
- At the first 18:00 at least 24 hours after the opening that is not a Monday, one push tells the members with a Bite in the year. Its rules are the Year Recap Contract of [UC - Receive App Notifications And Engagement Updates](uc-receive-app-notifications-and-engagement-updates.md).
- The app reads the member's own Bites and works the slides out on the device, each time the recap opens.
- The slides play by themselves, in the order of `R-4`. The member can also move by hand, stop the time and close the recap (`R-13` to `R-15`).

## Rules And Invariants

### Which Bites Count

| #       | Rule                                                                                                                                                                                                    |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **R-1** | The year runs from 1 January 00:00 to 31 December 24:00 in `Europe/Zurich`, by the Bite's creation time, as the posting streak's weeks do. The day of the meal or of the photo does not matter.         |
| **R-2** | The member's figures count every Bite of theirs that exists, whatever the state of its photo. Only a photo that passed the image check is shown.                                                        |
| **R-3** | A country is counted by its code, and a city within its country, so Bern in Switzerland and Bern in the United States are two. A Bite whose address is still pending counts as a Bite and adds neither. |

### The Slides

| #       | Rule                                                                                                                                                                                                                                                          |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **R-4** | The slides are, in this order and each only where its need is met: your year (1 Bite), best dish (1 rated Bite), your taste (`R-6`), your foodie type (3 Bites), crowd favourite (1 reaction), your table (`R-7`), the tribe's year (always).                 |
| **R-5** | The best dish is the highest rating, and the crowd favourite the most reactions of all three kinds together. On a tie the newest Bite is taken.                                                                                                               |
| **R-6** | Your taste names up to three tags and one place, each from its second Bite on. Tags are compared without case and a leading `#`, and shown as the member last typed them. A place is the linked restaurant, or else its name and city, compared without case. |
| **R-7** | Your table names up to three people the member tagged most often, and only those the Bite details page would show them: nobody with a private profile, a deleted account or a block in either direction.                                                      |

### The Foodie Type

| #        | Rule                                                                                                                                                                                                                                                   |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **R-8**  | The first rule that fits decides: **Globetrotter** for 3 countries or more, **Loyal Regular** for 3 Bites or more at the same place, **Explorer** when every Bite is at a different place, and **Food Lover** for everybody else with 3 Bites or more. |
| **R-9**  | The type is worked out from countries and places only. Tags never decide it, because they are free text in any language.                                                                                                                               |
| **R-23** | Each type has its own character, on the slide and on the image shared from it ([Brand Characters](../marketing/brand-characters.md#the-foodie-types)). One that does not load leaves the BiteTribe logo in its place.                                  |

### The Tribe's Year

| #        | Rule                                                                                                                                                                                                                                                                                                                    |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **R-10** | `/meta/yearRecap` holds the year, the two dates, and the number of Bites, countries and cities of the whole tribe. It counts only Bites everybody may see ([Bite](../domain/bite.md)).                                                                                                                                  |
| **R-11** | `updateYearRecap` replaces the totals every morning from 27 December to 1 January, and the last run counts New Year's Eve. It never opens the recap: it keeps the opening of the same year, and leaves `opensAtTimestamp` out while there is none. The closing follows from the year, so a new edition needs no change. |
| **R-12** | The app decides by the document alone whether the recap is open and which year it is about. Without the document, or without its `opensAtTimestamp`, there is no recap.                                                                                                                                                 |

### Opening The Recap

| #        | Rule                                                                                                                                                                                                                                                                                 |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **R-24** | Only a BiteTribe Operator opens the recap, with `openYearRecap` in the admin app, once the build that shows it can be downloaded from both stores. Nothing detects that by itself. One opening serves web, iOS and Android.                                                          |
| **R-25** | In December it opens the running year, in January the year before, and in any other month it is refused and writes nothing. It writes the totals, `opensAtTimestamp` as the moment of the call, and `closesAtTimestamp` as the end of 31 January after the year, in `Europe/Zurich`. |
| **R-26** | A second opening of the same year changes nothing and says since when the recap is open. The opening of one year never opens another: the date stored for 2026 does not open the recap of 2027. Nothing closes the recap early or moves the closing.                                 |

### The Card And The Player

| #        | Rule                                                                                                                                                                                                                                                                                                                                              |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **R-13** | The card is on the main feed alone, and only while the recap is open. It names the member's year with up to three of their photos, or the tribe's year with the logo when they have no Bite in it. It is the first thing below the chips, above the tribe slot, and arrives together with the feed ([UC - Discover Bites](uc-discover-bites.md)). |
| **R-14** | A slide stays for six seconds and its bar fills meanwhile. The last one stays. The time stops while the member holds the slide, presses pause, or has another page or app in front, and goes on from there. With reduced motion nothing moves on by itself.                                                                                       |
| **R-15** | A tap on the last two thirds of the slide in reading direction moves on, and on the first third moves back. Both are buttons a keyboard and a screen reader reach, and Arabic mirrors them with the slide.                                                                                                                                        |
| **R-16** | Every slide ends with the BiteTribe logo, the name and `bitetribe.app`, so a plain screenshot says where it is from. Your table also says that only the member sees it.                                                                                                                                                                           |

### Sharing A Slide

| #        | Rule                                                                                                                                                                                                                                                                      |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **R-17** | Every slide but your table has a Share button. The slides wait while its share screen is open.                                                                                                                                                                            |
| **R-18** | The share screen shows the finished image above the places it can go to, which are those of `R-12` in [UC - Share A Bite To Social Media](uc-share-a-bite-to-social-media.md) without **More…**, because a recap has no link. The image handed over is the one on screen. |
| **R-19** | The place decides the shape: 4:5 for an Instagram post, 9:16 for everything else.                                                                                                                                                                                         |
| **R-20** | The image says what the slide says, as the member who posts it: "My 2026 in Bites". It ends with the logo, the name and `bitetribe.app`, and has no QR code, because a viewer holds the phone that would have to scan it.                                                 |
| **R-21** | No other person, address, map, price or coordinates are on the image, and no photo but the member's own that passed the image check. The crowd favourite gives its reactions as one number.                                                                               |
| **R-22** | A photo that does not load leaves a panel with the logo. Photos and texts get smaller before anything runs into the last line.                                                                                                                                            |

## Authorization

**Enforced.** `firestore.rules` lets every member read `/meta/yearRecap` and no client write it. Only `openYearRecap`, guarded by `requireAdmin` and logged through `logOperatorAction`, and `updateYearRecap` write it. The member's Bites are read as everywhere else in the app.

## MVP Classification

**[Secondary]** - a seasonal feature after launch.

## App Store Review Area

Relevant for the push alone ([#2540]): guideline 4.5.4 forbids marketing pushes without opt-in, so the message is about the member's own recap. Nothing else is relevant, because the recap shows data the app already stores and needs no permission.

## Supported Evidence

- `libs/bite-tribe-common/model`, `year-recap.ts` - `yearRecapSlides`, `foodieTypeOf`, `yearRecapPeople` and `isYearRecapOpen`, with the thresholds.
- `apps/bite-tribe-firebase/functions/src/functions/recap/` - `updateYearRecap`, the scheduled function, and `openYearRecap`, the operator's callable, both counting with `readYearRecapTotals`, with their rules in `shared/utils/year-recap.ts`.
- `NewVersionNotification` in `libs/bite-tribe-admin/migrations/page` - the admin app's page at `/new-version-notification`, which shows whether the recap is open and since when, and opens it after a confirmation.
- `libs/bite-tribe/year-recap` - the recap: `YearRecapDataAccessService` reads the document, the member's Bites and the tagged people; `bt-year-recap-card` and `bt-year-recap-player` draw the card and the slides; `bt-year-recap-share` is the share screen, and `yearRecapImageContent` the whole list of what an image may say; `YearRecapContainer` is the page at `/year-recap`.
- `drawYearRecapImage` and `bt-year-recap-image` in `libs/bite-tribe/share-image/ui` - the image, drawn with the canvas alone. Storybook `Pages/Year Recap/Share` shows every slide in both shapes, with long names, without photos and mirrored.
- `FOODIE_TYPE_CHARACTERS` in `libs/bite-tribe/share-image/ui` - the character of each type, for the slide and the image.
- `ShareImageHandOffService` in `libs/bite-tribe/share-image/data-access` - the installed apps, the share sheet and saving, shared with the Bite's image.
- `year_recap_shared` in [Implementation - Analytics Events](../implementation/analytics-events.md) - which slide went where. The daily digest counts the members who opened and who shared.
- `visibleTaggedUsers` in `bite-tribe/api` - the rule of `R-7`, shared with the Bite details page. A block needs no check of its own in the other direction, because `blockUser` takes the tags between the two accounts off their Bites.
- `apps/bite-tribe-e2e/src/tests/year-recap.spec.ts` - the journey from the card to the last slide and back, with an image saved on the way.
- `year-recap-parity.spec.ts` - keeps the city rule of `R-3` the same on the device and in the backend.

## Related GitHub Scope

- Epic [#2536] - look back on your year in Bites and share it.
- [#2537] - the figures, the foodie type, the totals and the dates.
- [#2538], [#2539], [#2540], [#2541] - the slides, sharing, the push and the characters.
- [#2545] - the card, the tribe slot and the dietary chip together on the home page.
- [#2551] - an operator opens the recap once build 106 is in both stores, and the push follows the opening.

## Related Domains

- [Bite](../domain/bite.md)
- [User](../domain/user.md)

## Related Pages

- [UC - Use Gamification Signals](uc-use-gamification-signals.md)
- [UC - Share A Bite To Social Media](uc-share-a-bite-to-social-media.md)
- [UC - Receive App Notifications And Engagement Updates](uc-receive-app-notifications-and-engagement-updates.md)

[#2536]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2536
[#2537]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2537
[#2538]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2538
[#2539]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2539
[#2540]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2540
[#2541]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2541
[#2545]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2545
[#2551]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2551
