# Implementation - Feature Patterns

## Purpose

Feature patterns describe the preferred shape for implementing user-facing behavior.

## Page Layer

Page libraries own visible behavior and route-level integration.

They commonly contain:

- Standalone Angular/Ionic components
- Template control flow with `@if` and `@for`
- `input()`, `output()`, and `computed()` signals
- Containers that bind route/service data to presentation components
- Integration services that handle navigation and workflow decisions

## Container Pattern

Containers should stay thin.

They should:

- Read route state or service signals
- Pass data into the component
- Route component outputs back into the integration service
- Avoid owning business rules directly

**A presentational component never consumes a service.** No data-access service, no injected handler token, no `ModalController`, no Capacitor plugin — not even indirectly through a provider the page component supplies. A `type:ui` component takes inputs and emits outputs; the container routes those outputs into the integration service, which owns the work. Two gate inputs make this workable for optional behavior: an `enable*` flag so a surface that does not handle an output shows no control for it, and the data itself as an input.

The Bite photo retry is the reference example: `bt-bite-image-status` takes `bite`, `userId`, and `enableRetry`, and emits `retryImageUpload`; the card and the details page pass it through; the containers hand it to `HomeService`, `ProfileService`, or `DetailsService`, which find the local copy, present the picker when it is gone, and call data-access. Presenting a modal is a workflow decision and belongs to those services, never to the component that raised the request.

## Service Pattern

Integration services should own workflow decisions such as:

- Navigation
- Modal and alert orchestration
- Save/delete/update flows
- Calling feature data-access services
- Coordinating user actions that touch multiple dependencies

## Data-Access Pattern

Data-access libraries should own:

- Feature-local Angular resources
- Firebase callable wrappers
- Firestore reads that are local to the feature
- Feature-local request and result types
- Mapping remote payloads into feature-ready shapes

### Reading A Resource

