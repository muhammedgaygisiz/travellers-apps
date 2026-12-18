# Implementation - Ionic Patterns

## Purpose

Ionic theming and component behavior have repository-specific rules that are easy to get wrong and expensive to find. This page records the ones that have already caused defects.

## Theme Tokens

Theme tokens live in `apps/bite-tribe/src/theme/variables.scss`. The dark values come from a `dark-theme` mixin applied through `html.dark` and `@media (prefers-color-scheme: dark)`.

The apps bring their own typeface: `--ion-font-family` names Outfit, which each app's `variables.scss` declares through [`_fonts.scss`](../../libs/bite-tribe-common/styles/_fonts.scss) from the files every build copies to `/assets/fonts/`, and no app loads a font from a third-party host.

On iOS, Ionic's `typography.css` sets `html` to `--ion-dynamic-font`, the system font. Ionic components set `--ion-font-family` themselves, so text inside `ion-content` is in Outfit, and text outside any of them is not. A page or overlay without `ion-content`, such as the year recap, sets `font-family: var(--ion-font-family)` on its host. Storybook and Loki run in Chrome, where this never shows, so check it in the iOS Simulator.

Use these adaptive tokens:

| Token                                             | Use for                  |
| ------------------------------------------------- | ------------------------ |
| `--ion-color-card-background`                     | Card and raised surfaces |
| `--ion-color-card-border`                         | Card borders             |
| `--ion-background-color`                          | Page background          |
| `--ion-text-color`                                | Primary text             |
| `--ion-color-medium`                              | Secondary text           |
| `--ion-color-primary` / `--ion-color-primary-rgb` | Accent, selection, focus |
| `--ion-color-danger` / `--ion-color-success`      | Error and success states |

`--ion-color-card-background` resolves through `--ion-color-tertiary-shade`, so it flips with the theme (`#d4d4d4` light, `#191e26` dark). Prefer it over hand-rolled surface colors.

### Maps

