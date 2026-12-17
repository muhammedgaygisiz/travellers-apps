# Implementation - Testing

## Purpose

Testing should prove the changed contract with the smallest reliable command.

## Default Validation Order

1. Identify touched projects with `git diff --name-only`.
2. Read the nearest `project.json` for the actual Nx project name.
3. For narrow library changes, prefer the direct Vitest command against the project's own `vite.config.mts`.
4. Run focused Nx tests when the project graph behavior itself needs coverage or when a target has no direct equivalent.
5. Fall back to direct Vitest when Nx is silent, slow, or blocked by project graph issues.
6. Run specialized validation for Firebase Functions, locale JSON, Storybook, or native sync when the touched files require it.
7. Finish with `git diff --check`.

## Focused Nx Test

```bash
NX_DAEMON=false npx nx test "<project-name>"
```

Run one Nx target at a time. Do not pass `--runInBand`: it is a Jest flag, and Vitest refuses it.

If Nx starts without useful output for roughly 10 seconds, stop it and use the direct command for the touched project. Report that Nx was bypassed because of the recurring silent startup/project-graph stall.

## Where The Test Target Comes From

The Angular apps and libraries run their unit tests on Vitest 4 with the AnalogJS Angular plugin (issue [#2507]); until then they ran on Jest with `jest-preset-angular`. `project.json` declares no test target. The `@nx/vitest` plugin infers one `test` target per project from the `vite.config.mts` in the project root, and `nx.json` `targetDefaults.test` carries the shared cache inputs, `passWithNoTests`, and two configurations:

- `ci` turns on coverage with the Cobertura report Codecov reads, and two workers per project.
- `coverage` turns on coverage with a text report. The pre-push hook and `npm test` use it.

Every `vite.config.mts` is two lines: it calls `angularVitestConfig` from `tools/vitest/angular.preset.mts`, which holds the whole configuration. Change the preset, not a project's config. Read [Architecture - Nx Workspace](../architecture/nx-workspace.md) for the inference rule and the excluded roots.

The Cloud Functions project, `apps/bite-tribe-firebase/functions`, still runs Jest with `ts-jest` through its own `nx:run-commands` target, and so do the emulator and rules suites. That is why `jest`, `ts-jest` and `@types/jest` remain in the root `package.json`.

Consequences for validation:

- `nx show project <name>` is the only accurate view of a `test` target. Reading `project.json` will show you no test target at all.
- The Nx target runs `vitest` with `cwd` set to the project root, so the direct fallback below runs the same Vitest that Nx runs.
- `npx vitest run` at the workspace root runs every project at once through the root `vitest.config.mts`. It needs more memory than a laptop has to spare; prefer one project at a time.

### Type Checking

Vitest strips types without checking them. Under Jest, five projects ran their specs through plain `ts-jest` without `isolatedModules`, which type-checks every spec, so a type error failed the run: `model`, `app-settings`, `media-location`, `push-notifications` and `social-share`. Some depend on it: the `model` specs (issue [#1080]) are compile-time assertions with nothing to check at run time. Their `vite.config.mts` passes `{ typecheck: true }` to the preset, which runs `tsc --noEmit` on the project's `tsconfig.spec.json` before the specs (`tools/vitest/typecheck.ts`); a type error fails the run. The projects on `jest-preset-angular` were never type-checked by their tests and still are not; the app builds catch their errors.

### Shared Setup Files

`tools/vitest/setup-workspace.ts` runs before every project's own `src/test-setup.ts`:

- It replaces `fetch` with a mock that resolves `{ ok: true }` with an empty `json()`.
- It stubs `ResizeObserver`, which jsdom lacks.
- It sets Ionic's asset path to the jsdom origin (issue [#1814]). An `ion-icon` whose name was not registered through `addIcons()` resolves `svg/<name>.svg` against that path. Left empty, jsdom rejects the base URL, and every such icon printed a stack trace and an Ionicons warning: about 4 900 of each in one CI run. With the path set, the lookup reaches the `fetch` mock and the icon renders empty, without logging.

A project's `src/test-setup.ts` imports `setupZonelessTestEnv` or `setupZoneTestEnv` from `tools/vitest/setup-env`. The zoneless one also provides an `ErrorHandler` that rethrows, as `jest-preset-angular`'s did, so an error inside a component fails the spec instead of being logged.

### Node Module Mocks

Jest replaced a package with the folder of the same name in the workspace `__mocks__` directory without a `jest.mock()` call. Vitest has no such rule, so `setup-workspace.ts` registers each of those folders with `vi.mock()` for every spec (`leaflet`, `swiper`, `memoizee`, the Capacitor plugins and others). A new folder in `__mocks__` does nothing until it is added to that list. Two of them stand in for packages that ship only ES modules (issue [#2444]):

- `uuid` answers `v4` with Node's `randomUUID`. A spec that needs a fixed id still mocks `uuid` itself.
- `leaflet.markercluster` exports a `MarkerClusterGroup` mock. `position-camera.spec.ts` runs the real plugin with `vi.unmock`, and stubs `matchMedia` and `Element.getAnimations`, which the plugin calls and jsdom lacks.

Do not write a bare `vi.mock('<package>')` for a package on that list. In Jest it picked up the folder; in Vitest it replaces the folder's mock with an automock of the real package.

### Writing Specs For Vitest

Three differences from Jest that each broke specs during the move:

- `vi.mock()` is hoisted above the imports. A factory that reads a variable declared in the spec fails with `Cannot access '<name>' before initialization`; declare that variable with `vi.hoisted(() => ...)`.
- `vi.fn` takes one type argument, the function type: `vi.fn<typeof getDistance>()`, not Jest's `jest.fn<ReturnType, Args>()`.
- Vitest has no `done` callback. Return a promise instead: `it('...', () => new Promise<void>((done) => { ... }))`.

## Direct Vitest Fallback

Find the touched project's `vite.config.mts` in its root, then run it directly.

For small Angular/Ionic library edits, this direct Vitest path is acceptable as the primary validation command. It runs the project's own configuration while avoiding the recurring Nx daemon/project-graph startup stall.

Examples:

```bash
npx vitest run --config libs/bite-tribe/profile/page/vite.config.mts
npx vitest run --config libs/bite-tribe/api/vite.config.mts
npx vitest run --config libs/bite-tribe/search/data-access/vite.config.mts
```

Add a spec file's path to run only that file.

## Other Checks

| Change Type                      | Check                                                                            |
| -------------------------------- | -------------------------------------------------------------------------------- |
| Firebase Functions               | `npm run build` and `npm run lint` from `apps/bite-tribe-firebase/functions`     |
| `firestore.rules`                | `npx nx firebase-test-rules bite-tribe-firebase`                                 |
| Locale JSON                      | Parse all touched locale files with Node                                         |
| Storybook UI                     | `npm run build:storybook`; add direct `npx loki test` when visual output matters |
| Consumer app E2E                 | `NX_DAEMON=false npx nx e2e bite-tribe-e2e`                                      |
| Business app E2E                 | `NX_DAEMON=false npx nx e2e bite-tribe-business-e2e`                             |
| Admin app E2E                    | `NX_DAEMON=false npx nx e2e bite-tribe-admin-e2e`                                |
| Bite Creator app E2E             | `NX_DAEMON=false npx nx e2e bite-tribe-creator-e2e`                              |
| Capacitor native wrapper changes | `npx cap sync android` or the relevant Capacitor sync target                     |
| Markdown/docs                    | `git diff --check`                                                               |

## Playwright E2E

There are four Playwright projects, one per web app:

| Project                        | App                   | Dev server | Suite scope               |
| ------------------------------ | --------------------- | ---------- | ------------------------- |
| `apps/bite-tribe-e2e`          | `bite-tribe`          | `:4200`    | Consumer app journeys     |
| `apps/bite-tribe-business-e2e` | `bite-tribe-business` | `:4300`    | Business app journeys     |
| `apps/bite-tribe-admin-e2e`    | `bite-tribe-admin`    | `:4600`    | Admin app journeys        |
| `apps/bite-tribe-creator-e2e`  | `bite-tribe-creator`  | `:4700`    | Bite Creator app journeys |

Playwright is the only supported E2E framework. Put new consumer, business- and admin-app E2E scenarios in Playwright. The admin suite exists since issue [#1952]; it signs in as the seeded operator `admin@test.com` and starts with creating a restaurant from a blank form. It serves the admin app on `:4600`, not the admin `serve` target's `:4500`, which the emulator suite reserves for its logging port. The legacy Cypress business project has been removed; do not reintroduce Cypress or `@nx/cypress` during later Nx migrations. The creator suite exists since issue [#2130]; it signs in with an account holding no role, and with a `business` account, and creates a BiteTrail with each.

All four E2E targets start the Firebase emulators and their app's Angular dev server before running browser tests. Use them when validating launch-critical flows such as login, registration, creating a Bite, or maintaining a Restaurant through the real UI.

The four suites share **one** emulator stack (`bite-tribe-firebase`, same ports, same `.firebase-export` seed). They are kept as separate projects, and as separate CI jobs, so they never contend for those ports. The consumer suite is further split into three Playwright shards, each on its own runner with its own emulators; see [CI Pipeline](ci-pipeline.md#the-consumer-e2e-suite-runs-as-three-shards). Never run them at the same time.

Each suite owns its own `src/support` helpers and page objects. That duplication is deliberate: a business or admin journey must not be able to break another app's suite.

### Run It Serially Locally

`nxE2EPreset` sets `workers: 1` and `retries: 2` only when `CI` is set. Locally there is no `CI`, so Playwright defaults to CPU/2 workers and runs every spec in parallel against **one** Firebase emulator and the **same** seeded users. That is flaky: specs pass individually and fail together.

Run the suite serially when a local result has to be trustworthy:

```bash
npx nx e2e bite-tribe-e2e --workers=1
npx nx e2e bite-tribe-business-e2e --workers=1
npx nx e2e bite-tribe-admin-e2e --workers=1
npx nx e2e bite-tribe-creator-e2e --workers=1
```

To reproduce one CI shard of the consumer suite, add its `--shard`, for example `npx nx e2e bite-tribe-e2e --workers=1 --shard=2/3`.

A local red suite is not evidence of a regression until it has been reproduced serially. Do not draw conclusions by comparing a parallel full-suite run against a single `--grep` run: those differ in more than the code being tested.

### Emulator Recovery

An aborted run leaves the emulators holding their ports while the emulator UI on `4000` is gone, so Playwright can neither reuse nor restart them and the next run fails with `Could not start Firestore Emulator, port taken`.

```bash
npx nx firebase-kill bite-tribe-firebase
```

Never run two E2E suites at once — including `bite-tribe-e2e` alongside `bite-tribe-business-e2e`, `bite-tribe-admin-e2e` or `bite-tribe-creator-e2e`. They share the emulator ports, and the results of both become meaningless.

### A Long-Lived Emulator Drifts

The emulator keeps every write until it is restarted, and the `--import`
seed is only what it started from. A spec whose precondition is what an
account does _not_ own therefore fails against an emulator that has been used
for a day of manual work, without anything being wrong with the code.

The case that has actually cost time: `maintain-restaurant.spec.ts` asserts
that the business account's restaurant list is _empty_ before checking that a
restaurant belonging to somebody else is refused. The seeded restaurant
`Sam's` carries no `ownerUserIds` in the export, so any earlier session that
claimed or assigned it to `organisation@test.com` leaves that row on the list
and the spec red.

Restart the emulators from the seed before believing that red, and check the
state rather than the spec:

```bash
curl -s -H 'Authorization: Bearer owner' \
  'http://127.0.0.1:8080/v1/projects/bite-tribe/databases/(default)/documents/restaurants'
```

The same applies to what a suite leaves behind. `/tableTokens` is top level
and shared by every restaurant, so a floor-plan journey deletes the codes it
minted along with the plan — see `apps/bite-tribe-business-e2e/src/support/floor-plan.ts`,
which reads the tokens off the tables rather than from what the test asserted,
so a run that fails half way through still cleans up after itself.

## Loki Visual Regression

Storybook visual regression uses the upstream `loki` package from `oblador/loki` directly.

Target command contract:

```bash
npx loki test
npx loki update
```

Expose these through repository scripts and use those scripts in CI. Do not register `nx-loki`, infer Loki targets, or route Loki through `nx run-many`. Preserve the existing reference-update pull-request workflow when replacing the invocation.

Two boundary details keep direct Loki working against the Angular Storybook 11 host; do not remove them without a replacement:

- `tools/loki.mjs` serves the built Storybook and points Loki at `host.docker.internal`, so the same `loki:*` script works locally and in CI regardless of the machine's network interfaces.
- `apps/storybook-host/.storybook/loki-getstories-shim.ts` re-exposes the `storyStore.raw()` method that Loki 0.35's story enumeration expects but Storybook 10 removed. Without it, `loki test`/`loki update` fail with "Unable to get stories".
- `apps/storybook-host/src/assets/fonts/noto-color-emoji-subset.woff2` is a self-hosted Noto Color Emoji subset loaded only in Storybook (via `.storybook/preview-head.html`), so references show consistent colour emoji regardless of the Docker Chrome's installed fonts. `'Noto Color Emoji'` is listed in the app emoji font stack (`theme/variables.scss`); production ships no `@font-face` for it, so production emoji rendering is unchanged. Extend the subset (see the font folder README) if a new story renders a new emoji.
- Outfit, the apps' typeface, is the copy bundled in `libs/bite-tribe-common/assets/fonts/`, which `.storybook/main.ts` serves at `/assets/fonts/` as the app builds do, so references render in Outfit with no request leaving the served build.
- `.storybook/main.ts` serves `flag-icons`' SVGs at `/flags/`. The Vite builder does not copy the files a Sass-variable `url()` points at, and every story with a flag fails on the missing requests without it (issue [#2451]).
- `loki.config.js` sets `fetchFailIgnore` to ignore failed requests from every host except the served Storybook build. Loki fails a story on any failed request, and stories legitimately load third-party resources (OpenStreetMap tiles, remote images) that visual references must not depend on. A genuinely missing bundled asset (same origin) still fails. Note: references stay deterministic only while those external resources render consistently; mock them in stories if that becomes flaky.

### Operating Loki

Seven behaviours that have each cost a wrong conclusion at least once.

**Build Storybook with `--skip-nx-cache` before every Loki run.** A build that
reports `Cache: 1/1 hit` can hand Loki the previous UI. Loki then validates a
build that predates the change and reports PASS, or fails against references it
should have matched. On 2026-09-11 `npm run build:storybook` hit the cache
immediately after three source files changed, and `grep -rl` on the built bundle
found none of the new markup.

Until [issue #1815][#1815] the cache key genuinely left things out: every business
and admin story and the components they render, the brand characters, and
`libs/bite-tribe-common/styles`. That issue closed those gaps, and CI now relies
on the cached build (see [CI Pipeline](ci-pipeline.md#loki-runs-only-when-a-story-is-affected)).
The rule stands locally anyway, because the 2026-09-11 record does not say which
files changed, so it cannot be shown that the gap explains it. Delete the
directory, build with `npm run build:storybook -- --skip-nx-cache`, and confirm a
token from the change is actually in `dist/storybook/storybook-host` before
trusting a Loki result.

**A story is captured in print media with `parameters: { loki: { media: 'print' } }`.**
The story's `loki` parameters are merged over Loki's tab options, where the key is
`media`; `chromeEmulatedMedia` is only the name of the command-line option, and as
a story parameter it is ignored without a warning, so the reference is an ordinary
screen capture. Look at a new print reference before trusting it: it should show
no app header and no buttons. Print-media captures guard a printout against
going blank (issue [#2230]): a print-media capture of the menu code view came out
empty exactly when Chrome printed a blank page. They do not paginate; checking page
breaks still needs a headless print-to-PDF of the story.

**Use `loki:approve`, not `loki:update`, to accept a diff.** `tools/loki.mjs`
forwards its command straight to the upstream CLI with no story filter, so
`loki update` re-captures **every** story and rewrites references that were never
in the failure set. A reference that was passing is silently rebaselined along
with the one being fixed, which can bless a real regression that nobody looked
at. `loki approve` promotes only what is sitting in `.loki/difference`. If
`loki:update` has already been run, restore the references that were not part of
the failure set before committing.

**`loki approve` after a filtered test run deletes every reference outside the
filter.** It reconciles the reference directory against the stories of the _last_
run, so a run narrowed with `--storiesFilter` leaves it believing the rest of the
suite no longer exists. On 2026-09-10, approving eight genuinely changed
floor-plan references also deleted 500 untouched ones and the newly written
reference for a story added in the same change. The recovery is
`git checkout --` over the deletions - the approved references survive it,
because they are modifications rather than deletions - followed by a plain
`loki test` for the same filter, which rewrites any missing reference and
confirms the approved ones match.

**An unfiltered run is not safe either.** On 2026-09-12 a full `loki test` had
exactly three genuine failures; `npm run loki:approve` modified seventeen
references - fourteen of which had passed - and deleted the eleven freshly
written references for a story kind added in the same change. Treat `loki
approve` as unusable for adopting a small failure set, whatever the preceding
run looked like, and use the copy below instead.

That test run is also how a **new** story gets its first reference: `loki test`
writes a reference it cannot find and reports the story as passing, so a story
added alongside a UI change needs no separate update step.

The safest way to accept a diff avoids both commands. `loki test` leaves the
freshly captured image in `.loki/current` and names the failures in
`.loki/difference`, so copying `current` over `reference` for exactly the files
in `difference` promotes what changed and touches nothing else:

```bash
for f in .loki/difference/*.png; do
  n=$(basename "$f"); cp ".loki/current/$n" ".loki/reference/$n";
done
```

Then re-run `loki test` with no filter and confirm it is green.

**A story whose subject is what the Leaflet map draws must set `parameters: { loki: { skip: true } }`.**
Markers never paint in Loki's Docker Chrome, so a baseline locks in a blank grey
rectangle instead of the markers the story exists to show. See
`libs/bite-tribe-common/map/src/lib/map/__specs__/map.component.stories.ts`, which
carries the skip and the reason. The device is where map rendering gets confirmed
instead — see [Implementation - Android Device Testing](android-device-testing.md).

A page story that has a map in it, such as `Pages/Bitemap` or
`Pages/Search/Country Map View`, keeps its baseline: it guards the controls,
filters and panels around the map, not the markers. Two things on the map would
make such a capture unstable, so `apps/storybook-host/.storybook/preview.ts`
removes both under Loki and leaves them in manual Storybook: the live tiles,
replaced by a blank layer, and Leaflet's credit, hidden because Chrome
anti-aliases its letters one of two ways from run to run (issue [#2534]).

**A story-level `viewport` parameter does not narrow a Loki capture, and
`parameters.loki.skip` does not narrow it to one configuration.** Loki sizes the
browser from `configurations` in `loki.config.js` and loads the story iframe
directly, so the viewport addon never runs; `skip` removes a story from every
configuration at once. To baseline a story on some configurations and not
others, use that configuration's `skipStories` regex, which is matched against
`kind + ' ' + name`. `chrome.iphone7` carries `'^(Admin|Business)/'` so the
admin and business apps - desktop products, neither shipped as a native build -
are baselined at `chrome.laptop` only. See [Implementation - Storybook](storybook.md) and
issue [#1547].

**Loki's Docker Chrome runs a 12-hour locale, so a reference image is a 12-hour
rendering.** Anything a browser formats from its own UI locale rather than from
the document - `input[type="time"]`, `input[type="date"]`, a native picker - is
baselined in that locale and not in the one the developer's browser uses. This
cuts both ways: a reference can look wrong to a reviewer whose browser is on
24-hour time and still be correct, and a defect that only a 12-hour locale shows
is caught here and nowhere else. The opening-hours times were the case: the
committed `Business/Edit Restaurant` reference captured the meridiem being clipped
off a fixed-width time box months before anyone read it that way (issue [#1549],
see [Implementation - Ionic Patterns](ionic-patterns.md)).

**A skeleton in a reference image is not automatically a regression.**
`loki-getstories-shim.ts` carries a settle gate precisely because an `@defer`
block's `@placeholder (minimum <n>ms)` outlives a naive settle check, and Loki
would otherwise capture the placeholder for some viewports and the resolved
content for others. Before treating a skeleton diff as a bug, check whether the
committed reference already shows a skeleton.

The gate makes two promises that a busy CI runner used to break (issue [#2547]).
It waits `SKELETON_GRACE_MS` from the last DOM mutation, not from the start of the
story, because a placeholder's timer starts when the placeholder is inserted. And
it decodes every loaded image synchronously, because an `<img decoding="async">`
can be `complete` while Chrome still paints an empty box in its place. A story
that fits the viewport shows such a race first: for a taller one Loki resizes the
window and waits another 500 ms before the capture. To reproduce one, limit the
CPUs of the Chrome container during the run (`docker update --cpus=1 <id>`); on a
fast machine these stories pass every time.

**A page taller than the viewport can be captured short, with its bottom strip
cut off.** Loki sizes a capture from the union of the story's element boxes at
the configured viewport height, and only then grows the window to fit. A scroll
container left a few pixels down at that moment shortens the union by exactly
that much, and once the window grows the scroll is gone, so the bottom of the
page falls outside the clip. `Pages/About` came out 963, 975 or 986px tall at
`chrome.laptop` with identical content (issue [#1893]). A story that shows this
sets `parameters: { lokiSettle: { resetScroll: true } }`, and the settle gate
scrolls every container back to the top before the capture. It is opt-in
because some stories scroll on purpose. When only the height of a capture
differs, compare the PNG sizes before calling it a regression.

**Chrome runs with `--disable-partial-raster`; keep it in `chromeFlags`.** When
only part of a page is repainted, Chrome otherwise redraws just that area over the
old pixels, and a curve crossing its edge is anti-aliased differently than in a
full paint. On a busy runner, an image landing after the first paint was enough to
fail `Components/Dish Card/Open` on its dashed border: 4 of 200 captures at one
CPU without the flag, none of 200 with it, all byte-identical (issue [#2547]).
Setting `chromeFlags` replaces Loki's defaults, so the line repeats them.

**A curved edge can be anti-aliased one of two ways from run to run.** Since
Ionic 9, Chrome in CI draws the edge pixels of some curves differently between
runs. `Pages/Profile/Bite Search Without Matches` failed about one CI run in
three on two pixels of the placeholder avatar ring, and `Components/Dish Card/Open`
on seven pixels of its dashed rounded border; the failing captures were
byte-identical, so the same shape was rasterised two ways, not laid out
differently (issue [#2525]). `loki.config.js` therefore sets
`'looks-same': { antialiasingTolerance: 4 }`, which loosens only the check
that decides whether a pixel is anti-aliasing. Every other pixel is still held
to `chromeTolerance`, and a one-pixel shift, a one-pixel line or a slight
colour change still fail. Do not raise `chromeTolerance` for a diff like this:
it is global and blinds every story to real colour changes. Narrowing the
capture with `parameters.loki.chromeSelector` around an Ionic component does
not work either: Loki's box walker counts zero-size descendants of
`display: none` elements, such as the search bar's hidden clear icon, as boxes
at the page origin, so the capture still starts at (0,0).

## Related Pages

- [Architecture - Testing](../architecture/testing.md)
- [Current State - E2E Coverage](../current-state/e2e-coverage.md)
- [Implementation - Android Device Testing](android-device-testing.md)
- [Implementation - Firebase Functions](firebase-functions.md)
- [Implementation - Storybook](storybook.md)
- [Current State - Nx And Dependency Migration Roadmap](../current-state/nx-and-dependency-migration-roadmap.md)

[#1080]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1080
[#1547]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1547
[#1549]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1549
[#1814]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1814
[#1815]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1815
[#1893]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1893
[#1952]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1952
[#2230]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2230
[#2130]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2130
[#2444]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2444
[#2451]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2451
[#2507]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2507
[#2525]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2525
[#2534]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2534
[#2547]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2547