`ResourceRef.value()` throws a `ResourceValueError` once its resource is in an
error state, and `defaultValue` does not cover it — the value computed throws
before the default is consulted. Read from a template, that throw aborts the
whole binding update for the element: every input after it silently never runs,
so the surface freezes in whatever state it was in, usually a loading skeleton,
with nothing on screen to explain it. This is what left the Bite details page
loading forever in [issue #1232][#1232].

- A resource whose loader can reject is exposed through `resourceValue(...)`
  from `libs/common/utils`, never as `resource.value()`, and never straight off
  the resource in a template, a params function, or a computed.
- The failure is reported separately with `resourceFailed(...)`, so the surface
  gets a terminal state — an error card, a blocking alert — rather than a
  loading state that never ends. An unreadable list is not an empty one: saying
  "no followers yet" or "no Bites in this trail" states something untrue.
- A loader that catches everything itself can never enter the error state, and
  its value is safe to read directly. Say so in a comment where it is caught,
  so the exception is verifiable rather than looking like an oversight.
  `search`, `leaderboard` and the details-page position loader are the current
  examples.

## Shared API Pattern

Use `libs/bite-tribe/api` for shared Firebase, Firestore, and Storage operations that multiple features consume.

Do not duplicate shared Firebase access logic inside unrelated feature libraries.

## Choosing A Form Mechanism

**New forms use Signal Forms (`@angular/forms/signals`).** The API is public and stable as of Angular 22, the workspace is signal-first, and the API works with Ionic's inputs through `[formField]` with no adapter. The business menu editor (`libs/bite-tribe-business/edit-menu/page`) is the reference: a signal model, a `form()` schema with `required` and `min`, `[formField]` bindings on `ion-input` and `ion-toggle`, and an explicit Save that appears once the form is `dirty` ([#1377]).

- **Save on an action, not from an effect on the value.** An effect that writes whenever the model changes saves every half-typed state, and in the menu editor, where a save then also left the page, it threw the owner out mid-word. Show Save and Cancel while `form().dirty()`, emit from the Save handler, and put the stored value back with `form().reset(value)` on Cancel.
- **Follow the stored value only while the form is not `dirty`.** An effect that copies a reloaded input into the form must skip when the user has an edit in progress, and should write through `reset(value)` inside `untracked()` so the form stays pristine. Refilling on any other condition, such as "the field is empty", fights the user and hides `required`. An edit the stored value now holds is no longer an edit: reset it too, which is how Save and Cancel go away after a save that re-reads the data. Return early when the form is pristine and already holds the stored value - `reset(value)` writes a new value object, so an effect that resets unconditionally re-triggers itself forever.
- **Debounce in the schema, not by hand.** `debounce(path, ms)` delays the write to the model, so effects and validators reading the model see only the settled value. Do not wrap a signal-form field in RxJS `debounceTime` or a timer.
- **Async validation uses `validateAsync` or `validateHttp`.** Give them their own `debounce` option rather than debouncing the input. Call `reloadValidation()` when external state changes the answer without the value changing. This replaces the reactive-forms pattern of `updateValueAndValidity` described below.
- **Read one error with `getError(kind)`** instead of searching the `errors()` list.
- **An existing reactive form stays reactive.** When you extend a feature that already has a `FormGroup`, keep the classic API there; do not mix the two inside one form. Migrating the remaining reactive forms is a separate decision, not something to do on the side of an unrelated change.

## Signals And Reactive Forms

Effects that write to a reactive form need care. These have all caused real defects.

**Wrap form writes in `untracked()`.** An `effect` tracks every signal read while it runs, including signals read indirectly. `patchValue` runs the control's validators, so a validator that reads a signal makes the effect depend on it. The effect then re-runs whenever that signal changes, patches again, and loops — which can mean an endless stream of backend requests.

```ts
effect(() => {
  const profile = this.profile();
  untracked(() => this.form.patchValue({ ... }, { emitEvent: false }));
});
```

**Never let an async prefill overwrite user input.** Profile data resolves after the form renders, so a prefill effect can land while the user is already typing. Guard on `dirty`:

```ts
if (this.form.dirty) {
  return;
}
```

**Guard stale async results against the latest request, not against other state.** A "discard if the value changed" check that compares against a signal fed by a _different_ stream will discard fresh results whenever the streams land out of order, leaving the UI stuck in its pending state forever. Track the most recent request and only discard when a newer one has superseded it.

**Reflect external state into the form through a validator, not `setErrors`.** A manual `setErrors` is wiped the next time the control's value updates, because Angular re-runs validation and finds no validators. A validator re-derives the error on every value change instead. Trigger it with `updateValueAndValidity({ emitEvent: false })` when the external state changes. This is how Ionic's native invalid styling is driven; see [Implementation - Ionic Patterns](ionic-patterns.md).

## Header Loading Indication

`ta-page` accepts a `loading` flag that reports a background load without taking content off the screen:

```html
<ta-page [loading]="isReloading()"></ta-page>
```

It renders an indeterminate `ion-progress-bar` over the toolbar's 3px bottom separator, so turning it on never changes the header height or reflows the content below it.

One detail is easy to get wrong and made the bar invisible during development: `ion-toolbar` carries `z-index: 10` and its own box includes the separator, so the bar needs a higher `z-index` or the toolbar paints over it and only the plain separator shows. Colours are Ionic's defaults, which resolve to the app's primary on a theme-adaptive track.

**A page that shows a skeleton or a spinner runs the header bar at the same time.** The bar is bound to the same condition as the placeholder, so the two appear and disappear together and the header always says whether the page is busy:

| Page         | Placeholder            | Bound condition      |
| ------------ | ---------------------- | -------------------- |
| Home feed    | Bite skeleton list     | `showBiteSkeleton()` |
| My Bites     | Bite skeleton list     | `showBiteSkeleton()` |
| Profile      | `profile-skeleton`     | `showSkeleton()`     |
| Bite details | Inline skeleton fields | `!bite()`            |
| Restaurant   | Inline skeleton fields | `isLoading()`        |
| Leaderboard  | `leaderboard-skeleton` | `isLoading()`        |
| Countries    | `leaderboard-skeleton` | `isLoading()`        |
| Gallery      | Spinner                | `loading()`          |
| Followers    | Spinner                | `isLoading()`        |
| Search       | Spinner                | `isLoading()`        |
| About        | Inline count skeletons | `loading()`          |

This is deliberately additive: it does not change when a placeholder appears. Field-level indicators stay out of it — a deferred image placeholder, an upload spinner inside a form control, or a spinner inside a button report their own element, not the page.

The end state is that a reload of content already on screen reports itself only through this bar instead of replacing that content with a placeholder. Adopting it is the first half of that move. See GitHub issue [#1168].

About already works that way. Its two counts live in a root service and refresh on every entry; a count that has no value yet holds its skeleton, while a count already on screen stays there and only the bar runs. The refresh starts when the page is created, not in an Ionic view lifecycle hook: re-entering a pushed page was observed not to raise `ionViewDidEnter` reliably, and the user count stayed stale. See GitHub issue [#2072].

The Leaderboard and its Countries page work that way too. Every ranking that loaded is kept in the root data-access service by board, so re-entering the page or switching back to a board shows the ranking it had while the refresh runs, and only the bar says so. Only a board that never loaded shows `leaderboard-skeleton` (`isFirstLoad()`: loading, and nothing loaded for that board). A failed refresh keeps the ranking on screen; a failed first load reads as an empty ranking. See GitHub issue [#2081].

My Bites renders the Home component, but its condition has to follow its own read. It used to pass the feed's `loading.home`, which never covered that read, so the page showed its empty state until the Bites arrived. It now binds `loading.ownBites`. That flag is raised on `routerNavigationAction` for My Bites and My Profile, before the page renders, and cleared when the read succeeds or fails. See GitHub issue [#2073].

## Entry Feedback Contract

**An action whose result is a page change reports the wait on the control that was used.** A route is not free: a guard can be a network round-trip and the page itself is a lazy chunk, so the seconds between the tap and the new page are seconds the old page still owns. Leaving them unanswered reads as a dead button and invites a second tap.

The pattern is the sign-in one from [Architecture - Auth](../architecture/auth.md), applied to navigation:

- The pending flag lives in the integration service that owns the navigation, raised before the call and lowered in a `finally`, so a guard that redirects elsewhere or a failed navigation never leaves the control locked.
- The control locks behind a spinner and a pending label, and the page runs the header progress bar with it.
- The handler guards itself in code as well. The disabled control already blocks a second click, but a tap can be queued between the click and the flag turning on.

`ta-page` carries this for its add button through `addButtonPending`:

```html
<ta-page [addButtonPending]="createBitePending()" [loading]="createBitePending()"></ta-page>
```

Create Bite is the first case: `new-bite` is behind `freshSessionGuard`, which force-refreshes the ID token, plus the Bite page chunk. See GitHub issue [#1287].

## List Windowing

**A list whose data arrives as one payload still renders in pages.** The callables and Firestore reads behind the feeds return the whole result set, so nothing is saved by paging the request — but rendering all of it mounts every row and starts every image request in one frame, which is what makes a large result set feel like a stall.

The window is client-side and always looks the same:

```ts
const PAGE_SIZE = 50;

displayedItems = computed(() => this.items().slice(0, this.currentPage() * PAGE_SIZE));
hasMore = computed(() => this.items().length > this.currentPage() * PAGE_SIZE);
```

`hasMore` gates an `ion-infinite-scroll`, whose `ionInfinite` handler raises the page and then calls `event.target.complete()`. The page counter resets to 1 whenever the underlying set changes — through the handler that changes it (home's search input) or through a `linkedSignal` on the source when the set arrives as an input (search results).

| Surface     | Windowed by                                 | Reset trigger        |
| ----------- | ------------------------------------------- | -------------------- |
| Home feed   | `home.component` over filtered Bites        | search input handler |
| Profile     | `profile.component` over Bites/Trails       | page load            |
| Search list | `search-list.component` over sorted results | new `results` input  |

List images carry `loading="lazy"` and `decoding="async"`, so rows below the fold cost nothing until they scroll in. The three are complementary and bound different resources: the window bounds the DOM, `loading` bounds the network, `decoding` keeps a batch of decodes from landing in one frame.

`decoding="async"` earns its place on the large images — the Bite card's 220px dish photo is the case it is for. On small avatars the decode is cheap enough that the browser's `auto` default behaves much the same; it is harmless there, not a win.

A view that needs the complete set reads the unwindowed signal — search's map plots every marker while its list pages.

**The window itself does not get a Storybook story.** `ion-infinite-scroll` is invisible at rest — it only renders a spinner while loading — so a story large enough to have a second page shows nothing the ordinary result story does not, at the cost of two Loki references of a full page of near-identical rows. Cover paging in unit tests, which can assert the row count and the reset. `Components/Bite List/Has More` is not a counter-example: `bt-bite-list` takes `hasMore` as an input, so it shows the affordance with two Bites rather than a full page.

## Image Pattern

For Bite images, prefer this display fallback:

```text
imagePath || image || ''
```

`imagePath` often contains the usable Firebase Storage download URL.

## Choosing And Ordering Bites

A surface that builds an ordered list of Bites uses the shared `bite-sequence`
component (`libs/common/ui/bite-sequence`), never a picker of its own: the
chosen Bites in order, numbered, each moved with up and down and removed on its
row, and below them a search whose results are added one at a time. A city
landing page in the admin app and a BiteTrail in the Bite Creator app both build
on it (issue [#2330]).

The host owns the list, the search and the order, and the component only shows
them. It searches in one of two ways: by default a term is submitted once it has
`minSearchLength` characters, which suits a callable such as `searchBites`; with
`live` every keystroke is a `termChange`, which suits a list the host already
holds, such as an account's own Bites. A host that searches its own list
should list nothing for an empty term and cap what it lists, as the creator form
does with 20: the component renders every result it is given. Matching an
account's own Bites stays in the client because a server could not read fewer of
them, Firestore having no match on part of a word. `requirePhoto` refuses a Bite without a
photo, and `full` withdraws the search once no more may be added.

Its labels are the `bite-sequence-*` keys, carried by every app that uses it.

## Related Pages

- [Implementation - Performance Guidelines](performance-guidelines.md)

- [Architecture - Data Access](../architecture/data-access.md)
- [Architecture - State Management](../architecture/state-management.md)
- [Implementation - Code Map](code-map.md)

[#1168]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1168
[#1232]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1232
[#1287]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1287
[#1377]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1377
[#2072]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2072
[#2073]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2073
[#2081]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2081
[#2330]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2330