The Leaflet map in `libs/bite-tribe-common/map` takes its dark colours from its own
stylesheet, `map.component.scss`, not from the Ionic tokens, because Leaflet draws
its panes and controls outside the component's view. In dark mode it recolours the
**same** OpenStreetMap tiles with a CSS `filter` on `.leaflet-tile-pane` rather than
loading a dark tile set: the dark sets (CARTO Dark Matter, Stadia Alidade Smooth Dark,
Esri Dark Gray) leave out the restaurant, café and bar icons, and those icons are what
the map is for. Only the tile pane is filtered, so markers, the GPS dot and popups keep
their colours; the container background, the zoom and attribution controls and the
small cluster bubble take dark values through `--map-*` custom properties. The switch
is `:host-context(.dark)` plus the `prefers-color-scheme` media query under
`html:not(.light)`, so a settings change recolours an open map without reloading tiles.
See GitHub issue [#2022].

## Tokens That Do Not Work Here

- **`--ion-color-light` is not a surface.** It is a fixed light value (`#f4f5f8`) that does **not** flip in dark mode. Using it as a background leaves theme-adaptive white text unreadable on it.
- **`--ion-color-step-*` and `--ion-item-background` are undefined.** The app imports Ionic's `core`, `normalize`, `structure`, and `typography` CSS but not the palette files that define stepped colors, and it never defines them itself. They resolve to empty, so `background: var(--ion-color-step-50)` silently becomes transparent and `border-color` falls back to `currentColor`.
- The theme does define `--ion-background-color-step-*` and `--ion-text-color-step-*`. Note the different names.
- **A fixed `white` label is invisible on an `outline` or `clear` button.** Those fills are transparent, so the label is drawn over the page background, which is white in light mode. The restaurant and place pages set `--color: white` on their Bites and Menu buttons, copied from a dark-mode mockup, so in light mode those rows showed only their borders. The Loki references were captured that way and kept the defect green. Take the label from `--ion-text-color`, which flips with the theme. A fixed text colour is safe only on a surface that is itself fixed. See GitHub issue [#1696].

## Component Rules

- **`ion-input` with `fill="outline"` needs `mode="md"`.** The global Ionic mode is `ios` (`getIonicConfig()` in `libs/common/utils`), and the iOS mode renders an outlined input without a usable border. Every outlined input in the repository pairs the two.
- **Ionic validity styling requires `ng-invalid` _and_ `ng-touched`.** A control with no validators is always valid, so Ionic's `--highlight-color-invalid` never triggers. To drive the frame from state that lives outside the form, put that state behind a validator and mark the control touched. See [Implementation - Feature Patterns](feature-patterns.md).
- **Do not style radio selection with `:has(:checked)`.** Chromium does not reliably invalidate `:has()` when a sibling radio steals the check through the group, which leaves a stale highlight on the deselected option. Drive selection from component state instead.
- **`ion-radio` can hide projected label content.** Its shadow label wrapper is collapsed with `label-text-wrapper-hidden` when it decides there is no label, which races with Angular content projection. For rich option cards, native radio inputs wrapped in a `<label>` are more predictable and keep the whole card tappable.
- **A solid `ion-button` inside a toolbar ignores `--background`.** Ionic derives the fill of an in-toolbar button from `--ion-toolbar-color` and its text from `--ion-toolbar-background`, so setting `--background` and `--color` has no visible effect. Set the toolbar pair instead; the footer bar and the desktop header button both do.
- **`ion-title` is absolutely positioned across the whole toolbar.** In `ios` mode it spans the full width and reserves a fixed 90px at each end for buttons, so anything wider than that in either slot will be overlapped by the centred title rather than pushing it aside. Give the title `position: static` when the toolbar carries more than an icon button.
- **A translated action label is what breaks that 90px reserve.** `Abbrechen` measures ~99px in the app's font, so the German header collides where the English one fits, and every locale has to be checked rather than only the one the copy was written in. Modal headers that pair a text action with a title use the `modal-header-title` mixin in `libs/bite-tribe-common/styles/_globals.scss`, which flows the title in the toolbar's row so the gap follows the real button width for any language. The app chrome header in `libs/common/ui/page` is deliberately excluded: its start slot is an icon-only back button that cannot collide, and flowing the title would push it off centre. See GitHub issue [#1267].
- **An inline overlay inside a repeated row must be gated on its own open state.** `<ion-alert [isOpen]="…">` left in a template unconditionally is constructed for every instance of that template, presented or not. In a list this multiplies: the Bites feed carried one hidden `Delete Bite` alert per card — 50 of them against 51 cards, including Bites the signed-in user has no right to delete — and they stayed in the DOM after navigating away from the feed. Wrap the overlay in `@if (isOpen()) { … }` and bind `[isOpen]="true"` inside, so the element is created when the action is invoked and torn down on `didDismiss`. Ionic presents an overlay that is rendered with `isOpen` already true, so nothing else has to change. Gating on ownership instead is weaker: it still pays the cost on the user's own list. See GitHub issue [#1327].
- **That open state has to identify the row, not just report that something is open.** A single component-level `isOpen` boolean read by every row in an `@for` opens **all** of the rows' overlays at once. They stack, the user only ever sees the topmost — the last row's — and each overlay carries its own row's `didDismiss` binding, so the action lands on the wrong record. In the Following list, clicking unfollow on the first account named and unfollowed the **last** one. Hold the pending record (`signal<PublicUser | undefined>`) instead of a boolean, and lift the single overlay out of the loop, bound to it: one alert per list rather than one per row, and the binding cannot drift from what was clicked. See GitHub issue [#1334].
- **A destructive confirmation's confirming button plays the `warning` haptic on release, and it replaces `release` rather than stacking on it.** The four alerts that guard a destructive action - delete Bite in `libs/bite-tribe-common/bite`, unfollow in `libs/bite-tribe/followers/page` and `libs/bite-tribe/profile/page`, and block in `libs/bite-tribe/profile/page` - give the confirming entry of their `buttons` a `handler` that fires `HapticsService.warning()`. A handler runs on the tap; the `didDismiss` hook these used before ran only once the alert had animated away, so the haptic arrived after the finger had left. `didDismiss` still performs the action, by role. Each `<ion-alert>` carries `btPressable="release-off"`: Ionic renders its buttons as `button.alert-button` in the light DOM, the shared listener plays `press` on both, and the modifier keeps it from adding `release` - so the confirming button plays `press` then `warning`, and the cancelling button plays `press` then nothing, because the tap that commits nothing must not feel like the tap that commits. `warning` (a heavy impact on iOS, `LONG_PRESS` on Android) is reserved for this and is not used anywhere else in either app. It is fired, not awaited, and `HapticsService` never rejects, so the delete, unfollow or block it precedes cannot be blocked by it. The button that opens the alert is an ordinary control and plays `press` and `release`. Deleting a Bite also raises a success toast, which plays its own `success` intent through `ToastService`; that is not a duplicate but two intents at two different moments, the tap and the outcome. See GitHub issues [#1636] and [#1747].
- **Feedback that has no toast and no Ionic overlay behind it has to fire its own haptic, from the tap rather than from the outcome.** Reacting to a Bite goes through `LikesComponent` in `libs/bite-tribe-common/bite`, which dispatches `saveLike` / `removeLike` and raises nothing: no toast carries a `success` intent for it. So `HapticsService.selection()` is played at the top of `onLikeSelected`, above the branch that picks save or remove, which is what makes it fire once per tap in either direction and once - not twice - when switching reaction type. Firing it from the store's eventual success instead would put the feedback behind a network round trip on an optimistic UI, and would go silent exactly when the write fails, which is the moment the tap most needs an answer. The reaction options in the popover are `ion-chip`s under `btPressable="release-off"`, so the shared listener plays `press` on touch-down and `selection` takes the place of `release` - one intent per tap. The chip that opens the popover is an ordinary control and plays `press` and `release`. What is seen goes with what is felt: choosing a reaction sets `poppedLikeType` in the same `onLikeSelected` call that plays `selection`, so the chosen emoji on the Bite's own chip pops - a 200 ms scale to 1.15 that settles - while the popover dismisses itself. It is the card's chip that pops, not the option tapped, because `dismissOnSelect` takes the option away. Taking a reaction back settles with no pop, nothing pops at rest, and under `prefers-reduced-motion: reduce` the state changes with no transform. No burst, particle or colour flash is added. See GitHub issues [#1637], [#1747] and [#1749].
- **A `position: fixed` surface is not covered by the app chrome's safe area.** `ion-content` inherits the bottom inset through Ionic, so content inside a page clears the Android navigation bar and the iOS home indicator without anyone asking. A fixed overlay is positioned against the viewport instead, which on an edge-to-edge Android build extends behind the navigation bar, and it has to subtract `env(safe-area-inset-bottom)` itself. The Bitemap drawer is the case: it is translated to its snap position in pixels measured from `window.innerHeight`, so its last row landed exactly on the navigation bar. Keep the JavaScript offset free of the inset — publish it as a custom property and let the stylesheet subtract `env(safe-area-inset-bottom, 0px)` from it — so the snap arithmetic stays testable and the inset stays a rendering concern. The map's `my-position` floating button solves the same problem with the same `env()`. See GitHub issue [#1392].
- **Alert button order is the rendered order, and the last button is the emphasised one.** `ion-alert` presents its buttons exactly as the array lists them; `role: 'cancel'` decides what `onDidDismiss` reports and the backdrop tap, never the position. Three or more buttons switch the group to `alert-button-group-vertical`, so the array order becomes top-to-bottom rows, and the photo-source sheet listing cancel first put it directly under the header where the first real choice is expected. Put cancel last in any sheet that offers a choice: the global `ios` mode then gives it the platform's dismissive treatment for free, because `.alert-button:last-child` is bold and every row already carries a hairline divider. Two-button confirm alerts are the exception the other way round - they stay in one horizontal row, where cancel first means cancel on the left. See GitHub issue [#1393].
- **A surface rendered in place of the router outlet gets no height.** `ion-app` renders itself as `.ion-page`: an absolutely positioned flex column with `justify-content: space-between`. A routed page is sized by the `.ion-page` the router outlet puts on it, so a component swapped in for `<ion-router-outlet>` is the one child that receives nothing. Its host collapses, the `ion-content` inside resolves its `height: 100%` against that auto-height host and lays out at zero, and any `min-height: 100%` in the light DOM has no definite height to resolve against either - so a panel written to be vertically centred centres inside its own text and `space-between` pins it to the top. Give such a host the sizing the outlet would have given it, `position: absolute; inset: 0`, rather than reaching for `100dvh` at the inner box. The App Check gate is the case, and it looked centred in Storybook the whole time, because a story root supplies the height `ion-app` does not. See GitHub issue [#1411].
- **An `[fullscreen]` content with no `ion-header` starts behind the status bar.** Ionic derives `--offset-top` from the header, so a content without one sits at `y = 0` and the top inset is nobody's job. The content has to carry it: `--padding-top: calc(1rem + var(--ion-safe-area-top, 0px))`, with the bottom counterpart for the navigation bar and the home indicator. Those variables are Ionic's mirror of `env(safe-area-inset-*)`, so one declaration covers the Android status bar and the iOS notch. Note that Ionic's own automatic bottom inset for a fullscreen content is applied by `ion-modal`, not by `ion-content`, so a bare content outside a modal never gets it. Same issue [#1411].
- **A native `input[type="time"]` cannot be pinned to one width.** Chrome takes the format for the control from the **browser's** UI locale, not the document's, and ignores `lang` on the input or any ancestor - so the same stored `15:00` lays out as `15:00` in a 24-hour locale and `03:00 PM` in a 12-hour one. `bt-opening-hours` sized its two boxes at a flat `110px`, which is the 24-hour natural width to the pixel (78px of control plus the 16px inline padding Ionic's outline fill adds on each side), so in a 12-hour locale the day period was clipped away and `18:00` read back as `06:00` - indistinguishable from a real `06:00`, and `00:00` from `12:00`. Give such a box `min-width` sized for the 12-hour form and `width: auto` beside it. The floor holds the common case; `width: auto` is what lets a longer day period (`a. m.`, `午前`) grow the box instead of losing characters, and it is required rather than implied, because `ion-input` is `width: 100%` by default and as a flex item that resolves against the whole row rather than the control's own intrinsic width. See GitHub issue [#1549].
- **A square-cornered border inside a rounded, clipped container leaves a gap.** `ion-card` clips its children to its own radius, which cuts a square border's corner arcs away instead of bending them. Give the inner element the same radius. A background fill hides the defect, which is why it usually surfaces only on an empty state. See GitHub issue [#1251].

## Toasts

**Every toast goes through `ToastService` in `libs/common/toast`.** No call site builds its own `toastController.create` options; a `no-restricted-imports` rule in `eslint.config.mjs` blocks `ToastController` everywhere except the service itself and its spec.

The service owns the four things the fourteen former call sites disagreed on, and the haptic that the same `outcome` now also drives:

| Decision | Value                                                |
| -------- | ---------------------------------------------------- |
| Position | `top`, for every toast in both apps                  |
| Colour   | `success` or `danger`, from a required `outcome`     |
| Duration | 5s for a success, 10s for a failure                  |
| Message  | A Transloco key, looked up by the service            |
| Haptic   | `success` or `error` intent, from the same `outcome` |

`outcome` is a required input, so a call site cannot raise an uncoloured toast. That was the actual defect in [issue #1305][#1305]: only the two Bite paths passed a colour and nothing anywhere passed `danger`, so a failed registration, settings save or bucket-list write rendered in exactly the same grey as a success. The outcome of an action was not encoded visually at all and had to be read out of the message text.

Four details worth knowing before changing it:

- **`top` is a footer decision, not a majority one.** Twelve of the fourteen sites presented at the bottom, but the shared page chrome in `libs/common/ui/page` renders a persistent `ion-footer` carrying the menu entries and the add button, and a bottom toast lands on it. The Bite creation toast also sits better above the full-width photo card.
- **Failures stay up twice as long, deliberately.** A success confirms something the user just did and only has to be noticed; a failure carries a recovery instruction that has to be read, and it arrives when the user has already moved on. Both durations derive from one constant.
- **`present()` never rejects and always settles.** Every overlay call is bounded by a 2s timeout and every failure swallowed, so a flow can `await` a toast without the toast becoming what that flow depends on. This is the [Current State - Known Issues](../current-state/known-issues.md) [#1219] guarantee, held once in the service instead of separately at each caller. A toast still on screen is dismissed before the next one, because Ionic stacks toasts at the same position.
- **The haptic sits alongside the toast, never in front of it.** `present()` fires the `HapticsService` intent for the outcome (`success` → `success`, `failure` → `error`) without awaiting it, before the overlay work, and swallows a throw or rejection from it. The haptic therefore plays even when the overlay fails, and it can never change whether the toast presents or when `present()` settles. No call site plays a `success` or `error` intent next to a toast itself; it would play twice. See issue [#1635].

A toast that leads somewhere passes an `action` instead, which replaces the dismiss button — the bucket-list save is the one example.

## Pressed State

Every pressable surface in bite-tribe gives way under the finger, on the same
frame as the `press` haptic (epic [#1740], issue [#1745]). The class comes from
the delegated listener in `libs/bite-tribe/shell/src/lib/press-feedback.ts` - see
`Haptic Feedback Rule` in [Architecture - Capacitor](../architecture/capacitor.md) - and the
look comes from `libs/bite-tribe-common/styles/_globals.scss`. Inside
`ion-content` the press waits to rule out a scroll, so scrolling a page never
presses what the thumb landed on (issue [#1872]); that rule lives with the listener
too.

| Phase   | Class         | What it does                                                    |
| ------- | ------------- | --------------------------------------------------------------- |
| Press   | `bt-pressed`  | `scale(0.97)` over 70 ms, and the surface's shade (below)       |
| Release | `bt-released` | Springs back over 240 ms on `cubic-bezier(0.34, 1.56, 0.64, 1)` |
| Cancel  | neither       | Returns over 120 ms `ease-out`, with no overshoot               |

The shade is the theme's existing shade of the surface's own colour, and no
token is added for it:

- A themed control (`color="..."`, so `.ion-color`) sets `--ion-color-base` to
  `--ion-color-shade`, which darkens a solid fill, an outline and a label alike.
- A solid `ion-button` or `ion-fab-button` without a colour takes
  `--background-activated`, the shade Ionic itself defines for that fill.
- An outline or clear `ion-button`, `ion-tab-button`, `ion-back-button` and
  `ion-menu-button` without a colour have no fill to shade, so they take
  `filter: brightness(0.88)`: the same 12%-toward-black step Ionic generates its
  `-shade` colours with, applied to whatever colour the theme gave them.
- `ion-chip`, `ion-item` and a `[btPressable]` surface are coloured by a surface,
  so they take the tint Ionic's iOS mode lays over a pressed row: an `::after`
  in `--ion-text-color` at 12% opacity, at `z-index: 2` because Ionic's own
  shadow content sits at 1. It darkens in light mode and lightens in dark. The
  pressed rule sets `position: relative` for it, which Ionic's chip, item and
  card already have; a `[btPressable]` on any other element should be positioned
  already, or its absolutely positioned children move while it is pressed.

Rules that hold the contract together:

- **Nothing changes at rest.** At rest the only addition is a `transition` on
  `transform`, which shows nothing until something transforms. No border,
  shadow, radius, size, variant or colour token changes.
- **Ionic's own pressed state is switched off, not stacked.** `.ion-activated`
  arrives about 100 ms after the finger and is held after it, so on top of
  `bt-pressed` it is a second, late change. On the same surfaces it is
  neutralised - the activated overlay, the clear and header buttons' 0.4
  opacity, the card's own scale, the FAB's scale - at zero specificity through
  `:where()`. A declaration from the page always beats a `:host(.ion-activated)`
  rule inside the component, and anything a component sets for itself still
  beats the neutraliser. Surfaces under `[btPressable="off"]` keep Ionic's
  state.
- **Only bite-tribe gets it.** `_globals.scss` is shared with the business and
  admin apps, so every rule is scoped under `.bt-press-feedback`, which only the
  bite-tribe listener sets. Those two apps keep Ionic's pressed state unchanged.
- **Reduced motion is one switch.** `--bt-press-scale` and
  `--bt-release-easing` are set on `.bt-press-feedback` and reset to `1` and
  `ease-out` under `prefers-reduced-motion: reduce`, so the press changes colour
  only and the release does not overshoot. A story shows the state by setting
  the same two variables on its wrapper, because it cannot set the media query.
- **Disabled surfaces show nothing.** The listener never gives them the class,
  so a press on one leaves it exactly as it was - the "dead" response that tells
  disabled apart from a miss.
- **An alert's buttons press by tint alone.** `ion-alert` is a scoped
  component, not a shadow one: its `.alert-button`s live in the light DOM, and
  Ionic's iOS pressed tint is the ordinary rule `.alert-button.ion-activated`
  with specificity (0,3,0), which the zero-specificity neutraliser cannot
  reach. Two rules under `.bt-press-feedback ion-alert` outrank it: one resets
  `.ion-activated` to the resting `transparent`, and the next, written after it
  so it wins when the late `.ion-activated` and `bt-pressed` are on a button
  together, gives `bt-pressed` the 12% text tint a pressed row takes. It also
  sets `transform: none`, overriding the general `.bt-pressed` scale: an iOS
  alert's buttons are square segments edge to edge inside the alert's rounded,
  clipped frame, and a shrinking segment would open gaps. A destructive button
  keeps Ionic's danger colour for its label. Ionic moves a presented inline
  alert to the document's overlay root, which is why the scope has to be the
  class on `<html>` and not a wrapper (issue [#1766]).
- **A card is one pressable surface, and its controls are not part of it.**
  The Bite card (`bt-bite`) and the BiteTrail card (`bite-trail`) carry
  `btPressable` on their `ion-card`, with `role="button"` and `tabindex="0"`,
  and open what they show from a click anywhere on it or `Enter` while the card
  itself has focus. A control inside the card - the interactive reaction chip,
  _Rate now_, _Edit_, _Delete_, the image retry, _View BiteTrail_, and the
  BiteTrail owner name, which carries its own `btPressable` - keeps its own
  action and press: the listener resolves the nearest surface, so the control
  presses and the card does not, and the card's handler ignores a click whose
  target sits inside one (`isFromCardControl` in `libs/common/utils`). Nothing
  else on the card is a link of its own; the photo and title no longer carry a
  separate click or `role="button"`. A read-only reaction chip refuses pointer
  input, so a tap on it is a tap on the card. Every host of `bt-bite` gets the
  whole-card click, including the admin app's new-restaurant page; only
  bite-tribe gets the press, because only its shell runs the listener (issue
  [#1765]).

`Components/Pressed State` in Storybook (`libs/bite-tribe/shell/src/lib/__specs__/pressed-state.stories.ts`)
shows rest, pressed, disabled and reduced-motion, in light and dark, for every
button fill, a chip, a list row and a card, and a destructive alert at rest
and pressed, in light and dark.

## Celebration Rule

A few firsts and a completion in bite-tribe are celebrated (epic [#1741]), and
since epic [#2012] a few round Bite counts and progress in the leaderboard's top
ten, and since issue [#2149] 4, 12, 26 and 52 weeks of posting in a row: one short confetti burst from the bottom of the screen, the moment's own
success toast, the `success` haptic that toast already plays, and the
`celebration` sound (epic [#1742], issue [#1846]) through the Sound Rule in
[Architecture - Capacitor](../architecture/capacitor.md#sound-rule). The ceiling is that burst, with one
exception: a thousandth Bite plays the grand burst instead. There is no
full-screen takeover, no modal and no mascot. Counts are celebrated rarely -
only at the milestones, with growing gaps between them - so an ordinary post
stays an ordinary post, and a rank is celebrated only for the user who
climbed.

Nothing that is celebrated is framed as something to lose. Epic [#1741] ruled
out streaks with every other pressure mechanic; since 19 November 2026 (epic
[#2034]) a streak is allowed, on the same terms: copy says what the user did
and never what they could lose, nothing reminds them before it ends, it
resets silently, and it cannot be frozen, repaired or bought back.

**Every celebration goes through `CelebrationService` in
`libs/common/celebration`** (issue [#1795]). `celebrate(moment, params?)` takes
one of eleven `CelebrationMoment`s - `first-bite`, `first-country`,
`onboarding-finished`, `first-follow`, `bite-trail-completed`, from issue
[#2031] `weekly-award-bites` and `weekly-award-liked`, from issue [#2013]
`bite-milestone`, `leaderboard-top-ten`, `leaderboard-overtake`, and from issue
[#2149] `posting-streak` - and
owns everything else:

| Decision  | Value                                                                                                        |
| --------- | ------------------------------------------------------------------------------------------------------------ |
| Confetti  | `canvas-confetti`, one burst from `{ x: 0.5, y: 1 }` straight up, 80 particles over 120 ticks, about 2 s     |
| Grand     | `CELEBRATION_GRAND_BURST`, a `bite-milestone` whose `count` is a multiple of 1,000. See below                |
| Colours   | `--ion-color-primary`, `--bite-tribe-color` and `--ion-color-secondary`, read from the document at fire time |
| Copy      | The moment's key in `CELEBRATION_MESSAGE_KEYS`, or `bite-milestone-thousand` for a thousandth Bite           |
| Haptic    | The `success` the toast plays. The confetti plays none                                                       |
| Sound     | `SoundsService.celebration()`, fired and not awaited, once per call. Silent mode and `Sounds` keep it quiet  |
| Analytics | `celebration_shown` with the `moment`, and `count` or `rank`, once per celebration that plays                |
| Window    | `CELEBRATION_SETTLING_WINDOW_MS`, 3 s: held moments wait it out and only the highest plays                   |

Details worth knowing before changing it:

- **It replaces the moment's toast; it never adds one.** A call site that
  celebrates raises no ordinary success toast of its own, and plays no haptic,
  so each moment stays one action with one reaction.
- **An overlay, never in the way.** The burst is drawn on a fixed,
  full-viewport canvas with `pointer-events: none`, appended to the document
  body rather than to a page, so it keeps running across a route change - a
  first Bite returns to home, finishing onboarding enters the app. The canvas
  is removed when the burst ends, and after `BURST_TIMEOUT_MS` (4 s) at the
  latest: `canvas-confetti` settles only when its worker reports the last
  frame, which can come late or never while the app is in the background or
  the renderer is starved. Past the bound the burst is reset and the canvas
  removed, so a stalled burst neither stays on screen nor holds the one-at-a-time
  flag and blocks every later burst ([#2039]).
- **Tertiary is left out of the colours.** `--ion-color-tertiary` sits a
  shade away from the page background in both modes (`#f1f1f1` on white,
  `#1c212b` on `#1a1c22`) and would draw invisible particles. The brand orange
  `--bite-tribe-color` takes its place.
- **One Bite, one celebration** ([#2013]). One post can earn several moments,
  and all but `first-bite` arrive from separate snapshots seconds after it:
  the `biteCount`, the leaderboard and, a few seconds later, the country. So
  `first-country`, `bite-milestone`, `posting-streak`, `leaderboard-top-ten` and
  `leaderboard-overtake` are _held_. The first held moment opens a settling
  window of `CELEBRATION_SETTLING_WINDOW_MS`; when it closes, only the highest
  moment raised in it plays, in the order of `CELEBRATION_PRECEDENCE`:
  `first-bite`, `first-country`, `bite-milestone`, `posting-streak`,
  `leaderboard-top-ten`, `leaderboard-overtake`. A streak milestone ranks below
  the round Bite counts and above the leaderboard, as decided on issue
  [#2149]. Of two raises of the same moment the later one wins.
  A `first-bite` plays at once and opens - or takes over - a window of its own,
  so every held moment in it is suppressed. A suppressed moment presents no
  toast, draws no burst, plays no sound and logs no `celebration_shown`. A held
  moment raised after the window closed opens a new one and plays on its own.
  The other moments play at once, window or not: three are direct reactions
  to a tap, and the two weekly awards come from the login snapshot, not from a
  Bite. The 3 s is a starting point, tuned on the reference devices
  in the epic's acceptance story; a held moment therefore plays about 3 s after
  its snapshot.
- **The grand burst, for thousands only** ([#2013]). A `bite-milestone` whose
  `count` is a multiple of 1,000 plays `CELEBRATION_GRAND_BURST` instead of
  `CELEBRATION_BURST`: both bottom corners fire inwards at 60° and 120°, then
  the bottom centre 250 ms later, 250 particles over 180 ticks, about 3 s. 50 of
  them are food emoji (`CELEBRATION_GRAND_BURST_EMOJI`: 🍜 🍕 🌮 🍣) drawn with
  `shapeFromText` and tumble on the way down like the paper confetti: the shot
  is not `flat`, which would slide them down upright ([#2017]); the rest are
  in the theme colours. A browser that cannot
  draw the emoji throws the rest of the burst all the same. Canvas,
  `pointer-events: none`, reduced motion and removal are as for the standard
  burst, with its own bound, `GRAND_BURST_TIMEOUT_MS` (5 s). Call sites never
  pass particle options; the moment and its `count` select the burst.
- **One at a time.** A celebration that starts while a burst is running still
  presents its toast but draws no second burst, and one that starts while the
  sound is still playing plays no second sound, because `SoundsService` drops a
  play inside its `SOUND_LENGTH_MS` window.
- **Reduced motion draws nothing.** Under `prefers-reduced-motion: reduce` no
  canvas is created; the toast, haptic and sound still mark the moment, since a
  sound is not motion. The in-app haptics switch reaches the toast's haptic as
  it reaches every other one, and does not touch the confetti; the `Sounds`
  switch silences the sound and nothing else.
- **One sound for every moment.** All ten moments play the same
  `celebration` sound; there is no sound per moment.
- **Never rejects.** A failure of the library, of the burst or of the sound is
  swallowed, the posture `ToastService.present()` holds.
- **Detected at the moment it happens, with no "seen" store.** Nothing is
  written to `Preferences`, the account or Firestore to remember a moment, so
  a second phone never replays one. The weekly moments are the exception: the
  two weekly awards ([#2031]) and entering the top ten ([#2015]) remember the
  week they played in `Preferences`, per account and device, so each plays at
  most once a week on a phone. A deliberate redo - deleting the only Bite
  and posting again, unfollowing everybody and following again, un-ticking
  and re-ticking the last Bite - may replay one, which the epic accepts.
- **Asked before the write, never inferred from the store.** Where "first"
  depends on what the user already has, the call site asks before it writes,
  because the write itself would count. The store cannot answer: it holds the
  user's own Bites only after My Bites or My Profile loaded them, and its
  `followingCount` is the server's, which trails the trigger by seconds. A first that cannot be told -
  signed out, or the read failed - is not taken for one.
- **Only this library imports `canvas-confetti`**, and only the consumer app
  calls it. Its spec fails if another file imports the library. Every call
  site is in a consumer feature library or in `bite-tribe/consumer-store`,
  never in `bite-tribe/store`: that one is loaded by the business, admin and
  creator apps too, and a celebration registered there fired in them (issue
  [#2427]).

`Tech/Celebration` in Storybook (`libs/common/celebration/src/lib/__specs__/celebration.stories.ts`)
fires the standard burst and the grand one in light and dark. The grand burst
is a `bite-milestone`, so it starts once the settling window has closed. It is kept out of the Loki run, because at
rest it is a single button and a captured burst would be random.

Where each moment is wired:

| Moment                 | Call site                                               | How "first" or "done" is decided                                                                                      | Issue   |
| ---------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------- |
| `first-bite`           | `BiteService.createBite`, post and post-and-add-another | `hasOwnBites()` before the create: the profile's `biteCount` when it counts a Bite, else one Firestore document       | [#1796] |
| `first-country`        | `celebrateProfileProgress$` in `ConsumerAppEffect`      | Each later snapshot of the user's own document that adds a `countryCodes` entry; none when the codes were empty       | [#1797] |
| `onboarding-finished`  | `OnboardingService.finish()`                            | Once the completion write succeeds                                                                                    | [#1798] |
| `first-follow`         | `followUser$` and `FollowSuggestionsService.follow`     | `followsAnyone()` before the write: one document of the user's own `following`                                        | [#1799] |
| `bite-trail-completed` | `setBiteTriedOutStatusEffect$`                          | `completesBucketlist`: the tick that brings `bucketlistProgress` from below 1 to 1, celebrated once the save succeeds | [#1800] |
| `bite-milestone`       | `celebrateProfileProgress$` in `ConsumerAppEffect`      | `reachedBiteMilestone`: a later snapshot whose `biteCount` crosses 5, 10, 50, 100 or a further hundred; the highest   | [#2014] |
| `posting-streak`       | `celebrateProfileProgress$` in `ConsumerAppEffect`      | `reachedPostingStreakMilestone`: a later snapshot whose `postingStreak.weeks` crosses 4, 12, 26 or 52; the highest    | [#2149] |
| `leaderboard-top-ten`  | `celebrateLeaderboardTopTen$` in `ConsumerAppEffect`    | `enteredTopTen`: a later **This week** snapshot newly lists the user, above the most they had unlisted; once a week   | [#2015] |
| `leaderboard-overtake` | `celebrateLeaderboardTopTen$` in `ConsumerAppEffect`    | `overtookInTopTen`: a later **This week** snapshot ranks the user higher after their count rose, above the one passed | [#2016] |

`first-country` was the first moment that is not a direct reaction to a tap:
the backend sets the country seconds after the post, so the store keeps the
user's own document listened to for the session. `bite-milestone` ([#2014])
reads the same listener, because `incrementBiteCountOnBiteCreate` raises
`biteCount` seconds after the post too: `celebrateProfileProgress$` compares
each snapshot with the one before and raises both moments from one listener,
never two. The first snapshot after sign-in only sets the baseline, a snapshot
that crosses several milestones raises the highest once, and a drop raises
nothing. `CelebrationService` writes a numeric `count` into the toast in the
document's language (`1,000`, `1.000`), while `celebration_shown` and the
choice of burst read the number. In the [#1801] pre-pass, that
listener sometimes never reached the effect on the web. The cause was
Capacitor's web plugin loader handing the Firestore listeners registered at
sign-in instances of their own, so removing one listener could remove another.
It is fixed by loading the plugin once at startup; see the Web Plugin Loading
Rule in [Architecture - Capacitor](../architecture/capacitor.md) and issue
[#1835].

`leaderboard-top-ten` ([#2015]) listens to `/meta/leaderboardWeekly` instead,
through `weeklyLeaderboard$` on the API, for the session from `loadedUser` to
sign-out: `rebuildWeeklyLeaderboard` rewrites it seconds after
`incrementBiteCountOnBiteCreate` counts the Bite, and every member may read
it. The listener is a second one, beside the user's own document, and bills
one read per rewrite of the board per open app. `celebrateLeaderboardTopTen$`
compares each snapshot with the one before; the first after sign-in only sets
the baseline. `enteredTopTen` answers the user's rank when the earlier snapshot
did not list them - or was of an earlier week - and the new one does, with a
weekly count above the most they can have had unlisted: the last place's count
on a full board, none on a board with places left or in a new week. A place
freed by someone who deleted Bites, deleted their account or went private
therefore celebrates nothing. `claimTopTenWeek` keeps the week in
`Preferences`, so a user who drops out and comes back in the same week is not
celebrated again. Only the **This week** board celebrates; **All time**
celebrates nothing. Right after the Monday reset one Bite can be enough, which
the epic accepts.

`leaderboard-overtake` ([#2016]) reads the same listener in the same effect and
opens no second one. `overtookInTopTen` answers the user's new rank and the
display name of the user directly below them when both snapshots are of the
same week and list the user, their rank improved, their own weekly count rose,
and the user below was above them before and now has strictly fewer Bites. A
tie, a climb made by somebody else losing Bites, and a new week answer nothing.
It is asked only when `enteredTopTen` answered nothing, so one snapshot never
celebrates both, and it remembers nothing: each Bite that passes someone plays
it. The name comes from the board entry's `displayName`, which
`weeklyLeaderboard$` now carries; an entry without one celebrates nothing.
Only the user who climbed celebrates - the user passed is told nothing.

**The share image names a first afterwards, by a different route.** The two
moments that belong to one Bite, `first-bite` and `first-country`, can be named
on that Bite's share image ([#1837], `UC-SBS` `R-34`). The composer does not ask
`CelebrationService`, which keeps nothing: `celebrationOf` in
`libs/bite-tribe/share-image/ui` works the moment out from the user's own Bites,
ordered by when they were posted, by the rule the table above applies. So a Bite
shared days later, or one whose celebration was missed, still says what it was.

**Acceptance.** [#1801] runs the checklist on the reference devices. A
simulator and web pre-pass against the emulators passed every row it could
reach - one burst per moment, the burst surviving navigation, taps reaching the
content under it, reduced motion drawing nothing - and measured the burst at
about 2 s rather than the 1 s first written here. Haptics, the feel of the
burst and frame rate on the budget Samsung are still for the devices; tune
`CELEBRATION_BURST` there and record the final values in this section.

## Desktop Layout

`PageChromeConfig.desktopLayout` opts a page into the desktop layout in `libs/common/ui/page`. It is off by default, so pages that do not set it are unaffected at every width.

When it is on and the viewport is at least 1024px: the content column widens from 720px to a 1440px cap, the first three menu entries and the add button move from the hamburger and the footer bar into the header, the footer bar is released, and the brand moves to the start of the toolbar. Below the breakpoint the page renders exactly as it did before.

The switch is a media query only — no resize listener and no component state — so both variants exist in the DOM at once and CSS decides which is shown.

**One exception: search results.** At desktop widths the search page renders Bite, City and Country results as the home feed's `bt-bite` cards, and every other width and category keeps the avatar list. Rendering both and hiding one would put a second component, and each card's rating modal, in the DOM for up to 50 results per page, so `SearchListComponent` follows a `matchMedia` listener instead and renders only one. The cards are read-only, because the search payload carries no likes. See GitHub issue [#1791].

The breakpoint is repeated as a SCSS variable in `page.component.scss`, `bite-list.component.scss`, `home.component.scss` and `search-list.component.scss`, and as a media query string in `search-list.component.ts`. Nothing shares them, so they have to change together. See GitHub issue [#1250].

## App Data In The Shared Page Chrome

`libs/common/ui/page` is `scope:common`, so it cannot import an app's store or its domain model, and the menu popover it opens is created by `PopoverController` rather than by a template — there is no host binding to thread a value through either.

App-owned data reaches it through an injection token in `libs/common/utils`, injected `{ optional: true }` so an app that binds nothing still gets the chrome. `APP_TITLE` is the plain-value case; `SIGNED_IN_ACCOUNT` is the reactive one and carries a `Signal`, because the session changes while the chrome stays mounted. Each app binds it in its shell — `provideBiteTribeShell` maps the store's own profile onto it — and `PageComponent` forwards it into `componentProps` as a computed signal, which is what keeps an already-open popover on the live value instead of the one it was opened with. See GitHub issue [#1260].

The account itself is reduced to `SignedInAccount` (display name and photo URL) rather than passed as a domain object, so the boundary carries the two fields the chrome renders and nothing that would pull a model into `scope:common`.

## Validation

Check every visual change in **both** light and dark mode. Most theming defects here are invisible in one of them. Storybook renders both and is the cheapest place to look.

## Related Pages

- [Implementation - Feature Patterns](feature-patterns.md)
- [Implementation - Storybook](storybook.md)
- [Architecture - Nx Workspace](../architecture/nx-workspace.md)

[#1219]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1219
[#1250]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1250
[#1791]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1791
[#1251]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1251
[#1260]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1260
[#1267]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1267
[#1305]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1305
[#1327]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1327
[#1334]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1334
[#1392]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1392
[#1393]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1393
[#1411]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1411
[#1549]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1549
[#1635]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1635
[#1636]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1636
[#1637]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1637
[#1696]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1696
[#1740]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1740
[#1745]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1745
[#1741]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1741
[#1747]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1747
[#1749]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1749
[#1765]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1765
[#1766]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1766
[#1795]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1795
[#1796]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1796
[#1797]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1797
[#1798]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1798
[#1799]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1799
[#1837]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1837
[#1742]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1742
[#1846]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1846
[#1800]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1800
[#1801]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1801
[#1835]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1835
[#1872]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1872
[#2022]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2022
[#2039]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2039
[#2012]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2012
[#2013]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2013
[#2014]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2014
[#2015]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2015
[#2016]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2016
[#2017]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2017
[#2031]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2031
[#2034]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2034
[#2149]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2149
[#2427]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2427
