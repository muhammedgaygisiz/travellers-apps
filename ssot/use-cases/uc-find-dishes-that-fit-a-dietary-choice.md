# UC - Find Dishes That Fit A Dietary Choice

## Status

**Level:** L1.

Partly built, under epic [#2193]. The vocabulary and the restaurant's declarations of
[#2194] exist: an owner declares labels on menu items and statements for the whole
Restaurant, and the consumer menu and restaurant page show them as declared by the
restaurant. The creator's labels on a Bite of [#2195] exist too, shown beside the
restaurant's labels for a linked dish. A member's own dietary choices of [#2196] exist, set in
settings with consent for the religious and health ones. Diners
dispute labels since [#2197], and since [#2414] only dispute them, from one sheet per Bite or
dish; nobody confirms a label (`RD-DC-9`). A restaurant's label diners dispute is removed,
locked and counted as a strike since [#2198], and an Operator restores it or confirms the
removal since [#2199]. The feed, search, the home map, the restaurant page and the menu are
filtered by the member's choices since [#2200], and since [#2557] a label also matches the
labels it includes (`R-16`). The mapping from each choice to the ad
categories it excludes exists; applying it is [#2201], a story of the ad epic [#1123] since
30 November 2026, and waits for the ads of [#542] and for `Dietary Choice Questions`. A free-text tag such as `#vegan` on a Bite stays a tag that
nothing filters on. `explainBite` states no dietary property by design (`UC-IBD` `R-2`), and this page keeps
it that way. The flow below is the behaviour as the team agreed it on 20 November 2026; the
questions still open are `Dietary Choice Questions` in
[Current State - Open Questions](../current-state/open-questions.md).

## Goal

A member who eats vegan, vegetarian, gluten-free, lactose-free, halal, kosher or by another
dietary or lifestyle choice finds the dishes and restaurants that fit it, sees who claims each
dish fits, and is never shown an ad or promoted content that conflicts with it. A restaurant
can say what fits and a creator what their dish was; diners can dispute either; a restaurant's
claim that diners dispute is removed, and a creator's is marked as disputed.

This page owns the dietary label vocabulary, who may claim a label and how each claim is
shown, the disputes, the removal and restoration of a disputed label, the
member's dietary choices and the filters they drive. The ad card itself is
[UC - See Ads As A Free User](uc-see-ads-as-a-free-user.md)'s; this page owns only the
exclusion it applies.

## Actors

- **Restaurant Owner** - acts: declares dietary labels on menu items and statements for the
  whole Restaurant in the business app, is told about disputes, and asks for a removed label
  back with evidence.
- **Bite Creator** - acts: marks their own Bite with dietary labels, is told when diners
  dispute one, disputes labels on other Bites and on menu items, sets their own dietary
  choices, and filters by them.
- **BiteTribe Operator** - acts: restores a removed label or confirms its removal, and
  approves new labels from a Restaurant that lost self-declaration.
- **Table Guest** - does not act. A guest at a table reads the menu's labels and their
  sources, but sets no dietary choices and casts no vote, because both need a member account.

## Guarantees

Once the behaviour has succeeded:

| #   | Guarantee                                                                                                                                                       |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1  | Every dietary label a reader sees names its source: the restaurant or the creator of that Bite, and until [#2414] lands also the diners                         |
| G2  | A restaurant's label that reached the dispute threshold is shown as a label on no surface, only as removed, and matches no filter until an operator restores it |
| G3  | A member with a dietary choice can filter the feed, search, map and menus by it                                                                                 |
| G4  | No ad and no promoted content shown to a member conflicts with that member's dietary choices                                                                    |

## Flow

- Built: the Restaurant Owner opens a menu item in the business app and sets its dietary
  labels, and the labels it _can be made_ to fit, on the dish and on each variant. They set
  restaurant-wide statements, such as fully plant-based or a dedicated gluten-free kitchen,
  and a free cross-contamination note, in the restaurant's `Dietary` section, and the note is
  checked before it is published (`RD-UR-11`). Readers of the menu and of the restaurant page
  see each as declared by the restaurant ([#2194]).
- Built: a Bite Creator creating or editing a Bite picks dietary label chips, apart from
  the tags, and can clear them again; the field is optional and never blocks Post, offline
  included. The Bite's detail page shows them as what the creator says, and a Bite linked
  to a menu item also shows what the restaurant declares for that dish and its variant,
  each under its own source line, with neither replacing the other ([#2195]). While a picked
  label includes another (`R-16`), the included one shows ticked but muted, is no button and
  is announced as included, a hint says what each label includes, and only the picked label
  is stored ([#2557]).
- Built: a Bite Creator sets their dietary choices in the `Dietary choices` section of
  settings, which says what they are used for. A choice is a label of the vocabulary or one of
  two avoidances without a dish label, avoiding pork and avoiding alcohol. Lifestyle choices
  are stored as soon as they are tapped. Religion and health choices - every high-risk label
  and both avoidances - are behind a consent dialog the first time, and nothing is stored if
  the member does not agree. Withdrawing the consent, from the same section, removes those
  choices and keeps the lifestyle ones; clearing removes every choice and keeps the consent.
  Each change is written at once, apart from the preferences form, and a failed write is
  announced and undone ([#2196]). Onboarding does not offer the section.
- Built: the labels on a Bite and on a dish are chips of one size under their source line,
  with no thumb, and nobody but the restaurant confirms a label ([#2414], `RD-DC-9`). A label
  diners disputed carries a warning sign and how many of them did inside its own chip, which
  screen readers hear in words. A signed-in viewer who may dispute - never the Bite's creator,
  an account holding the restaurant or a signed-out reader - can tap a label, and sees
  `Disagree?` below the labels, on a Bite and on each dish of the member's menu alike; for
  everybody else the chips are not buttons and there is no link. Both open one sheet, titled
  `Disagree?`, whose top lists each label with how many users disagree with it, and
  `No one disagrees` for none; a tapped label starts ticked. The viewer ticks one or more of
  that Bite's or dish's labels, picks a reason for each from those that fit it - an animal product for vegan, vegetarian and
  pescatarian, alcohol for alcohol-free, the allergen or I got sick for gluten-, lactose- and
  nut-free, pork or alcohol served with it for halal and kosher, and for every label the staff
  said it does not fit, or other - and may add a note, checked before it is stored
  (`RD-UR-11`). One dispute is sent per ticked label, and a second dispute on a label replaces
  the first; the sheet says which labels the viewer disputed before. An ineligible account is
  told why, as is a refused note (`RD-DC-6`). The count in a chip is shown to every reader,
  and changes on every open page as a dispute lands. The confirmations stored before [#2414]
  are deleted by an operational migration in the admin app, which leaves every dispute count as it is.
- Built: a creator's label whose disputes reach the thresholds of a restaurant's stays on the
  Bite under the creator's source line, struck through with its count in the danger colour -
  screen readers hear `Disputed by diners` - and matches no dietary filter ([#2414]). Each
  source line sits above its labels and ends in a colon - `The creator says this was:` and
  `The restaurant says this is:` - and the notice to confirm with the restaurant sits under
  the creator's, in its muted type and in italics. The creator is told by a push in their language, which opens the Bite, and
  decides: removing the label from the Bite takes the mark with it, and keeping it keeps the
  mark. No client writes the mark, the creator's included.
- Built: when a diner's dispute takes a restaurant's label to the dispute threshold, the backend
  removes it with nobody acting, keeps it as removed with its disputes, and counts it as a
  strike on the Restaurant ([#2198], `RD-DC-7`). The dish shows the label struck through as
  removed after diner reports, on the member's, the published and the ordering menu, and a
  linked Bite no longer shows it as declared by the restaurant. The owners are told by push
  at a label's first dispute and at its removal. In the business app's dish editor the
  removed label is not offered again, and a note says it was removed; a save that sends it
  anyway is told it stayed removed. Once a Restaurant has 3 strikes within 12 months, a label
  a dish does not publish yet waits for an Operator, and the save says so. The Operator
  approves or refuses each waiting label in the admin app's `Dietary label approvals`, and an
  approved one is published on the dish. In the dish editor a label a picked one includes is ticked with it and not offered on its
  own, and a hint says what each label includes; unpicking the stronger label leaves it ticked.
  A label that includes a removed one is not offered either ([#2557]).
- Built: under a removed label in the dish editor, the Restaurant Owner asks BiteTribe to
  restore it, with an explanation and an optional photo of the ingredients, recipe or supplier
  change; the photo reaches the Operator only once the image check passed it. The editor then
  says the request waits for review. Every removal waits in the admin app's
  `Removed dietary labels` with its disputes - their reasons, notes and dates, never who - and
  the owner's explanation and photo. The Operator restores the label or
  confirms its removal, with a reason the operator log keeps, request or not ([#2199],
  `RD-DC-8`). A restored label shows again and matches filters, its disputes are discarded and
  its count starts from zero, and its strike is taken back. A confirmed removal keeps its
  strike and leaves the queue until the owner asks again.
- Built: a Bite Creator with a label among their dietary choices sees the home feed, the home
  map, the Bite results of search and the menu filtered by them, with a chip that names the
  choices and opens a sheet to switch the filter off and on, and to limit it to what
  restaurants declare or let it include `what creators say`, which is the default ([#2414]
  renamed it from `Including diner reports`). Switched off, the chip shows only its leaf,
  struck through, on the same white chip, and says it is off to screen readers. The choice is
  kept on the device. A dish fits from the restaurant when its labels, its variant's or the
  restaurant's statements declare every chosen label; including what creators say adds the
  creators' labels on Bites of the dish, except a label diners' disputes marked. The menu shows the dishes that fit as served in
  their categories and, apart from them, those that can be made to fit, and says so when none
  fits as served. The restaurant page counts the dishes that fit, how many the restaurant
  declares and how many only Bites report, and how many can be made to fit ([#2200]). A
  member whose choices are only avoidances has no filter. The rest of this flow is intended.
- Every ad request and every piece of promoted content for that member excludes the
  categories their choices rule out ([#2201]). Built: the mapping. Vegan excludes meat, pork,
  fish and seafood, shellfish, dairy, eggs, leather and fur; vegetarian meat, pork, fish and
  seafood, shellfish; pescatarian meat and pork; halal and avoiding pork exclude pork, alcohol
  and gambling; kosher pork and shellfish; alcohol-free and avoiding alcohol exclude alcohol;
  gluten-free, lactose-free and nut-free exclude gluten, dairy and nuts. The categories are
  flat, so a narrower one such as pork is listed wherever the wider one is excluded. Intended:
  no ad request or promoted Bite or BiteTrail exists yet to apply it to.

## Rules And Invariants

| ID       | Normative statement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **R-1**  | Dietary labels come from one fixed vocabulary, used by the restaurant, the creator, the disputes, the choices and the filters alike. Each label is `lifestyle` (vegan, vegetarian, pescatarian, alcohol-free) or `high-risk` (gluten-free, lactose-free, nut-free, halal, kosher). An unknown stored value is not shown. Free-text tags are not labels and are left as typed                                                                                                                                                                                    |
| **R-2**  | No label is shown as plain fact. Each names its source, `RD-DC-1`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **R-3**  | Only an account holding the Restaurant, or an Operator, writes the Restaurant's labels and statements. Only the Bite's creator writes the Bite's labels                                                                                                                                                                                                                                                                                                                                                                                                         |
| **R-4**  | A high-risk label whose only source is the creator is always shown with the fixed, translated notice to confirm with the restaurant, whatever its count, `RD-DC-5`                                                                                                                                                                                                                                                                                                                                                                                              |
| **R-5**  | A diner only disputes a label; nobody but the restaurant confirms one, `RD-DC-9`. An account disputes once per label on a target, and a second dispute replaces the first. The creator does not vote on their own Bite, and an account holding the Restaurant does not vote on its labels or on a Bite at it. Only an account at least 14 days old with a Bite of its own votes, `RD-DC-6`. Counts and removal state are written by the backend only. Deleting an account removes its votes and corrects the counts                                             |
| **R-6**  | A restaurant's label is removed automatically once eligible disputes reach the threshold within the window, whatever else, `RD-DC-9`. A high-risk label has a lower threshold, `RD-DC-4`                                                                                                                                                                                                                                                                                                                                                                        |
| **R-7**  | A removed label is locked: the owner cannot set it again, and only an Operator restores it. Restoring discards the disputes that removed it                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **R-8**  | A Restaurant that reaches the strike limit of confirmed removals publishes no new label without Operator approval                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **R-9**  | A member's dietary choices are only what the member sets. They are never inferred, never readable by another account, never an analytics attribute, and never sent to an ad network as an attribute of the member, `RD-DC-3`                                                                                                                                                                                                                                                                                                                                    |
| **R-10** | A religious or health-related choice is not stored without the member's consent, and withdrawing consent removes it                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **R-11** | No ad and no promoted content conflicts with the member's dietary choices, by a fixed mapping from each choice to the ad categories it excludes, `RD-DC-2`                                                                                                                                                                                                                                                                                                                                                                                                      |
| **R-12** | A removed label matches no dietary filter, whoever else claims it for the dish                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **R-13** | A dietary filter wants every label among the member's choices. The two avoidances are not labels and filter nothing, and a member without a label among their choices sees no filter                                                                                                                                                                                                                                                                                                                                                                            |
| **R-14** | "Declared by restaurants only" matches a dish's labels, its variant's, and what the restaurant's statements say of every dish: a plant-based kitchen is vegan and vegetarian, a vegetarian one vegetarian, a halal or kosher one halal or kosher, a dedicated gluten-free kitchen gluten-free. "Including what creators say" adds the creators' labels on Bites, except one diners' disputes marked, so a label only the creator claims matches only there. A dish that can only be made to fit is shown apart and is not counted as fitting                    |
| **R-15** | A creator's label whose eligible disputes reach a restaurant label's threshold within the window stays on the Bite marked as disputed by diners, matches no dietary filter, and only the creator removes it, `RD-DC-9`. Only the backend writes the mark                                                                                                                                                                                                                                                                                                        |
| **R-16** | A label includes what it says of the others: `vegan` includes `vegetarian`, and `vegetarian` includes `pescatarian`. No other label includes or is included, so no label implies a high-risk one, `RD-DC-5`. A filter matches a label from whatever source includes it. A label that is removed (`R-12`) or marked (`R-15`) also stops every label that includes it from matching, and a restaurant cannot declare a label that includes a removed one. Only the strongest of a chain is stored, and readers are shown, unless diners disputed the included one |

## Authorization

The boundary as this page understands it: a menu item's labels are kept in the menu's
`dietary` field since [#2198], which the rules refuse to every client write, the Operator's
included, because a menu's dishes sit in arrays no rule can look into. They are written only
by the `saveMenuDietaryLabels` callable, which admits an account holding the Restaurant or an
Operator, refuses a removed label and holds a new one for approval at the strike limit; by
the `removeDisputedDietaryLabels` trigger; and by the operator-only
`answerDietaryLabelApproval`. A menu last saved before [#2198] keeps its labels on its items
until the first of those writes the field; from then on the item fields are not read. The
Restaurant's `dietaryStrikes` are refused to every client like its follower count, and the
waiting labels in `dietaryLabelApprovals` are read only through the operator-only
`listDietaryLabelApprovals`. Each removal's queue item in `dietaryLabelRemovals` is written
only by the backend - the removal trigger, `requestDietaryLabelRestoration`, which admits an
account holding the Restaurant or an Operator, the evidence photo's check, and the
operator-only `answerDietaryLabelRemoval`, the only way a removed label comes back. An account
holding the Restaurant may `get` its own item, to wait for the photo's verdict; the queue, with
the disputes, is read only through the operator-only `listDietaryLabelRemovals`, and the
storage rules admit the evidence photo from a holder of that item's Restaurant. The Restaurant's
statements and note are written only by the `saveRestaurantDietaryStatements` callable,
which admits the same two and checks the note, and the rules refuse every client write of
them. The Bite's labels are creator-scoped like the rest of the Bite, and the rules
refuse a value outside the vocabulary (`hasValidDietaryLabels()`), votes go
through a callable that checks eligibility, every count and the removal state are
backend-only, and restoration is an Operator action. The votes are written only by the
`voteDietaryLabel` callable, which admits a member and checks eligibility itself: the rules
refuse every client write of `dietaryLabelTallies` and `dietaryLabelVotes`, let a member read
the counts, and let an account `get` only the vote document whose id ends in its own uid. A member's dietary choices live in
their private settings and no other account reads them: `settings/{uid}` is readable and
writable by that account alone, and `hasValidDietaryChoices()` refuses a value outside the
choices and a religion or health choice without `dietaryConsentAt` beside it, so a withdrawn
consent cannot leave one behind. The filters of [#2200] write nothing to the backend: the
choices are matched on the device against what the member may already read - the restaurant,
its menu as `withMenuDietary` reads it, and the Bites - and the filter's switch and reach are
kept in the device's preferences, never the choices themselves. The per-step enforcement is
written when the page reaches L2.

## MVP Classification

**[Secondary]** - the whole page. It is post-launch work under epic [#2193], and nothing here
is strictly required for the initial release.

## App Store Review Area

Relevant in two places. Dietary choices that reveal religion or health are special-category
data under GDPR Art. 9, so the privacy policy, the App Store privacy nutrition label and the
Play data-safety form are checked against
[Implementation - Store Declarations](../implementation/store-declarations.md) before [#2196] ships. The
privacy policy says so since [#2196]; the two store forms are console answers, and that page
records what they must say and that they are still to be given. The ad
exclusion of [#2201] must hold the ad declarations that epic [#1123] writes, by never sending
the choices to the ad network. A label from diners about a medical property carries the
high-risk notice so that it never reads as medical advice.

## Supported Evidence

Built by [#2194]:

- `libs/bite-tribe-common/model/src/lib/dietary-label.ts` - the vocabulary, each label's
  class, the restaurant statements and the read rules that drop an unknown value;
  `MenuItem.dietaryLabels` and `dietaryOptions` in `menu.ts`;
  `Restaurant.dietaryStatements` and `crossContaminationNote` in `restaurant.ts`
- `libs/bite-tribe-business/edit-menu/page` - the dish editor's pickers, for a dish and each
  variant
- `libs/bite-tribe-business/restaurant/page` - the restaurant's `dietary` section
- `apps/bite-tribe-firebase/functions/src/functions/restaurants/save-restaurant-dietary-statements.ts`
  - the callable that writes the statements and checks the note
- `apps/bite-tribe-firebase/firestore.rules` - `dietaryStatementFields()`, refused to every
  client write
- `libs/bite-tribe/menu/page` (`menu-item`) and `libs/bite-tribe/restaurant/page` - the
  labels and statements as declared by the restaurant

Built by [#2195]:

- `Bite.dietaryLabels` in `libs/bite-tribe-common/model/src/lib/bite.ts`,
  `needsConfirmWithRestaurantNotice` in `dietary-label.ts` and `linkedMenuItemDietaryOf`
  in `menu.ts`, which combines a dish's labels with its variant's
- `libs/bite-tribe/bite/page` (`dietary-labels`) - the Bite form's chips
- `libs/bite-tribe/details/data-access` - the linked dish's labels, read off the
  restaurant's current menu - and `libs/bite-tribe/details/page` (`bite-dietary`), which
  shows both sources and the notice
- `apps/bite-tribe-firebase/firestore.rules` - `hasValidDietaryLabels()` on `bites`, kept
  in step with the vocabulary by `dietary-labels-parity.spec.ts`
- `explain-bite.spec.ts` - `explainBite` is given no dietary label (`UC-IBD` `R-2`)

Built by [#2196]:

- `libs/bite-tribe-common/model/src/lib/dietary-choice.ts` - the choices, which of them are
  religion or health, and `dietaryChoicesOf`, which drops a sensitive one without consent;
  `Settings.dietaryChoices` and `dietaryConsentAt` in `settings.ts`
- `libs/bite-tribe/settings/page` (`dietary-choices`) - the section, the consent and the
  withdrawal; `settings.component.ts` carries both fields through a preferences save, which
  replaces the document
- `libs/bite-tribe/settings/data-access` - `saveDietaryChoices`, a merge write of the two
  fields alone; no analytics call anywhere on the path (`R-9`)
- `apps/bite-tribe-firebase/firestore.rules` - `hasValidDietaryChoices()` on `settings`, kept
  in step with the model by `dietary-choices-parity.spec.ts`, and its allow and deny cases in
  `firestore-rules.emulator-spec.ts`
- `deleteOwnAccount` deletes `settings/{uid}`, and the choices with it
- `libs/bite-tribe/privacy-policy` - section `1.5 Dietary Choices`, in all fourteen languages

Built by [#2197]:

- `libs/bite-tribe-common/model/src/lib/dietary-vote.ts` - the votes, the dispute reasons
  and the scope keys
- `apps/bite-tribe-firebase/functions/src/functions/dietary/vote-dietary-label.ts` - the
  callable, its eligibility and the note check; `dietary-votes.ts` - the stored shape and the
  cascades `deleteOwnAccount` and `deleteDietaryLabelVotesOnBiteDelete` run; kept in step with
  the model by `dietary-votes-parity.spec.ts`
- `apps/bite-tribe-firebase/firestore.rules` - `dietaryLabelTallies` and `dietaryLabelVotes`,
  with their cases in `firestore-rules.emulator-spec.ts`
- `libs/bite-tribe/api/src/lib/dietary-vote-api` - the call, the live counts and the own votes
- `libs/bite-tribe/dietary-vote` - shared by `libs/bite-tribe/details/page` (`bite-dietary`)
  and `libs/bite-tribe/menu/page` (`menu-item`); reshaped by [#2414]

Built by [#2198]:

- `libs/bite-tribe-common/model/src/lib/dietary-removal.ts` - the thresholds, the strike
  limit, `Menu.dietary` and `withMenuDietary`, which every menu read applies, so a removed
  label is never among a dish's labels (`R-12`); `MenuItem.removedDietaryLabels` and
  `Restaurant.dietaryStrikes`
- `apps/bite-tribe-firebase/functions/src/functions/dietary/remove-disputed-dietary-labels.ts`
  - the trigger on `dietaryLabelTallies`, which counts disputes within the window from the
    votes, one per account; `menu-dietary.ts` - the stored shape, kept in step with the model
    by `menu-dietary-parity.spec.ts`
- `save-menu-dietary-labels.ts`, `list-dietary-label-approvals.ts` and
  `answer-dietary-label-approval.ts` beside it - the only writers of the labels and the
  operator's queue
- `apps/bite-tribe-firebase/firestore.rules` - `dietary` on `menus`, `dietaryStrikes` on
  `restaurants` and `dietaryLabelApprovals`, with their cases in
  `firestore-rules.emulator-spec.ts`
- `libs/bite-tribe/api/src/lib/menu-api` - the menu write, which leaves the item labels out once the map exists, the call, and the
  overlay on both menu reads; `libs/bite-tribe/menu/data-access` sends the labels after the
  menu
- `libs/bite-tribe-business/edit-menu/page` (`dish-editor`) - the locked label and its note;
  `libs/bite-tribe/menu/page` (`menu-item`) - the removed label
- `libs/bite-tribe-admin/restaurants/page` (`dietary-label-approvals`) - the Operator's queue
- the `dietaryLabelDisputed` and `dietaryLabelRemoved` pushes in the Functions notification
  catalog, in all fourteen languages

Built by [#2199]:

- `libs/bite-tribe-common/model/src/lib/dietary-restoration.ts` - the queue item, the
  request and the decision; `MenuItem.restorationRequestedDietaryLabels`, laid over the menu
  by `withMenuDietary`
- `apps/bite-tribe-firebase/functions/src/functions/dietary/` -
  `request-dietary-label-restoration.ts`, `list-dietary-label-removals.ts`,
  `answer-dietary-label-removal.ts` and `set-dietary-evidence-image-path-on-upload.ts`; the
  removal trigger writes each queue item
- `apps/bite-tribe-firebase/firestore.rules` and `storage.rules` - `dietaryLabelRemovals` and
  its evidence folder, with their cases in the two rules emulator specs
- `libs/bite-tribe-business/edit-menu/page` (`dish-editor`) - the request form under a removed
  label; `libs/bite-tribe/menu/data-access` sends it and the photo
- `libs/bite-tribe-admin/restaurants/page` (`dietary-label-removals`) - the Operator's review

Built by [#2200]:

- `libs/bite-tribe-common/model/src/lib/dietary-filter.ts` - the filter's settings, which
  choices it asks for, what the statements declare, and the matching: `dietaryFitOf`,
  `filterByDiet`, `splitMenuByDiet` and `menuDietarySummaryOf`
- `libs/bite-tribe/store` - `dietary` in the filtering slice, kept in the device's
  preferences, and `DietaryFilterService`, which reads each restaurant and its menu once,
  and a restaurant's Bites for its dishes' reports, only while a filter is in force
- `libs/bite-tribe/dietary-filter` - the chip and its sheet, shared by the surfaces below
- `libs/bite-tribe/home` (`home-feed-controls`), `libs/bite-tribe/map`,
  `libs/bite-tribe/search`, `libs/bite-tribe/menu` and `libs/bite-tribe/restaurant` and their
  data access - the filtered feed, home map, Bite results and menu, and the restaurant's count
- `apps/bite-tribe-firebase/functions/src/functions/shared/utils/search-bite.ts` - a search
  result carries its restaurant, its dish and variant, and its creator's labels
- No Firestore index: every read is by document id or the restaurant's single-field
  `restaurantId` query, and the matching runs on the device

Built by [#2414]:

- `libs/bite-tribe-common/model/src/lib/dietary-vote.ts` - `DIETARY_VOTES` keeps `dispute`
  alone, `dietaryDisputeReasonsFor` the reasons per label, and `creatorDietaryLabelsOf` and
  `undisputedCreatorDietaryLabelsOf` read `Bite.disputedDietaryLabels`; `dietary-filter.ts`
  leaves a marked label out of `Including what creators say`
- `apps/bite-tribe-firebase/functions/src/functions/dietary/vote-dietary-label.ts` - refuses a
  confirmation and a reason that does not fit the label
- `remove-disputed-dietary-labels.ts` - removes a restaurant's label at the thresholds alone,
  and `markDisputedCreatorLabels` marks a creator's label on the Bite and pushes
  `BITE_DIETARY_LABEL_DISPUTED` to the creator, in all fourteen languages
- `migrate-dietary-votes-to-disputes-only.ts` - the operator callable behind the admin app's
  `Dietary disputes only` migration, which deletes every stored confirmation
- `apps/bite-tribe-firebase/firestore.rules` - `disputedDietaryLabels` on `bites` is refused
  to every client, with its cases in `firestore-rules.emulator-spec.ts`
- `libs/bite-tribe/dietary-vote` - `bt-dietary-dispute-link`, the sheet
  `bt-dietary-dispute-sheet`, `DietaryDisputeService` and `bt-dietary-dispute-badge`, with
  the stories `Components/Dietary Dispute Sheet`, `Pages/Bite - With Dietary Disputes` and
  `Components/Menu - With Dietary Disputes`

Built by [#2557]:

- `libs/bite-tribe-common/model/src/lib/dietary-label.ts` - `DIETARY_LABEL_INCLUDES`,
  `includedDietaryLabelsOf`, `dietaryLabelContradicts`, `impliedDietaryLabelsOf` and
  `strongestDietaryLabelsOf`; `dietary-filter.ts` matches the implied labels in `dietaryFitOf`,
  and `undisputedCreatorDietaryLabelsOf` leaves out a label that includes a marked one
- `libs/bite-tribe/bite/page` (`dietary-label-picker`) - the included chips and their hint,
  with the story `Components/Dietary Label Picker` `Included In Vegan`; `bite.page.ts` loads
  an edited Bite's labels as stored
- `libs/bite-tribe/details/page` (`bite-dietary`) and `libs/bite-tribe/menu/page`
  (`menu-item`) - show the strongest label of a chain
- `libs/bite-tribe-business/edit-menu/page` (`dish-editor`) - the included labels ticked,
  the locked options and the hint, with the story `Business/Edit Menu`
  `Dish With Included Labels`
- `apps/bite-tribe-firebase/functions/src/functions/dietary/save-menu-dietary-labels.ts` -
  refuses a label that includes a removed one, through the copy of `DIETARY_LABEL_INCLUDES`
  in `dietary-votes.ts`, which `dietary-labels-parity.spec.ts` keeps equal to the model

Built by [#2201], in part:

- `libs/bite-tribe-common/model/src/lib/dietary-ad-exclusion.ts` - the ad categories, the
  fixed mapping `DIETARY_AD_EXCLUSIONS`, `excludedAdCategories` and
  `conflictsWithDietaryChoices`, read per call so a changed choice applies at once

Not implemented yet: applying the mapping to an ad request and to promoted Bites and
BiteTrails.

## Related GitHub Scope

- [epic-2193][#2193] is the epic.
- [#2194] declares restaurant labels and statements, and introduces the vocabulary.
- [#2195] adds creator labels to the Bite.
- [#2196] stores the member's dietary choices.
- [#2197] adds confirmations and disputes.
- [#2198] removes and locks a disputed restaurant label.
- [#2199] adds restoration by an Operator.
- [#2200] adds the filters to the feed, search, the home map, the restaurant page and the menu.
- [#2414] removes the confirmation, moves the dispute into one sheet and marks a disputed
  creator's label, after the epic closed.
- [#2557] makes a label match the labels it includes, and the pickers show them as
  included.
- [#2201] applies the ad and promoted-content exclusion. It built the mapping under this epic
  and moved to the ad epic [#1123] on 30 November 2026, where the rest of it waits.
- [#401] asked for persisted default search tags such as halal, which [#2196] replaces.

## Related Domains

- [Bite](../domain/bite.md)
- [Restaurant](../domain/restaurant.md)
- [User](../domain/user.md)

## Related Pages

- [Recorded Decisions](../decisions/recorded-decisions.md) - `RD-DC-*`
- [Current State - Open Questions](../current-state/open-questions.md) - `Dietary Choice Questions`
- [UC - See Ads As A Free User](uc-see-ads-as-a-free-user.md) - the ad card this page's exclusion applies to
- [UC - View Restaurant Menus](uc-view-restaurant-menus.md) - the menu the labels are shown on
- [UC - Maintain Restaurants In The Business App](uc-maintain-restaurants-in-the-business-app.md) - where an owner declares them
- [UC - Inspect Bite Details](uc-inspect-bite-details.md) - `Explain me`, which makes no dietary claim
- [UC - Configure Personal Settings](uc-configure-personal-settings.md) - where the dietary choices are set

[#401]: https://github.com/muhammedgaygisiz/travellers-apps/issues/401
[#542]: https://github.com/muhammedgaygisiz/travellers-apps/issues/542
[#1123]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1123
[#2193]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2193
[#2194]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2194
[#2195]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2195
[#2196]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2196
[#2197]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2197
[#2198]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2198
[#2199]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2199
[#2200]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2200
[#2201]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2201
[#2414]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2414
[#2557]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2557
