# Current State - Nx And Dependency Migration Roadmap

**Last verified:** 2026-12-07

## Purpose

This page defines the staged migration path for Nx, Angular, Node.js, test tooling, visual regression tooling, and closely coupled workspace dependencies.

The goal is to improve project-graph reliability and keep the toolchain supported without combining unrelated major upgrades into one change.

## Decisions

- Playwright is the only E2E framework for this workspace.
- The legacy Cypress project and all Cypress configuration and dependencies should be removed rather than migrated.
- Visual regression uses the `oblador/loki` CLI directly.
- The `nx-loki` plugin, its `nx.json` registration, and Nx-inferred Loki targets should be removed.
- Updating Node.js is not a blocker. Local development and CI should use the same explicitly supported Node.js line.
- Official `nx` and `@nx/*` packages must stay on exactly the same version.
- Nx should be upgraded independently from Angular when the current Angular version remains supported.
- Angular 22 is not part of the initial Nx 23 migration.
- TypeScript must follow Angular's supported range; do not upgrade to TypeScript 7 independently.
- Capacitor, Firebase, Stylelint, Storybook, and other ecosystem upgrades should be separate batches unless an Nx migration strictly requires them.
- Inferred-task conversion is its own track, run on a settled Nx major rather than inside one. Phases 1 and 2 deliberately deferred it; it landed on the stable Nx 23 workspace in issue [#1379].

## Current Baseline

As of 8 December 2026:

| Area              | Current State                                                                                                                        | Migration Relevance                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Nx                | `24.1.1` across the official top-level packages (issues [#1033], [#2438], [#2443])                                                   | Nx 24 carries Angular 22; `affected.legacy` keeps project-level `nx affected` selection.        |
| Angular           | `22.3.2` framework / `22.3.0` CLI family (issues [#1037], [#2438])                                                                   | Phase 4 complete; the workspace is on the Angular 22 major.                                     |
| TypeScript        | `6.0.3` (issue [#1037])                                                                                                              | Inside Angular 22's supported `>=6.0 <6.1` range. TypeScript 7 is not installed.                |
| Node.js           | Pinned to `24.15.0`+ (`24.18.0`) via `.nvmrc`, `package.json` engines, and CI `node-version-file`                                    | Aligned and pinned (issue [#1030]); inside the supported Node 24 line for Nx 23 and Angular 22. |
| NgRx              | `22.0.1` (issues [#1037], [#2438])                                                                                                   | Stable NgRx 22 published on 24 August 2026; it peers `@angular/core ^22.0.0`.                   |
| Capacitor targets | `nx:run-commands` through `tools/cap.mjs`; `@nxext/capacitor` removed (issue [#2443])                                                | No third-party Nx plugin pins the Nx version any more.                                          |
| Visual regression | `loki@0.35.1` invoked directly via repository scripts; `nx-loki` removed                                                             | Nx adapter removed (issue [#1040]); Loki now runs through `loki.config.js`.                     |
| E2E               | Playwright consumer suite; legacy Cypress business project removed                                                                   | Cypress removed; place all E2E coverage in Playwright.                                          |
| Unit-test wiring  | Vitest 4 through `@nx/vitest` inferred `test` targets and `tools/vitest/angular.preset.mts` (issue [#2507]); Functions stays on Jest | Off Jest for the Angular projects; shared config lives in `nx.json` `targetDefaults.test`.      |
| Lint task wiring  | `@nx/eslint/plugin` inferred `lint` targets; no `@nx/eslint:lint` executor anywhere (issues [#1379], [#2443])                        | Off the Nx 24 removal path; the plugin's own inputs replaced the `targetDefaults` entry.        |

The installed dependency tree now contains a single Nx generation. `@nxext/capacitor` was removed with Nx 24 (issue [#2443]), the `nx-loki` adapter has been removed, and the previously nested `nx@21`/`@nx/devkit@21` under `@nxext/capacitor`/`@nxext/common` is gone. This closes the documented multi-generation project-graph risk.

## Migration Principles

1. Make obsolete tooling removal explicit before changing the Nx major version.
2. Upgrade at most one Nx major at a time.
3. Keep each phase independently reviewable and revertible.
4. Run the migration generators, inspect their output, and do not accept optional ecosystem upgrades automatically.
5. Do not move to the next phase until the current validation gate is green.
6. Preserve application behavior; this roadmap is infrastructure work, not a product feature change.
7. Do not let toolchain work displace launch-blocking product and production-readiness work.

## Phase 0 - Remove Obsolete Tooling Constraints

### Cypress removal

Status: complete (issue [#1032]). The steps below are done; keep them for context.

- Remove `apps/bite-tribe-business-e2e` and its Cypress configuration.
- Remove Cypress-specific lint, TypeScript, executor, and dependency references.
- Do not add `@nx/cypress` or `cypress` during the Nx migration.
- Recreate any still-required business-app E2E scenarios in Playwright before deleting unique behavioral coverage.
- Keep consumer and business E2E coverage under the Playwright testing architecture.

### Direct Loki adoption

Status: complete (issue [#1040]). The steps below are done; keep them for context.

- Remove `nx-loki` from dependencies and from the `nx.json` plugin list.
- Keep the upstream `loki` package from `oblador/loki`.
- Run visual tests through direct CLI commands such as `loki test` and `loki update`, exposed through repository scripts.
- Update the Loki reference-update workflow so it calls the direct CLI instead of Nx `update-loki` targets.
- Preserve the current reference-image review and pull-request workflow.
- Validate `loki@0.35.1` directly against the current Angular Storybook 10 host. If upstream compatibility work is needed, solve it at the direct Loki/Storybook boundary and do not reintroduce an Nx adapter.

### Node.js alignment

Status: complete (issue [#1030]). The steps below are done; keep them for context.

- Selected Node.js `24.18.0` (Krypton LTS), the newest patch in the supported Node 24 line and above the `24.15.0` floor.
- Recorded the pinned version in `.nvmrc` (`24.18.0`), in `package.json` `engines` (`node: ">=24.15.0 <25.0.0"`, `npm: ">=11.0.0"`), and in the shared CI setup action `.github/actions/setup/action.yml` via `node-version-file: '.nvmrc'` instead of the floating `22.x` selector. `apps/bite-tribe-firebase/functions/package.json` already declares `engines.node: "24"`, so the deploy runtime is consistent.
- Local development and CI now resolve the same explicit Node version because the CI setup action reads `.nvmrc`.
- Completed early because Angular 21, Nx 22.7, and Nx 23 can all run on the selected Node 24 line; it then ceases to be an Angular 22 prerequisite risk.
- Validated by a clean `npm ci` from the lockfile under Node `24.18.0` (only the environmental `sharp` prebuilt-binary download was blocked by egress policy, not a Node 24 incompatibility), `nx show projects`, and a focused Jest suite.

### Dependency inventory

Package-tree audit under Node `24.18.0` records the following non-official Nx / older-Devkit loaders and their keep/upgrade/remove decisions:

| Package                  | Installed | Older generation it loads                                                                                                                    | Decision                                                                                                                                     |
| ------------------------ | --------- | -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `@nxext/capacitor`       | removed   | —                                                                                                                                            | Removed in issue [#2443]: it had no Nx 24 release; the Capacitor targets run through `tools/cap.mjs`.                                        |
| `@ionic/angular-toolkit` | removed   | none nested; v13 resolves the workspace's own Angular Devkit (`>=21 <23`)                                                                    | Upgraded with Ionic 9 (issue [#2441]), then removed in issue [#2453]: schematics only, and nothing in the repository runs them.              |
| `nx-stylelint`           | `19.0.0`  | none nested; v19 declares `@nx/devkit@^22` as a direct dependency, so an override pins it to the hoisted `@nx/devkit@24.1.1` (issue [#1039]) | Upgraded to `nx-stylelint@19` with Stylelint 17 in the dedicated Stylelint batch (issue [#1039]); the override keeps a single Nx generation. |
| `nx-mcp`                 | removed   | none (no `nx`/`@nx` dependency; no repository MCP config or script references it)                                                            | Removed in issue [#2453]: no MCP config or script ever used it.                                                                              |

After Phase 2 (issue [#1033]), only `@ionic/angular-toolkit` (Angular Devkit 20) still loaded an older generation; its v13 with Ionic 9 (issue [#2441]) removed that too. The `@nxext/capacitor` Nx 21 nesting that drove the documented multi-generation project-graph risk is resolved: the tree now carries a single Nx 23 generation.

Two declared dependencies that the upgrades carried without any use were removed in issue [#1380]:

- `@angular/animations` — deprecated by Angular 22, imported nowhere, and no app registers `provideAnimations`, `provideNoopAnimations` or `BrowserAnimationsModule`. It is only an optional peer of `@angular/platform-browser` and `@storybook/angular`, and Angular Material 22 no longer uses it. Storybook's Angular preset checks whether the package resolves and skips its animations modules when it does not. A future feature that needs animation uses `animate.enter` / `animate.leave`, which need no package.
- `@ngrx/component-store` — never imported. The workspace keeps state in the global `@ngrx/store` and in Angular `resource()`.

After the winter 2026 round (epic [#2437]), issue [#2453] removed what nothing imports, configures or runs:

- **Root, never used:**
  - `@angular/pwa`: an `ng add` schematic; the service worker comes from `@angular/service-worker`.
  - `@rxjs-insights/devtools`: never imported or configured.
  - `jasmine-marbles`: no spec uses marbles.
  - `@types/graphql`: a stub; `graphql` ships its own types.
- **Storybook, not registered:** `@storybook/addon-docs`, `@chromatic-com/storybook` and `remark-gfm`. The host's `addons` list is empty and there are no MDX pages.
- **Functions test kit, never imported:** `firebase-functions-test`, in the root and in the Functions package. `apps/bite-tribe-firebase/functions/.npmrc` keeps `legacy-peer-deps=true`, although its comment names this package as the reason. Dropping it was tried: the lockfile resolves, but npm then installs the non-optional peers it skipped (about 700 lockfile lines), which changes the deployed tree. Left for its own change.
- **`graphql`:** an optional peer of `firebase-functions` for Data Connect, which the project does not use; removed from both package files.
- **`jest-util`:** already a dependency of `jest-preset-angular`; the root pin was a leftover of the Jest set.
- **Run by hand only, removed by decision on 9 December 2026:** `@ngrx/schematics`, `@ionic/angular-toolkit`, `@angular/language-service` (editor extensions ship their own) and `nx-mcp`. Reinstall a generator package for the run that needs it.

Packages that look unused but are kept:

- Peers of a used package: the Angular Devkit and schematics packages for `@nx/angular`, `@analogjs/vite-plugin-angular`, `@swc/*`, `@typescript-eslint/parser` and `utils`, `eslint-config-prettier` and `@eslint/js`. `ts-node`, kept for loading `jest.config.ts`, went with the move to Vitest (issue [#2507]).
- Ambient types for imported untyped libraries: `@types/canvas-confetti`, `@types/memoizee`, `@types/topojson-client`.
- Loaded by name, not imported: `jest-environment-node` (the Functions suite; `jest-environment-jsdom` went with the move to Vitest), `tslib` (`importHelpers`), `cz-conventional-changelog` (`.czrc`), and `@capacitor/android` / `@capacitor/ios` (the native projects).
- `@angular-devkit/build-angular` and `@typescript-eslint/eslint-plugin`, which carry the `overrides` entries.

### Phase 0 validation gate

- Nx can construct and print the project graph.
- Storybook builds.
- Direct Loki comparison and reference update commands work.
- The Playwright suite runs serially against the Firebase emulators.
- Local development and CI use the same pinned Node.js version.
- No first-party Cypress project, configuration, script, or direct dependency remains; unavoidable transitive package metadata does not count as a supported Cypress surface.
- No `nx-loki` dependency, plugin registration, script, or workflow invocation remains outside historical changelog pages.

## Phase 1 - Stabilize On Nx 22.7

Status: complete (issue [#1035]). `nx` and every official `@nx/*` package are aligned on `22.7.7`. `nx migrate 22.7.7` generated only Nx-scoped migrations (gitignore/prettierignore entries for `.nx/polygraph` and `.nx/self-healing`, and `@nx/eslint:lint` executor input defaults in `nx.json`); no inferred-task conversion. The Angular 21.0.x -> 21.2.x, `angular-eslint`, and other ecosystem bumps that `nx migrate` proposed were reverted and left for their dedicated Phase 3 tracks. The Nx-coupled `@swc/*` build-tooling bumps were kept. Angular 21.0.x, TypeScript 5.9.3, and `@nxext/capacitor@21` are unchanged.

- Upgrade `nx` and every official `@nx/*` package from `22.3.3` to the same latest `22.7.x` version.
- Run all generated Nx migrations before continuing.
- Keep Angular 21 and TypeScript 5.9 during this phase.
- Keep `@nxext/capacitor@21` temporarily; its alignment is resolved in Phase 2 because there is no matching stable v22 release.
- Adopt no inferred-task conversion as part of this phase.

Expected benefits relevant to this workspace:

- Lower daemon memory usage.
- Faster project-graph and cache behavior.
- Worktree-aware caching for parallel agent work.
- Better target input/output inspection.
- `nx affected --stdin` support for CI and tooling.
- Optional task sandboxing to audit cache correctness.

### Phase 1 validation gate

- `nx report`, `nx show projects`, and project graph generation complete without a silent stall.
- Consumer and business application production builds pass.
- Representative focused Jest suites pass through Nx and directly through Jest.
- Firebase Functions build and lint pass.
- Storybook build and direct Loki tests pass.
- Playwright E2E passes serially.
- Capacitor doctor/sync and the relevant native builds pass.

Validation run for issue [#1035] (Node 24.13.0 locally; the repo pins 24.18.0): `nx report` and `nx show projects` (88 projects, unchanged set) and file-based graph generation completed with no stall; `bite-tribe` and `bite-tribe-business` production builds passed; focused Jest (`bite-tribe/bite-data-access`, `common-ui-card`) passed through Nx and directly through Jest; the Firebase Functions `tsc` build passed and the project's real lint (`npm run lint` inside `apps/bite-tribe-firebase/functions`) is clean; the Storybook host build passed; `bite-tribe` and `bite-tribe-business` flat-config lint passed; `git diff --check` is clean. The inferred `nx lint bite-tribe-firebase` phantom problems remain the pre-existing known issue tracked in [Current State - Known Issues](known-issues.md) and are unaffected by the Nx version. Playwright E2E, direct Loki visual tests, and Capacitor sync/native builds were deferred to CI/device runs because they need emulators, reference images, and native toolchains.

## Phase 2 - Upgrade To Nx 23.1

Status: complete (issue [#1033]). `nx` and every official `@nx/*` package are aligned on `23.1.0`, and `@nxext/capacitor` is on `23.0.0` so the whole tree now runs a single Nx 23 generation (the nested `nx@21`/`@nx/devkit@21` under `@nxext/capacitor`/`@nxext/common` is gone). `nx migrate 23.1.0` was run and its migrations reviewed: the Nx-scoped deterministic migrations were applied (`.nx/migrate-runs` added to `.gitignore`, the removed `@typescript-eslint/no-extra-semi` extension rule dropped from the root `eslint.config.mjs`, and the Jest snapshot guide URL refreshed in three `.snap` files). The `set-ts-jest-isolated-modules` migration produced no changes on this workspace, and the `ban-types` prompt migration was a no-op (no config references the removed rule). The two TypeScript 6 migrations (`add-ignore-deprecations-for-ts6`, `set-tsconfig-root-dir-for-ts6`) and every ecosystem bump `nx migrate` proposed (TypeScript 6.0, Storybook 10.5, Jest 30.3, ts-jest 29.4.9, typescript-eslint 8.64) were reverted; Angular 21.0.x, TypeScript 5.9.3, Storybook 10.1.11, and the Jest 30.0.x stack are unchanged and stay on their dedicated Phase 3/4 tracks. No Cypress project, `nx-loki`, inferred-task conversion, Angular 22, TypeScript 6, or Stylelint 17 was introduced.

Nx 23's `@nx/js` adds an optional `@swc/cli` peer whose own `chokidar@^5` peer conflicts with the workspace's hoisted `chokidar@4`. npm's strict resolver refuses to skip the optional peer and fails the Nx-major update, so a `.npmrc` with `legacy-peer-deps=true` was added to keep `npm install`/`npm ci` (local and CI) consistent with the resolved lockfile. This does not install `@swc/cli` (it stays absent from the tree) and keeps the `package-lock.json` delta scoped to the Nx dependency subtree rather than floating unrelated `^`/`~` ranges. Retire the setting if a later Nx or `@swc/cli` release removes the conflict.

Validation run for issue [#1033] (Node 24.18.0): `nx report` and `nx show projects` (88 projects, unchanged set) and file-based graph generation completed with no stall; the tree carries a single Nx `23.1.0` / `@nx/devkit@23.1.0` generation; `bite-tribe` and `bite-tribe-business` production builds passed; focused Jest (`bite-tribe/bite-data-access`, `bite-tribe/store`, `common-ui-chart`) passed through Nx including the touched snapshots; the Firebase Functions `tsc` build passed and the project's real lint (`npm run lint` inside `apps/bite-tribe-firebase/functions`) is clean (pre-existing `no-explicit-any` warnings only); flat-config lint (`common-ui-card`) and the legacy `.eslintrc.js` functions lint both load under ESLint 9; the Storybook host build passed; and the `@nxext/capacitor:cap` executor invoked the Capacitor CLI for `bite-tribe-ios`. Playwright E2E, direct Loki visual tests, and native Capacitor Android/iOS builds were deferred to CI/device runs because they need emulators, reference images, and native toolchains (the Loki path also needs the `sharp` prebuilt binary, which the environment's egress policy blocks).

- Upgrade `nx` and every official `@nx/*` package together to `23.1.x`.
- Use the migration package-selection mechanism to include required Nx updates while retaining Angular 21.
- Upgrade `@nxext/capacitor` to v23 in the same phase so it loads Nx 23 instead of Nx 21.
- Keep TypeScript 5.9.
- Review every generated migration before execution.
- Do not introduce Cypress, `nx-loki`, inferred-task conversion, Angular 22, TypeScript 6, or Stylelint 17 in this phase.

Repository scans show no current use of the main Nx 23 removals: deprecated Nx deep imports, `createNodesV2`, Angular module-federation imports, deprecated Jest executor setup options, Karma executors, SSR `experimentalPlatform`, or legacy Nx release-tag configuration. The expected source migration is therefore small, but validation remains mandatory.

### Phase 2 validation gate

- Repeat the full Phase 1 gate on Nx 23.
- Confirm there is only one official Nx 23 toolchain at the workspace level and through `@nxext/capacitor`.
- Confirm the Android and iOS Nx targets still invoke Capacitor correctly.
- Confirm ESLint flat configs and all Jest configs load successfully.

## Phase 3 - Same-Major Ecosystem Stabilization

Perform these as small, separately validated batches:

- Angular 21.0.x to the latest supported Angular 21.2.x family. Status: complete (issue [#1031]).
- NgRx 21.0.x to the latest NgRx 21.x family. Status: complete (issue [#1031]).
- Ionic 8.7.x to the latest compatible Ionic 8.x release. Status: complete (issue [#1031]).
- Storybook 10.1.x to the latest compatible Storybook 10.x release. Status: complete (issue [#1036]).
- Jest 30.0.x and its environments/utilities to a consistent Jest 30 release. Status: complete (issue [#1036]).
- `jest-preset-angular` to a release supporting Angular 21, Jest 30, and the selected TypeScript version. Status: complete (issue [#1036]).
- Playwright to a current compatible release, followed by browser reinstallation and E2E validation. Status: complete (issue [#1036]).

Do not use raw `npm update` for Angular. Use Nx/Angular migrations so the Angular framework, CLI, Devkit, Material, CDK, compiler, and Zone.js remain compatible.

### Angular, NgRx, and Ionic batch (issue [#1031])

Landed together because they are the interlocking Angular-runtime packages:

| Package family                                                      | From     | To        |
| ------------------------------------------------------------------- | -------- | --------- |
| Angular framework (`core`, `common`, `forms`, `router`, ...)        | `21.0.6` | `21.2.18` |
| Angular CLI, Devkit, `@angular/build`, `pwa`, `@schematics/angular` | `21.0.4` | `21.2.19` |
| `@angular/material`, `@angular/cdk`, `@angular/cdk-experimental`    | `21.0.5` | `21.2.14` |
| All `@ngrx/*` packages and schematics                               | `21.0.1` | `21.1.1`  |
| `@ionic/angular`                                                    | `8.7.16` | `8.8.14`  |

Each family was moved with `nx migrate <package>@<version>`; no raw `npm update` was used. Every migration run reported no migrations to execute, so no generated codemods were applied. TypeScript stays `5.9.3`, `zone.js` stays `0.16.0`, and no Angular 22 or TypeScript 6 package entered the lockfile as a direct dependency. `@nx/eslint` still nests a transitive `typescript@6.0.3`; that is pre-existing and not a direct dependency.

Two source-level adaptations were required:

- Angular 21.2 renamed the experimental signal-forms `Field` directive to `FormField` (selector `[field]` -> `[formField]`, input alias `formField`). `Field` still exists as a type, so the old code failed with `TS2693`/`NG1010` at build time rather than silently. Angular ships no automated migration for this rename. Updated the three `libs/bite-tribe-business/edit-menu` components and their templates. Verified the directive still matches and pushes values to the DOM (six `FormField` instances bound; `ion-input.value` receives the model value).
- Ionic `8.7.18` began bundling its own Stencil runtime, which patches `childNodes` and `textContent` so they read empty under jsdom. This broke one element-tree snapshot and two `textContent` assertions while leaving browser behavior correct. The affected assertions now read `innerHTML`. Recorded in [Current State - Known Issues](known-issues.md).

Validation run for issue [#1031] (Node 24.18.0): `bite-tribe` and `bite-tribe-business` production builds passed; `nx run-many -t test --all` passed for all 81 projects; lint passed for `bite-tribe`, `bite-tribe-business`, `common-ui-page`, `bite-tribe-business/organisation-dashboard`, `bite-tribe-business/edit-menu`, and `storybook-host`; the Firebase Functions `tsc` build and the project's real `npm run lint` are clean; the Storybook host build passed and the Storybook dev server rendered Ionic components correctly in a real browser; direct Loki visual regression passed with zero differences across three consecutive full runs (244 stories per run); `git diff --check` is clean. Playwright E2E and native Capacitor Android/iOS builds were deferred to CI/device runs because they need emulators and native toolchains.

Direct Loki initially reported failures on the restaurant `@defer` image stories. Investigation showed this was a pre-existing capture race rather than an Angular or Ionic regression: every diff was confined to the hero-image region while all surrounding layout, text, and map pixels matched exactly, and 237 of 244 stories passed untouched. Loki was capturing before the `@placeholder (minimum 1000ms)` block resolved, and seven references had been approved in the skeleton state. Fixed at the Loki/Storybook boundary with a per-story settle gate and re-recorded references; see [Current State - Known Issues](known-issues.md).

### Storybook, Jest, and Playwright batch (issue [#1036])

Landed together as the shared test/visual-regression toolchain, each kept inside its current major:

| Package family                                                                | From      | To        |
| ----------------------------------------------------------------------------- | --------- | --------- |
| Storybook (`storybook`, `@storybook/angular`, `@storybook/addon-docs`)        | `10.1.11` | `10.5.2`  |
| `eslint-plugin-storybook`                                                     | `10.1.11` | `10.5.2`  |
| `@chromatic-com/storybook`                                                    | `5.0.0`   | `5.2.1`   |
| Jest (`jest`, `jest-environment-jsdom`, `jest-environment-node`, `jest-util`) | `30.0.5`  | `30.4.1`  |
| `ts-jest`                                                                     | `29.4.1`  | `29.4.11` |
| `jest-preset-angular`                                                         | `16.0.0`  | `16.2.0`  |
| `@playwright/test`                                                            | `1.54.2`  | `1.61.1`  |

`@types/jest` was already at its latest `30.0.0` and is unchanged. The `@angular-devkit/build-angular` override that pins `jest`/`jest-environment-jsdom` was moved from `30.0.5` to `30.4.1` so the whole Jest set resolves to one version. No framework major changed: Storybook stays on 10, Jest on 30, `jest-preset-angular` on 16 (16.2.0 still declares `@angular/core >=19 <23`, `jest ^30`, and `typescript >=5.5`, so Angular 21 / Jest 30 / TypeScript 5.9 remain in range), and Playwright on 1.x. `jest-preset-angular@17` and `storybook@10.6`+ prereleases were deliberately not taken.

One source-level adaptation was required:

- Storybook 10.5 tightened the toolbar `globalTypes` type: `showName` was removed from `ToolbarConfig`, so `apps/storybook-host/.storybook/preview.ts` failed to compile with `TS2353`. Removed the `showName: true` entry from the `locale` toolbar; `dynamicTitle: true` already drives the selected-value title. This is Storybook manager chrome, not part of the story preview iframe Loki captures, so it does not change any visual-regression reference.

Validation run for issue [#1036] (Node 24 target; run locally under Node 22 in the agent sandbox): representative Angular Jest suites (`bite-tribe/bite-data-access`, `bite-tribe/store`, `common-ui-card`) and a non-Angular suite (`utils-common`) passed through Nx (55 suites / 425 tests); the Storybook host build passed after the `preview.ts` fix; `eslint-plugin-storybook` 10.5 flat-config lint for `storybook-host` passed; Playwright `1.61.1` loaded `apps/bite-tribe-e2e/playwright.config.ts` and enumerated its five specs; `git diff --check` is clean. Serial Playwright E2E against the Firebase emulators, CI browser (re)installation, and direct Loki visual regression were deferred to CI/device runs because they need the Firebase emulators, a downloaded browser binary, and the `sharp` prebuilt binary (blocked by the sandbox egress policy, the same limitation recorded for issue [#1033]). The Storybook build that Loki consumes is green and no story-facing render changed.

## Phase 4 - Angular 22

Status: complete (issue [#1037]). Angular, NgRx, and TypeScript moved to their next majors as one coordinated set on 24 August 2026, the day stable NgRx `22.0.0` was published and the last declared prerequisite closed. Every prerequisite below was satisfied on its own published version range; no peer override was added to force the set together.

Prerequisites:

- The Phase 0 Node.js alignment is complete and remains inside Angular 22's supported range.
- Stable NgRx 22 is available.
- Ionic, Storybook, Jest, `jest-preset-angular`, Transloco, and the Angular tooling declare Angular 22 compatibility.
- The Nx 23 workspace is stable before changing Angular.

Coordinated upgrade set:

- Angular framework, CLI, compiler, Devkit, build tooling, Material, CDK, PWA, and service worker to 22.
- NgRx packages and schematics to 22.
- Angular ESLint to 22.
- TypeScript to the Angular 22-supported `6.0.x` range.
- Zone.js and other packages selected by the Angular migration.

Do not install TypeScript 7 during this phase.

### Phase 4 validation gate

- Full production builds for every Angular application.
- All focused and affected Jest suites.
- Storybook build and direct Loki visual regression.
- Serial Playwright E2E against Firebase emulators.
- Firebase Functions validation.
- Capacitor sync plus Android and iOS builds.
- Manual launch-critical device checks from [Current State - Release State](release-state.md).

### Angular 22, NgRx 22, and TypeScript 6 batch (issue [#1037])

| Package family                                                                                    | From                | To        |
| ------------------------------------------------------------------------------------------------- | ------------------- | --------- |
| Angular framework (`core`, `common`, `compiler`, `forms`, `router`, `localize`, ...)              | `21.2.18`           | `22.1.3`  |
| Angular CLI, Devkit, `@angular/build`, `pwa`, `@schematics/angular`                               | `21.2.19`           | `22.1.5`  |
| `@angular/compiler-cli`, `@angular/language-service`                                              | `21.2.18`           | `22.1.3`  |
| `@angular/material`, `@angular/cdk`, `@angular/cdk-experimental`                                  | `21.2.14`           | `22.1.3`  |
| All `@ngrx/*` packages, `@ngrx/schematics`, `@ngrx/store-devtools`                                | `21.1.1`            | `22.0.0`  |
| `typescript`                                                                                      | `5.9.3`             | `6.0.3`   |
| `angular-eslint`                                                                                  | `21.1.0`            | `22.1.0`  |
| `typescript-eslint`, `@typescript-eslint/{eslint-plugin,parser,utils}`                            | `8.51.0` / `8.53.1` | `8.68.0`  |
| Storybook (`storybook`, `@storybook/angular`, `@storybook/addon-docs`, `eslint-plugin-storybook`) | `10.5.2`            | `10.5.10` |

Each Angular and NgRx family was moved with `nx migrate <package>@<version>`; no raw `npm update` was used.

Two packages entered the batch because TypeScript 6 forces them, not because Angular 22 does:

- `typescript-eslint` and its three sibling packages peered `typescript >=4.8.4 <6.0.0` up to `8.53`. `8.60.0` widened that to `<6.1.0`, so the trio moved to the current `8.68.0`. The existing `overrides` entry pinning `@typescript-eslint/parser` under `@typescript-eslint/eslint-plugin` was retargeted to the same version rather than dropped, so the single-parser mechanism from issue [#1039] still holds.
- Storybook declared `typescript ^4.9.0 || ^5.0.0` through `10.5.4` and added `|| ^6.0.0` in `10.5.5`. The family moved to `10.5.10`, still inside Storybook 10. `@chromatic-com/storybook` stays `5.2.1`; it is unaffected.

`zone.js` stays `0.16.0`: the Angular migration selected no change and Angular 22 peers `~0.15.0 || ~0.16.0`. `jest-preset-angular` stays `16.2.0`, which already declares `@angular/core >=19.0.0 <23.0.0`, `jest ^30`, and `typescript >=5.5`; `jest-preset-angular@17` was again not taken. `@ionic/angular` (`8.8.14`), `@jsverse/transloco` (`8.4.0`), `@nx/*` (`23.1.0`), and `@nxext/capacitor` (`23.0.0`) all needed no change, because their declared ranges already admit Angular 22. TypeScript 7 was not installed.

All thirteen generated Angular migrations ran. The two optional ones were excluded under Migration Principle 4: `use-application-builder` (the workspace builds through Nx executors) and `migrate-karma-to-vitest` (the workspace tests with Jest). Four applied migrations changed files:

- `change-detection-eager` pinned the six components without an explicit `changeDetection` and two spec host components to `ChangeDetectionStrategy.Eager`, preserving the pre-v22 default. The other 141 components already declared `OnPush`.
- `strict-safe-navigation-narrow` suppressed the `nullishCoalescingNotNullable` and `optionalChainNotNullable` extended diagnostics across the project tsconfigs, so Angular 22's improved safe-navigation narrowing does not surface as new diagnostics.
- `safe-optional-chaining` wrapped optional chaining in ten templates with `$safeNavigationMigration()`, so `a?.b` keeps evaluating to `null` rather than v22's `undefined`.
- `strict-templates-default` pinned `strictTemplates: false` in two spec tsconfigs that did not inherit it. Both belong to utility libraries with no Angular templates.

The last three are Angular's compatibility shims rather than the v22 behavior. They were kept so this change stays a version move with unchanged behavior; removing them is tracked separately as adoption work.

Issue [#1374] removed the two safe-navigation shims. No template calls `$safeNavigationMigration()` any more, and no tsconfig suppresses `nullishCoalescingNotNullable` or `optionalChainNotNullable` (114 tsconfigs carried the suppression by then, up from the 84 the migration wrote). Every unwrapped site feeds a binding, a pipe or a Transloco parameter that treats `null` and `undefined` alike. The one exception, the `'day-' + …` opening-hours key, now reads the day from the `DAYS` list the rows are built from, so it can be neither. The restored diagnostics flagged sixteen expressions. The restaurant address and the menu category's extras text now narrow with `@if (…; as …)`, and the menu `item.id ?? ''` fallback went because `withMenuIds` guarantees the id. The admin migration tables keep their `-` fallback for a missing position, because they list Bites as stored, and a legacy document can lack the position the model declares required. `formatPosition` takes a parameter that admits that absence instead of using a cast. New templates now get the v22 semantics and diagnostics. `strict-templates-default` is unchanged.

TypeScript 6 also required the two `@nx/js` migrations that Phase 2 generated and deliberately reverted, both gated on `requires: typescript >=6.0.0` and therefore inert until now: `add-ignore-deprecations-for-ts6` and `set-tsconfig-root-dir-for-ts6`. Without the first, the production build fails outright with `TS5101: Option 'baseUrl' is deprecated and will stop functioning in TypeScript 7.0`.

`add-ignore-deprecations-for-ts6` wrote `"ignoreDeprecations": "6.0"` into every project tsconfig, including `apps/bite-tribe-firebase/functions/tsconfig.json` — the one project the workspace compiler does not necessarily build. That project carries its own `node_modules` with `typescript ^5.7.3`, and TypeScript 5.x rejects the value outright with `TS5103: Invalid value for '--ignoreDeprecations'`. CI never saw it, because it installs only the workspace root and the functions `tsc` therefore resolves to the workspace TypeScript 6; a developer who has installed the functions dependencies got TypeScript 5.9.3 instead, and `npm run build` inside `apps/bite-tribe-firebase/functions` failed. That build is a dependency of `bite-tribe-firebase:firebase-build`, so it blocked `nx e2e`, `npm run development`, and the `firebase deploy --only functions` predeploy hook alike. The flag was removed from that one tsconfig: unlike the Angular projects it carries no `baseUrl` and nothing else deprecated, and the config compiles clean under both TypeScript 5.9.3 and 6.0.3 without it. Do not let a future `nx migrate` put it back there. The version split between the workspace (`6.0.3`) and the functions package (`^5.7.3`) is unchanged and still decides which compiler produces a deploy artifact.

Issue [#1378] retired the rest of that debt, so no tsconfig carries `ignoreDeprecations` any more and none sets an option TypeScript 7 removes. `tsconfig.base.json` moved from `moduleResolution: "node"` to `"bundler"`, dropped `baseUrl` (every `paths` target now starts with `./`, which TypeScript requires without a `baseUrl`), and raised `target` from `es2015` to `es2022`, the value every app already set. The 28 Jest spec tsconfigs and the two Playwright e2e tsconfigs that still named `node10` or `node` now use `bundler`; TypeScript 6 accepts it with `module: "commonjs"`. The four defaults the migration pinned in the base were removed rather than kept: `esModuleInterop: false` is itself removed in TypeScript 7; `strict: false` was inert, because every project tsconfig already sets `strict: true`; `types: ["*"]` reached only the four app `tsconfig.editor.json` files and the Storybook host configs, and of those only `apps/bite-tribe/tsconfig.editor.json` needed it (its `test-setup.ts` calls `jest`), so that one now names `jest` and `node` itself; and `noUncheckedSideEffectImports` only adds diagnostics. Resolving packages through `bundler` also made two spec files type-check for the first time, and both needed a one-line fix. The production bundles of `bite-tribe`, `bite-tribe-business`, `bite-tribe-admin`, and `cv` are byte-identical to `develop` when built from the same path, apart from the `ngsw.json` timestamp.

One adaptation was made beyond the migration output. Two of the components `change-detection-eager` pinned to `Eager` failed `@angular-eslint/prefer-on-push-component-change-detection`, a rule this workspace already enforces. All six production components are `OnPush`-safe by construction — `storybook-host`'s `App` holds one constant title and `NxWelcome` is a fully static template, `cv`'s `AppComponent` assigns readonly arrays once and `Technology` reads only `input()` signals, `DeleteAccount` keeps its only mutable state in a `signal()`, and `PrivacyPolicy` is signal- and computed-driven — and both applications are zoneless, so nothing outside a signal write or an explicit `markForCheck` drives change detection under either strategy. Those six therefore take the new v22 `OnPush` default. The two spec host components keep `Eager`, because their tests mutate plain fields and rely on `fixture.detectChanges()` re-rendering the host.

No production source adaptation was needed. The workspace uses none of the removed or changed APIs on either side of the upgrade: no `tapResponse` callback signature, no `data-persistence` sub-package, no `signalState` union slices (NgRx 22); and no `ChangeDetectorRef.checkNoChanges`, `ComponentFactoryResolver`, `createNgModuleRef`, `provideRoutes`, `CanMatchFn`, `TitleStrategy`, Hammer.js, JSONP, `reportProgress`, or `@angular/animations` import (Angular 22).

Validation run for issue [#1037] (Node 24 target; run under Node 22 in the agent sandbox, so `npm install` used `--ignore-scripts` because the `sharp` prebuilt-binary postinstall stays blocked by the egress policy, the same limitation recorded for the earlier phases): `bite-tribe`, `bite-tribe-business`, and `cv` production builds passed; `nx run-many -t test --all` passed for all 83 projects; lint passed for `bite-tribe`, `bite-tribe-business`, `cv`, `storybook-host`, `common-ui-card`, and `bite-tribe-e2e` under `angular-eslint@22` and `typescript-eslint@8.68` (only the three pre-existing `playwright/expect-expect` warnings remain); the Firebase Functions `tsc` build is clean under TypeScript 6; the Storybook host build passed on `@storybook/angular@10.5.10`; and `git diff --check` is clean.

The three gates the sandbox could not run were then executed by CI rather than deferred. [Run 2809](https://github.com/muhammedgaygisiz/travellers-apps/actions/runs/32866446626) on commit `a6761fc` is green end to end, and its jobs cover most of the Phase 4 gate directly:

| Gate                                                 | CI job                                                                                                                                   | Result |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Full production builds for every Angular application | `bite-tribe-build`, `bite-tribe-business-build`                                                                                          | pass   |
| All focused and affected Jest suites                 | `tests` (with Codecov coverage)                                                                                                          | pass   |
| Storybook build and direct Loki visual regression    | `loki` — full suite through the upstream CLI against the committed `.loki/reference` images, headless Chrome in Docker, 4m 31s, blocking | pass   |
| Serial Playwright E2E against Firebase emulators     | `e2e` (6m 43s) and `business-e2e`                                                                                                        | pass   |
| Lint and Stylelint across the workspace              | `lint`, `stylelint`                                                                                                                      | pass   |

So Loki visual regression and both Playwright E2E suites did run for this phase, against real emulators and committed reference images, and neither reported a difference. This is the first phase of the epic where those two gates were actually executed rather than carried forward.

CI has no native job, and the Playwright suites drive headless Chromium rather than a WKWebView or an Android WebView, so the native half of the gate was executed by hand on a physical Android device. That run is recorded below. What remains genuinely unexecuted after it is iOS only: the iOS build and a WKWebView pass.

### Phase 4 Android device validation

Run on 25 August 2026 against a Samsung Galaxy A56 (`SM-A566B`, Android 16, SDK 36) on the branch head, using a production `bite-tribe` bundle built with `NX_APP_BITE_TRIBE_APP_CHECK_ENFORCED=true` and installed through `nx run bite-tribe-android:run`. The setup this needs is written down in [Implementation - Android Device Testing](../implementation/android-device-testing.md).

`nx run bite-tribe-android:sync` produced **no committed native diff**, which is the outcome issue [#1038] established for a version-only move inside the Capacitor 8 family. `capacitor.build.gradle` and `variables.gradle` are unchanged, and the copied bundle is the one just built.

| Check                                                       | Result                                                                |
| ----------------------------------------------------------- | --------------------------------------------------------------------- |
| Translations in a non-English locale, force-quit cold start | pass — German and Arabic both render from their own catalogues        |
| Ionic overlays, each opened twice                           | pass — alert, toast and modal, identical on the second open           |
| The ten templates `safe-optional-chaining` rewrote          | pass on the four reachable bite-tribe surfaces; see the residue below |
| App Check enforced-mode gate                                | pass in both directions                                               |

The translation check is the one the device run existed for, and it clears the concern directly. Angular 22 makes root `HttpBackend` resolve to `FetchBackend`, and neither application calls `provideHttpClient()`, so both Transloco loaders moved from `XMLHttpRequest` to `fetch()` (see issue [#1375]). Inside the Capacitor WebView the loader reads `/assets/i18n/<lang>.json` off the local bundle scheme rather than over the network, which is the case Chromium never exercised. Attaching to the WebView over CDP shows `en.json` and `ar.json` both returning `200` from `https://localhost/assets/i18n/` with resource type `Fetch` rather than `XHR`. So the transport did move, and it reads the bundle scheme correctly. German and Arabic cold starts after a force-quit render their own catalogues (`Entdecken. Probieren. Teilen.` / `ابحث عنه. جربه. شاركه.`), and screens deeper in the app stay translated. A failure here would have been invisible in English, because `en` is the fallback.

Overlays were opened twice each, because Angular 22 removes styles when the associated host is dropped and Ionic builds overlays outside the Angular component tree. Alert, toast and modal were measured on both opens and were identical in background, radius, width and classes, with only Ionic's normal per-overlay `z-index` increment differing. The toast case is the stronger one: it is presented at the app root and survives the navigation that destroys the settings page which raised it.

App Check was exercised in both directions rather than only the happy path. The first launch failed Play Integrity attestation, and the enforced gate correctly blocked with its translated retry screen and no partial Firebase screens, which is the behaviour issue [#933] specifies. After the debug secret was allow-listed the gate released and initial navigation resumed. The production build also strips `NX_APP_BITE_TRIBE_IS_DEV` and `NX_APP_BITE_TRIBE_APP_CHECK_DEBUG_TOKEN`, confirmed by reading the inlined `process.env` object out of the built bundle, so this genuinely ran under enforcement.

Two of the ten rewritten templates could not be exercised on the device, and neither is a gap in the upgrade:

- `libs/bite-tribe/restaurant/page/.../menu-item/menu-item.component.html` is **dead code**. Two components share the name `MenuItemComponent`; the one `category.component.ts` imports is `libs/bite-tribe/menu/page/.../menu-item/`, which carries no shim. The shimmed one is referenced only by its own spec, so it renders on no screen. That is worth folding into issue [#1374] as a scope note: the shim can be deleted with the component rather than migrated.
- The onboarding identity step is unreachable on an onboarded account. Its shim is the same `@let photoUrl = $safeNavigationMigration(form.get('photoUrl')?.value)` construct as `edit-profile.page.html`, which was verified on the device. This is recorded as inferred, not observed.

The four surfaces that were verified against real production data are the Bite card, Bite details, profile with its header, and edit profile. Both branches of the distance binding were covered: `-` with location denied, and real values once granted. Bite details covers seven of the twenty-one shim sites in one screen, including dual-currency prices, German relative time, and the Leaflet map, whose marker paints on the device although it never does in Loki's Docker Chrome.

Two defects were found during the run and filed as `P0`, neither caused by this upgrade. The restaurant page has no loading state and offers its menu button before the restaurant document resolves (issue [#1381]), and the menu page has neither a loading nor a failure state, so an unresolved menu is indistinguishable from an empty one (issue [#1382]). Both were confirmed against unchanged code: the branch changes **zero `.ts` files**, and every component in the restaurant and menu path already declared `ChangeDetectionStrategy.OnPush` explicitly before and after, so the v22 default change does not reach them.

Two environment observations that are not defects in the app. The Gradle build requires a JDK 21 toolchain and fails on a Homebrew JDK 25 default, which [Implementation - Store Release Steps](../implementation/store-release-steps.md) documents for the release script but which the debug `:run` path had no written answer for until [Implementation - Android Device Testing](../implementation/android-device-testing.md). And the WebView logs two `403`s from `firebase.googleapis.com/.../webConfig` and `firebaseinstallations.googleapis.com`, reading `Requests from referer https://localhost/ are blocked` — an HTTP-referrer restriction on the Firebase web API key that does not cover the Capacitor origin. Those are the Firebase JS SDK's own internal fetches and never pass through Angular's `HttpClient`, so Angular 22 cannot have caused them; Analytics falls back to the local measurement id, while Installations fails outright, which is what FCM registration depends on.

Angular 22 deprecates `@angular/animations` in favour of `animate.enter`/`animate.leave`. It was left out of this version move because removing it is adoption work, and issue [#1380] has since removed it; see Dependency inventory.

## Inferred Targets

### Jest inferred targets

Status: complete (issue [#1379]). The deprecated `@nx/jest:jest` executor is gone from the workspace. `@nx/jest/plugin` is registered in `nx.json` and infers one `test` target per project from its `jest.config.{ts,cts}`; 82 `project.json` files lost their Jest target and nothing replaced it in them. Nx 24 removes the executor, and this was deliberately run on the settled Nx 23 workspace rather than under the time pressure of the next major.

`nx g @nx/jest:convert-to-inferred` was run and its output reviewed rather than accepted. Two things in it were rejected:

- **It inlined the shared configuration into all 82 projects.** The generator copies the `targetDefaults` inputs, `passWithNoTests`, and the `ci` configuration into every `project.json` and leaves the now-dead `@nx/jest:jest` `targetDefaults` key behind — roughly 2,000 added lines and 83 places to edit the next time the input list changes. Instead the `targetDefaults` entry was re-keyed from `@nx/jest:jest` to `test` in the array form with `filter: { plugin: "@nx/jest/plugin" }`, which scopes it to the inferred targets and keeps it in one place.
- **It pinned the plugin to an 83-entry `include` list.** That list has to be edited by hand for every new library, and a forgotten entry means a library with tests and no `test` target. It was replaced with a two-entry `exclude`, so new libraries are covered automatically.

Decisions taken:

| Question                                 | Decision                                                                                                                                                                                                 |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where shared Jest task config lives      | `nx.json` `targetDefaults.test`, filtered to `@nx/jest/plugin`. Target defaults outrank an inferred target's own values, so this entry — not the plugin — owns the cache inputs.                         |
| The story exclusions                     | Carried over verbatim. The plugin's own inputs do not exclude `*.stories.*`, `.storybook/**`, or `tsconfig.storybook.json`; losing them degrades cache correctness silently.                             |
| `codeCoverage` in the `ci` configuration | Renamed to `coverage`. The inferred target shells out to the `jest` CLI, which has no `--codeCoverage` flag. Nothing in CI or `package.json` runs `-c ci`, so the entry stays inert.                     |
| Jest toolchain in the cache key          | Added `externalDependencies: [jest, @nx/jest, ts-jest, jest-preset-angular]`, which the plugin computes per project. Dropping it would leave toolchain versions out of the task hash.                    |
| `apps/bite-tribe-firebase/functions`     | Excluded. It keeps its explicit `nx:run-commands` `test` target with `--runInBand`, and the `plugin` filter keeps the new target defaults off it, so it is byte-identical to before.                     |
| `apps/storybook-host`                    | Excluded. It has a Jest config and one never-run spec; inferring a target would newly enter it into CI, which is a separate decision from this conversion.                                               |
| `useInferencePlugins`                    | Stays `false`. It gates only whether generators and `nx add` register plugins automatically; it has never gated the plugins listed explicitly in `nx.json`, as the four already-registered plugins show. |

`NODE_MODULES_TO_IGNORE` was untouched. It lives inside each project's Jest config, not in the executor options, so the 63 configs that use it for `@ionic`, `@stencil`, `@capacitor`, and `@jsverse` are unaffected.

#### Jest inferred targets validation gate

Validation run for issue [#1379] (Node 24.13.0 locally; the repo pins 24.18.0):

- `nx run-many -t test --all --skip-nx-cache` — 83 of 83 projects passed in 3m 37s, with no deprecation warning.
- `nx run-many -t test --all` twice more — second run populated the cache, third run was 82/83 hit in 1.4s. The one miss is `functions:test`, which was never cached before this change either.
- A story file was appended to and `nx run-many -t test --all` stayed at 82/83 hit, proving the story exclusions survived the conversion.
- Project graph diffed before and after: the same 90 projects and the same 83 `test` targets, with identical resolved `inputs`, `cache`, and coverage `outputs` for every one.
- `nx run bite-trail:test --coverage --coverageReporters=cobertura` produced `coverage/libs/bite-tribe-common/bite-trail/cobertura-coverage.xml`, matching what the CI `tests` job and Codecov expect.
- `git diff --check` is clean.

CI coverage and `nx affected` behavior over a real base still need a pipeline run to confirm; a local run cannot prove them.

### ESLint inferred targets

Status: complete (issue [#1379]). `@nx/eslint:lint` carries the same Nx 24 removal deadline as the Jest executor and was converted in the same change, after the deprecation was raised on the issue. 84 `project.json` files lost their `lint` target. `@nx/eslint/plugin` was already registered, so 6 projects were already running on inferred lint targets — that head start is what made the conversion's real behaviour observable before committing to it.

The now-dead `@nx/eslint:lint` `targetDefaults` entry was deleted outright rather than re-keyed the way the Jest one was. The plugin's own inputs are a superset of it: they add each project's own `eslint.config.mjs` and its tsconfig `extends` chain, and they drop `{workspaceRoot}/.eslintrc.json`, which has not existed in this workspace for some time. Editing a library's ESLint config now invalidates that library's lint cache, which the flat workspace-wide input list never did.

Three defects surfaced, all of them pre-existing and all of them latent only because the executor ran ESLint from the workspace root. They are written up as a rule in [Architecture - Nx Workspace](../architecture/nx-workspace.md):

| Defect                                                                                                                                                                                                                                             | Fix                                                                                   |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `functions` infers `lint` from its own `package.json` script, `cd ../../.. && npx nx run functions:lint`, so the task invokes itself. Nx detects the loop and fails the task.                                                                      | An explicit `nx:run-commands` `lint` target in `project.json`.                        |
| The root `eslint.config.mjs` ended with two eslintrc-era blocks using the `extends` key. `files: ['*.js']` matches nothing at the workspace root, so they were dead; from a project root they match `env-var-plugin.js` and ESLint aborts the run. | Both blocks removed. Neither had ever contributed a rule.                             |
| `apps/storybook-host` ignored its gitignored Nx-graph bundle with a workspace-root-relative path that stops matching once the basePath is the project root — 12,513 errors.                                                                        | The ignore now carries both the workspace-relative and the project-relative spelling. |

`functions` also runs its ESLint from the workspace root rather than the project root, because that directory carries its own nested `node_modules` with ESLint 8.57.1; a project-root cwd resolves that copy instead of the workspace's ESLint 9.33.0 and dies on a typescript-eslint rule it cannot load.

### Storybook lint rules

Status: complete (issue [#1379]). Removing the dead eslintrc blocks revealed that `eslint-plugin-storybook` — installed at `^10.5.10` — had never linted anything. The old block was `extends: ['plugin:storybook/recommended']` with `files: ['*.stories.*']`, and an unprefixed glob only matches files directly in the basePath directory, never a story nested under `src`. It was reinstated as `...storybook.configs['flat/recommended']`, whose own globs are `**/`-prefixed.

Enabling it produced 25 `storybook/prefer-pascal-case` warnings across 8 story files in 6 libraries, and one hard error: `storybook/no-uninstalled-addons` resolves its `packageJsonLocation` against `process.cwd()`, which the inferred `lint` target sets to a project root that has no `package.json`. That rule is now configured in `apps/storybook-host/eslint.config.mjs`, the only project with a `.storybook/main.ts`.

All 25 exports were renamed to PascalCase. The rename does not touch a single visual reference: Storybook derives story names with `startCase`, so `imageLoaded` and `ImageLoaded` both yield `Image Loaded`, leaving the story id and every `.loki/reference` filename unchanged. This is recorded in [Implementation - Storybook](../implementation/storybook.md) so a future reviewer does not mistake it for a reference-invalidating change.

#### ESLint inferred targets validation gate

- `nx run-many -t lint --all --skip-nx-cache` — 90 of 90 projects passed, with no deprecation warning.
- Findings compared project by project against a pre-conversion baseline: **0 errors and 62 warnings before, 0 errors and 62 warnings after, every project identical**. The 62 warnings are pre-existing and untouched.
- `nx run-many -t lint --all` a second time — 90/90 cache hit.
- Project graph diffed before and after: the same 90 `lint` targets, none lost, none gained, and no change to any target's `cache` flag.
- `nx run functions:lint` reports the same 17 warnings as the executor did with its `lintFilePatterns` scoping.
- `nx run-many -t test --all` re-run after the `nx.json` edit — 83 of 83 still pass, 82/83 cache hit.

## Separate Migration Tracks

The following should not be bundled into the Nx or Angular major migrations:

| Track                                            | Rule                                                                                             |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Capacitor core and plugins                       | Upgrade the Capacitor 8 family together, run Capacitor sync, and validate both native platforms. |
| Capacitor Firebase plugins                       | Keep their versions aligned and validate every native Firebase integration.                      |
| Firebase client, Admin SDK, Functions, and tools | Separate frontend SDK updates from backend major-version changes such as Firebase Admin.         |
| Stylelint                                        | Upgrade `nx-stylelint`, Stylelint, and both shared configs as one dedicated batch.               |
| Transloco                                        | Treat its major upgrade as an application compatibility change, not an Nx requirement.           |
| Commitlint and formatting                        | Upgrade independently unless an Nx migration explicitly requires a compatible version.           |

### Capacitor 8 native stack alignment (issue [#1038])

Status: complete (issue [#1038]). The Capacitor 8 family was moved off its mixed `8.0.0`/`8.0.1`/`8.3.0` pins onto one consistent set of compatible Capacitor 8 releases, kept separate from the Nx and Angular tracks. `@nxext/capacitor` stays on `23.0.0` (owned by the Nx track) and `@capacitor/assets` stays on `3.0.5` (a standalone asset-generation tool on its own major, not part of the Capacitor 8 runtime family).

| Package group                                                                                                                           | From                          | To      |
| --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | ------- |
| Capacitor core, CLI, Android, iOS (`@capacitor/core`, `/cli`, `/android`, `/ios`)                                                       | `8.0.0`                       | `8.4.2` |
| `@capacitor/app`                                                                                                                        | `8.0.0`                       | `8.1.1` |
| `@capacitor/app-launcher`                                                                                                               | `8.0.0`                       | `8.0.1` |
| `@capacitor/camera`                                                                                                                     | `8.0.0`                       | `8.2.1` |
| `@capacitor/filesystem`                                                                                                                 | `8.0.0`                       | `8.1.2` |
| `@capacitor/geolocation`                                                                                                                | `8.0.0`                       | `8.2.0` |
| `@capacitor/haptics`                                                                                                                    | `8.0.0`                       | `8.0.2` |
| `@capacitor/keyboard`                                                                                                                   | `8.0.0`                       | `8.0.5` |
| `@capacitor/preferences`                                                                                                                | `8.0.0`                       | `8.0.1` |
| `@capacitor/push-notifications`                                                                                                         | `8.0.0`                       | `8.1.2` |
| `@capacitor/splash-screen`                                                                                                              | `8.0.0`                       | `8.0.2` |
| `@capacitor/status-bar`                                                                                                                 | `8.0.0`                       | `8.0.3` |
| `@capacitor/network`, `@capacitor/share`                                                                                                | `8.0.1`                       | `8.0.1` |
| `@capawesome/capacitor-file-picker`                                                                                                     | `8.0.1`                       | `8.0.3` |
| All eight `@capacitor-firebase/*` plugins (analytics, app-check, authentication, crashlytics, firestore, functions, messaging, storage) | mixed `8.0.0`/`8.0.1`/`8.3.0` | `8.3.0` |

The eight `@capacitor-firebase/*` plugins were the only real drift risk: they were spread across `8.0.0`, `8.0.1`, and `8.3.0`, and are now on one release family (`8.3.0`). `@capacitor-firebase/*@8.3.0` peers `@capacitor/core >=8.0.0` (satisfied by `8.4.2`) and `firebase ^12.6.0`; the installed `firebase@12.6.0` and the existing `overrides` that pin `firebase` to `12.6.0` for the Firebase plugins both stay valid, so no `firebase` change was needed on this track (that is the separate issue [#1034] backend/client track).

Version pins live only in the root `package.json`; both wrapper `package.json` files (`apps/bite-tribe-android`, `apps/bite-tribe-ios`) reference the root `node_modules` by path, and the committed native manifests (`capacitor.settings.gradle`, `capacitor.build.gradle`, and the `Podfile` until issue [#2445] replaced it with `CapApp-SPM/Package.swift`) reference each plugin by path rather than by version. Because no plugin was added or removed, a version-only bump within the Capacitor 8 family produces no native manifest diff.

One source-level adaptation was required. `@capacitor/geolocation@8.2.0` added four fields to `Position.coords` (`magneticHeading`, `trueHeading`, `headingAccuracy`, `course`, each `number | null | undefined`, populated only during `watchPosition`). The details page Storybook story (`libs/bite-tribe/details/page/.../details.page.stories.ts`) builds a mock position with `satisfies Position`, so the missing keys failed the Storybook build with a `TS2739` compile error, which in turn failed the Loki visual-regression CI job that consumes that build. Added the four keys as `null` (correct for a static, non-watch position); no visual reference changed. Production code was unaffected because `libs/bite-tribe/home/data-access/src/lib/home-data-access.service.ts` constructs its geolocation object with an `as GeolocationPosition` cast, and the `.spec.ts` position mocks are not type-checked by the Storybook build.

The tracked changes are therefore `package.json`, `package-lock.json`, and the one story mock.

Validation run for issue [#1038] (Node 24 target; run under Node 22 in the agent sandbox): `npm install` regenerated `package-lock.json` with every Capacitor 8 package resolved to the aligned versions above (the `sharp` prebuilt-binary postinstall stayed blocked by the sandbox egress policy, the same environmental limitation recorded for issues [#1030]/#1033, so the lockfile was settled with `--ignore-scripts`); `npx cap doctor` reports installed `@capacitor/{cli,core,android,ios}` at `8.4.2` matching latest with no problems; `npx cap update` from `apps/bite-tribe-android` enumerated all 22 Capacitor plugins at the aligned versions and rewrote the Android plugin manifests with no committed diff (it only failed writing the gitignored build-time `android/app/src/main/assets/capacitor.plugins.json`, which is not part of the committed tree); `git diff --check` is clean. Full `cap sync` copy (needs the web build in `dist/apps/bite-tribe`), the iOS `pod install`, and the Android/iOS device builds and Firebase-integration smoke checks were deferred to CI/device runs because they need the native toolchains, CocoaPods, and a macOS/Android build host, consistent with the deferrals recorded for the earlier phases.

### Firebase client and backend tooling (issue [#1034])

Status: complete (issue [#1034]). The Firebase web client, the Functions/CLI tooling, and the Admin SDK backend major were upgraded as three separate commits by risk under the tracking issue, and kept off the Nx and Angular tracks.

| Package                   | From     | To        | Track / risk                                |
| ------------------------- | -------- | --------- | ------------------------------------------- |
| `firebase` (web client)   | `12.6.0` | `12.16.0` | Frontend, within major 12                   |
| `firebase-functions`      | `7.0.3`  | `7.3.0`   | Backend tooling, within major 7             |
| `firebase-tools`          | `15.2.1` | `15.24.0` | Backend tooling, within major 15            |
| `firebase-functions-test` | `3.4.1`  | `3.5.0`   | Backend dev tooling, within major 3         |
| `firebase-admin`          | `13.6.0` | `14.2.0`  | Backend major (explicit step, API-reviewed) |

Three commits landed so their differing risk stays separately reviewable and revertible:

1. Frontend client `firebase` 12.6.0 -> 12.16.0. The six `@capacitor-firebase/*` `firebase` override pins were aligned to 12.16.0 so the plugins resolve the same hoisted client. Validated by the `bite-tribe` production build.
2. Backend tooling `firebase-functions` 7.3.0, `firebase-tools` 15.24.0, `firebase-functions-test` 3.5.0, keeping `firebase-admin` on 13 so the low-risk change stays isolated from the Admin major.
3. `firebase-admin` 13 -> 14. v14 removes the legacy `admin.*` namespace API, so all 41 namespace-using function files were migrated to the modular SDK: `admin.firestore()`/`auth()`/`messaging()`/`storage()` -> `getFirestore()`/`getAuth()`/`getMessaging()`/`getStorage()`, `admin.initializeApp`/`admin.apps` -> `initializeApp()`/`getApps()` from `firebase-admin/app`, `admin.firestore.<Type>` -> named type imports from `firebase-admin/firestore`, and the emulator-spec teardown `app?.delete()` -> `deleteApp(app)`. Unit-test mocks moved from the `firebase-admin` namespace to the matching modular subpaths (`getFirestore`/`getAuth`).

Admin 14 API review:

- v14 requires Node `>=22`; the workspace is pinned to Node 24, so the deploy runtime stays in range.
- The functions use only stable APIs (`sendEachForMulticast`, `getFirestore`, `getAuth`, `getMessaging`, `getStorage`); none of the removed InstanceID or legacy messaging surfaces are used.
- `firebase-functions-test@3.5.0` (dev-only) still peers `firebase-admin <=13`, one major behind the runtime. The published API is compatible, so `apps/bite-tribe-firebase/functions/.npmrc` mirrors the workspace root's `legacy-peer-deps=true` (the same mechanism introduced for the Nx 23 `@swc/cli` peer in Phase 2). Production function deploys omit devDependencies and never install `firebase-functions-test`, so the lag only affects local/CI test installs. Retire the setting once `firebase-functions-test` peers `firebase-admin 14`.

Validation run for issue [#1034] (Node 24 target; run under Node 22 in the agent sandbox): the `bite-tribe` production build passed on `firebase@12.16.0`; from `apps/bite-tribe-firebase/functions` the `tsc` build and `eslint` are clean and Jest passed (20 suites / 121 tests) against `firebase-admin@14.2.0`; `git diff --check` is clean. Emulator-backed and native Firebase integration checks (callable, trigger, scheduled, Auth, Firestore, Storage, App Check, and messaging behavior on the emulators and devices) remain deferred to CI/device runs, consistent with the earlier phases. A full strict `tsc` over the spec files surfaces pre-existing latent type issues in the restaurant and `user-country-codes` test helpers that predate this change and are not exercised by the project's build (specs excluded) or the ts-jest `isolatedModules` runner; they are unrelated to the Firebase upgrade and were left untouched to keep the change scoped.

### Independent lint and localization tooling (issue [#1039])

Status: complete (issue [#1039]). The remaining independent developer tooling was upgraded in three separately reviewable commits by compatible package group, kept off the Nx and Angular tracks.

| Package group                                     | From      | To                  |
| ------------------------------------------------- | --------- | ------------------- |
| Stylelint (`stylelint`)                           | `16.18.0` | `17.14.1`           |
| `stylelint-config-standard`                       | `38.0.0`  | `40.0.0`            |
| `stylelint-config-standard-scss`                  | `14.0.0`  | `17.0.0`            |
| `nx-stylelint`                                    | `18.0.0`  | `19.0.0`            |
| `@jsverse/transloco`                              | `7.6.1`   | `8.4.0`             |
| `@commitlint/cli`, `@commitlint/config-nx-scopes` | `19.8.1`  | `21.2.1` / `21.2.0` |
| `prettier`                                        | `3.6.2`   | `3.9.5`             |
| `commitizen`                                      | `4.3.1`   | `4.3.2`             |
| `lint-staged`                                     | `16.1.5`  | `17.1.0`            |
| `eslint-plugin-playwright`                        | `1.8.3`   | `2.10.5`            |
| `jsonc-eslint-parser`                             | `^2.1.0`  | `^3.1.0`            |

Three source-level adaptations were required:

- **Stylelint group.** `nx-stylelint@19` requires `stylelint@^17` (and `stylelint-config-standard >=40`, `stylelint-config-standard-scss >=17`), but it also moved `@nx/devkit` from a permissive `>=19.0.0` dependency to a pinned `^22.0.0`, which would nest an `@nx/devkit@22` generation under the hoisted `23.1.0`. An `overrides` entry (`nx-stylelint` -> `@nx/devkit@23.1.0`) keeps the workspace on a single Nx generation. Only the `nx-stylelint:lint` executor is used (the inference plugin is not registered in `nx.json`), and it consumes stable devkit utilities, so the override is safe. All five styled projects (`common-ui-page`, `password-validator`, `common-ui-coach-mark`, `auth`, `common-ui-card`) lint clean.
- **Transloco.** v8 pulls in a new ESM-only transitive dependency (`@jsverse/utils`, `type: module` with a `.js` entry). Jest does not transform `node_modules` by default, so every spec importing Transloco failed to parse it. `@jsverse` was added to the existing `NODE_MODULES_TO_IGNORE` transform allow-list (the same mechanism already used for `@ionic`/`@stencil`/`@capacitor`) in the 63 project Jest configs that define it. The app uses only stable Transloco APIs (`provideTransloco`, `TranslocoLoader`, `TranslocoPipe`, `TranslocoService` with `translate`/`langChanges$`/`getActiveLang`/`setActiveLang`, `Translation`); there is no `TRANSLOCO_SCOPE`/scoped-lazy usage, so lazy loading remains the single-file HTTP loader per language.
- **Prettier.** Prettier 3.7+ collapses short union/`extends` types that fit within `printWidth` onto one line. Eight source files were reformatted to that rule so the bump introduces no new formatting debt; the pre-existing unformatted files (identical count under 3.6.2 and 3.9.5) were left untouched as unrelated debt.

`nx-mcp` was kept at `0.3.0` (see the dependency inventory table): its intended use is unverified, it has no `nx`/`@nx` dependency, and no committed MCP config or script references it, so it was not upgraded to `0.25.0`.

Validation run for issue [#1039] (Node 24 target; run under Node 22 in the agent sandbox, so `npm install` used `--ignore-scripts` because the `sharp` prebuilt-binary postinstall stays blocked by the egress policy, the same limitation recorded for the earlier phases): all five `stylelint` targets pass with no nested `@nx/devkit`; `nx run-many -t test --all` passes for all 81 projects (including component specs that render the Transloco pipe); the `bite-tribe` production build completes on Transloco 8; `nx lint bite-tribe-e2e` (eslint-plugin-playwright 2) and `nx lint push-notifications` (jsonc-eslint-parser 3) pass; commitlint 21 with config-nx-scopes 21 enforces the Nx-project scope-enum against Nx 23; `prettier --check` shows no new debt beyond the pre-existing files; lint-staged 17 loads its config; and `git diff --check` is clean. Native/emulator checks remain deferred to CI/device runs, consistent with the earlier phases.

## Winter 2026 Round (Epic [#2437])

The second round moves every dependency to its latest release and, in the same epic, adopts what the releases bring. Its order and blockers live on the epic; this page records what each step changed in the workspace.

### In-major updates (issue [#2438])

Every dependency moved to the latest release of its current major on 7 December 2026: Angular 22.3, Nx 23.3.3, NgRx 22.0.1, Capacitor 8.6.3 with every plugin on its latest 8.x, `@capacitor-firebase/*` 8.7.0, Ionic 8.8.21, Storybook 10.6, Jest 30.5, Playwright 1.65, typescript-eslint 8.75, angular-eslint 22.8, `firebase` 12.19.0, `firebase-tools` 15.38, and in the functions project `firebase-admin` 14.5.1 and `firebase-functions` 7.4.0. `nx migrate` ran for Nx and Angular; none of their migrations changed a file.

- The iOS app adopted the UIScene lifecycle Capacitor 8.5 introduced; see the `iOS Scene Lifecycle Rule` on [Architecture - Capacitor](../architecture/capacitor.md).
- The plugin patch releases moved three native iOS libraries a major: `IONCameraLib` 2.0.0, `IONFilesystemLib` 2.0.1, `IONGeolocationLib` 3.0.0. A stale local CocoaPods spec cache reports this as a deployment-target conflict; `pod repo update trunk` followed by a targeted `pod update` of the three resolves it.
- `firebase-admin` 14.5 moved the functions project to `@google-cloud/storage` 8, whose HTTP clients (`teeny-request` 11, `gaxios` 7/8) load the ESM-only `node-fetch` 3 with a dynamic `import()`. Jest refuses that without `--experimental-vm-modules`, so `jest.emulator.config.cjs` now compiles those packages to CommonJS; the reason is in the config's header.
- The consumer app's initial bundle budget rose from 3 MB to 3.25 MB (`RD-QG-4` on [Recorded Decisions](../decisions/recorded-decisions.md)).

### Audit findings and npm overrides (issue [#2439])

`npm audit fix` without `--force` changed only the lockfiles and took the root workspace from 117 to 84 findings (critical 5 to 1), and the functions project from 5 to 2, with no production finding left there. Three overrides close what remained in the production dependencies; each stays inside the major its parent declares and is scoped to that parent.

Every `overrides` entry in the root `package.json` and why it exists:

| Parent                              | Pinned                           | Why                                                                                                                                                             |
| ----------------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@angular-devkit/build-angular`     | `jest`, `jest-environment-jsdom` | Keeps the whole Jest set on one version (issue [#1036]); moves with the workspace's Jest.                                                                       |
| `@angular-devkit/build-angular`     | `http-proxy-middleware` `4.2.2`  | The parent pins `4.2.1` exactly, which an audit advisory covers; `4.2.2` is the fixed patch (issue [#2439]).                                                    |
| `nx-stylelint`                      | `@nx/devkit`                     | v19 declares `@nx/devkit@^22` as a direct dependency; the pin resolves it to the workspace's Nx (issue [#1039]).                                                |
| six `@capacitor-firebase/*` plugins | `firebase`                       | The plugins resolve the same hoisted `firebase` client as the apps (issue [#1034]).                                                                             |
| `@typescript-eslint/eslint-plugin`  | `@typescript-eslint/parser`      | One parser instance in the lint run (issue [#1039]); moves with typescript-eslint.                                                                              |
| `@firebase/firestore`               | `@grpc/grpc-js` `1.14.7`         | Firestore declares `~1.9.0`, and every 1.9 release is covered by an advisory; 1.14 is the same major. The browser bundle does not include gRPC (issue [#2439]). |
| `nx`                                | `undici` `7.30.5`                | Nx pins `7.29.0` exactly, which an advisory covers; `7.30.5` is the latest 7.x (issue [#2439]).                                                                 |

Critical and high findings left open on 7 December 2026, none in the production dependencies of either project (the root workspace keeps one moderate production finding and about 70 moderate development ones):

- **`tar` (critical, development only).** The advisory covers every 7.x release and the first fixed version is `8.0.2`. tar 8 is a new API (promises instead of Node streams, no `sync` option), and `@capacitor/cli`, `firebase-tools` and `node-gyp` all declare `^7`, so an override would break them. It closes when those tools move to tar 8.
- **`sharp`, and the `@capacitor/cli` 5 nested in `@capacitor/assets` 3 (high, development only).** Closed by `@capacitor/assets` 4 (issue [#2444]).
- **`webpack-dev-middleware` 6 in `@storybook/builder-webpack5` (high, development only).** It closes with Storybook 11 (issue [#2442]).

### ESLint 10 (issue [#2440])

ESLint moved from 9.39 to 10.16.0 and `@eslint/js` to 10.0.1 on 7 December 2026; ESLint 9 reached end of life on 6 August 2026. Every plugin the workspace uses accepts ESLint 10 (angular-eslint 22.8 and typescript-eslint 8.75 name it in their peer range, the others have an open lower bound or no ESLint peer), and the flat configs load unchanged.

- `eslint-config-google` and `eslint-plugin-import` were removed. No config has referenced either since the functions project moved to the root flat config.
- ESLint 10 adds `no-useless-assignment` to `recommended`. It found one place: `OnboardingService.next()` kept an `advanceToNextStep` flag that was `true` on every path reaching its check, so the flag is gone and the step index advances unconditionally after the re-entry guard is released.

### Ionic 9 (issue [#2441])

`@ionic/angular` moved from 8.8.21 to 9.0.15 and `@ionic/angular-toolkit` from 12.3.0 to 13.0.0 on 8 December 2026. `npx @ionic/migrate` performed the import move; everything it flagged for review was checked by hand.

- **Entry points.** The standalone build is now `@ionic/angular`, and the old lazy build moved to `@ionic/angular/lazy`. All 521 files that imported `@ionic/angular/standalone` now import `@ionic/angular`. The migrator moved the former `@ionic/angular` imports (`NavController`, `Platform`, `IonicRouteStrategy`, event types) to `@ionic/angular/lazy`; they were pointed back at `@ionic/angular`, which exports them too, and `AngularDelegate`, the one name the standalone entry does not re-export, now comes from `@ionic/angular/common`. The `no-restricted-imports` rule that guards against the overlay-controller hang of issue [#1219] now bans `@ionic/angular/lazy` outright; see [Current State - Known Issues](known-issues.md).
- **Elements a story never imports stay undefined.** On Ionic 8 the `Components/Card` story rendered `ion-card-header`, `ion-card-title`, `ion-card-subtitle` and `ion-card-content` although nothing in it imported them; on Ionic 9 they stay undefined and render as plain text. Application templates cannot hit this (Angular's compiler rejects an unknown element), but story templates are compiled at runtime. A check of all 745 stories for undefined `ion-*` elements found only that story, which now imports its card parts.
- **`ion-item` moves its `aria-label`.** A clickable `ion-item` puts the host's `aria-label` on its native button inside the shadow root and keeps it in sync. The accessible name is unchanged; a spec that read the label from the host now reads it from the native button.
- **Behaviour Ionic 9 changes, kept as Ionic ships it.** The handle of the three sheet modals (guest Bites, dietary filter, dietary dispute) is now focusable and cycles the breakpoints when tapped (`handleBehavior` defaults to `cycle`). A floating label next to slotted content (the price fields with the currency symbol in the category extras) floats only on focus or a value.
- **Not affected.** No `autocorrect` attribute, legacy picker, `ion-nav`, `IonicModule` or `~` CSS import exists in the workspace. Every `ion-select` with an `ionChange` handler uses the `popover` or `modal` interface, which already fired only on a real change. `ion-img` is deprecated in Ionic 9 and is replaced in issue [#2450].
- The consumer app's initial bundle fell from 3.07 MB to 2.97 MB (626 kB to 614 kB transferred).
- **Loki:** 100 references adopted, all from Ionic's changed form internals: the md-mode `ion-textarea` minimum height of 72px (review composers, dietary dispute note, order cancel reason, blog and dish editors) and a one-pixel shift of the text inside `ion-input` and `ion-select`.

### Storybook 11 and jest-preset-angular 17 (issue [#2442])

`storybook`, `@storybook/angular`, `@storybook/addon-docs` and `eslint-plugin-storybook` moved from 10.6.10 to 11.0.3, and `jest-preset-angular` from 16.2.0 to 17.0.3, on 8 December 2026. The Storybook host stays on the webpack-based `@storybook/angular` builder; the Vite-based builder is issue [#2451].

- **Sidebar order.** Storybook 11 no longer reads `parameters.options.storySort` from the preview. The order (Pages, Components, Admin, Business, Tech) moved to `storySorts` in `apps/storybook-host/.storybook/main.ts`.
- **`@nx/storybook` peer range.** No `@nx/storybook` release, including the 24.x line and its canaries as of 8 December 2026, declares Storybook 11 in its peer range (`>=8.0.0 <11.0.0`). It installs because the workspace sets `legacy-peer-deps`, and `storybook doctor` reports the mismatch. The Storybook targets run through `@storybook/angular`'s own builders, and the build and Loki run are green on it. Re-check the peer range with Nx 24 (issue [#2443]).
- **`storybook/no-uninstalled-addons` path.** `apps/storybook-host/eslint.config.mjs` pointed the rule at `../../package.json`, which the rule resolves against the working directory. That is right for the inferred `lint` target (run from the project root) but points outside the repository when lint-staged runs ESLint from the workspace root, and the pre-commit hook crashed on the first commit that staged `main.ts`. The path is now absolute, built from the config file's own location.
- **jest-preset-angular 17** drops the `ngJest` Jest-globals option, the `provideExperimentalZonelessChangeDetection` fallback and the `@angular/platform-browser-dynamic` peer; the workspace used none of them. It also deprecates `globalThis.ngJest` test-environment options, which `libs/bite-tribe/shell` still set; that setup now passes them to `setupZoneTestEnv()` like every other library.
- **Not affected.** No story or preview uses an API Storybook 11 removed (`parameters.viewport.defaultViewport`, `globalTypes` or `argTypes` `defaultValue`, `componentSubtitle`, `context.argTypes`, `kind`/`story`, `Story.story` annotations), and no story imports `@testing-library/*` directly. The Loki story-enumeration shim and the settle gate work unchanged.
- **Audit.** `@storybook/builder-webpack5` 11 brings `webpack-dev-middleware` 8.6, which closes the finding left open in issue [#2439]: the root workspace goes from 78 findings (1 critical, 6 high) to 75 (1 critical, 3 high), and no Storybook package is reported as high any more.
- **Loki:** the full suite passed against the existing references; no reference changed.

### Nx 24 (issue [#2443])

`nx` and every `@nx/*` package moved from 23.3.3 to 24.1.1 on 8 December 2026, and the `nx-stylelint` override of `@nx/devkit` moved with them. `nx migrate 24.1.1` ran 22 migrations through its migrate run; each change was reviewed:

- **`@nxext/capacitor` removed.** It has no Nx 24 release and declared `nx ^23`. Its `cap` executor ran the Capacitor CLI for the `cap`, `copy`, `open`, `run`, `sync`, `update` and `doctor` targets of `bite-tribe-ios` and `bite-tribe-android`; those are now `nx:run-commands` targets calling `tools/cap.mjs`, which does the same three steps (install in the app folder, `cap <command>`, remove that `node_modules`). Target names, default commands, the `ios-dev` configuration and the `--cmd` override are unchanged. The executor's "build first when `dist` is missing" step is gone: it ran the shells' `build` target, an `nx:noop`. The plugin's inferred `add` target, used nowhere, went with it. See [Architecture - Nx Workspace](../architecture/nx-workspace.md).
- **Removed executors.** Nx 24 drops `@nx/eslint:lint`, `@nx/jest:jest` and `@nx/playwright:playwright`. `visits-page` and `visit-summary` still used the first two (issue [#1379] converted every other project). Their explicit targets are gone and they take the inferred `lint` and `test` and the shared `targetDefaults` like every other library; the migration's extra ESLint plugin registration and project-filtered Jest defaults for those two were dropped. The four e2e projects now use the inferred `e2e` target (`playwright test` in the project root); the leftover `skipInstall` option was dropped, because `nx:run-commands` would pass it to Playwright, and `cache: false` keeps a cache hit from skipping e2e in CI.
- **Leftover eslintrc files.** `libs/common/geolocation`, `image-compression` and `utils` still carried an `.eslintrc.json` that extended a root `.eslintrc.json` that no longer exists. ESLint already linted them with the root flat config; the file only made the plugin infer their `lint` target. Each is now an `eslint.config.mjs` that re-exports the root config, with identical findings.
- **`affected.legacy: true`.** Nx 24's `nx affected` selects only the tasks a change reaches; the migration keeps the project-level selection CI relies on. Switching is a separate decision.
- **`readyWhen`** was added to the apps' `serve` and `serve-static` targets and to the Storybook dev server. Nothing depends on them with `waitFor: 'ready'` yet.
- **`@nx/storybook` 24.1.1** still declares `storybook >=8.0.0 <11.0.0`, so the Storybook 11 peer mismatch noted for issue [#2442] stays open.

### Independent majors (issue [#2444])

The dependencies no framework constrains moved to their latest major on 8 December 2026, one commit each:

| Package                                   | From             | To               | Notes                                                                                                                                                                                                                                                                            |
| ----------------------------------------- | ---------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@google-analytics/admin`                 | `9.2.0`          | `10.3.0`         | No code change. `analytics:report`, `analytics:digest`, `analytics:provision` (dry run), `analytics:bigquery --status` and `analytics:query` produced byte-identical output before and after, on the same day.                                                                   |
| `@google-analytics/data`                  | `6.1.0`          | `7.4.0`          | As above.                                                                                                                                                                                                                                                                        |
| `google-auth-library`                     | `9.15.1`         | `11.4.0`         | No code change. The BigQuery CLIs, `firestore:assert-indexes-ready` and `seed:qa` use only `GoogleAuth`, `getClient()`, `getAccessToken()` and `request()`. The functions resolve their own copy through `firebase-admin`.                                                       |
| `uuid`                                    | `11.1.1`         | `14.0.3`         | ES modules only, with its own types: `@types/uuid` was removed, and the unit tests use a root `__mocks__/uuid` (see [Implementation - Testing](../implementation/testing.md)).                                                                                                   |
| `commitizen`, `cz-conventional-changelog` | `4.3.2`, `3.3.0` | `5.0.1`, `4.0.0` | `npx cz` walked through every prompt and committed in a scratch repository. These are the newest releases that support the pinned Node 24.18.0: every later one (commitizen 5.0.2 to 6.0.0, cz-conventional-changelog 4.0.1 to 6.1.1) needs Node 24.22.3.                        |
| `@capacitor/assets`                       | `3.0.5`          | `4.0.0`          | No images are committed. Generated from the same sources, the iOS images are byte-identical; the Android launcher icons differ from the 3.0.5 output by at most 3 of 255 per channel (resampling in the newer `sharp`). Neither version reproduces the committed Android images. |
| `@types/node`                             | `22.20.7`        | `24.19.4`        | Root and functions (which were on 25), matching the pinned Node 24.                                                                                                                                                                                                              |
| `leaflet.markercluster`                   | `1.5.3`          | `2.0.0`          | See below.                                                                                                                                                                                                                                                                       |

- **`leaflet.markercluster` 2** is an ES module that exports `MarkerClusterGroup` instead of adding `L.markerClusterGroup`, and it drops `MarkerCluster.css` (its animations no longer use CSS), so the four apps import only `MarkerCluster.Default.css`. Its own types are written for Leaflet 2; for Leaflet 1.9 its README keeps `@types/leaflet.markercluster`, so the map library builds the group in `createMarkerClusterGroup()` and types it from there. A page bundled with esbuild from the same Leaflet 1.9 and that function clustered 40 markers into one "40" bubble and split them again on zoom, and the zero-radius group kept its markers apart.
- **`ink` removed instead of upgraded.** It has been a root dev dependency since the Stylelint setup of November 2023 and nothing imports it; Loki brings its own `ink` 3. `ink` 8 would need React 19.3.
- **`graphql` stays on 16.** It is only an optional peer of `firebase-functions` (for Data Connect, which the functions do not use), and `firebase-functions` 7.4 declares `^16.12.0`.
- **Audit.** The root workspace goes from 72 findings to 69, with no critical finding and `tar` as the only high one (see issue [#2439]); the functions project keeps its 2 moderate findings.
- **Loki:** the full suite passed against the existing references; no reference changed. The map stories stay skipped (their markers never paint in the Loki container).

### iOS from CocoaPods to Swift Package Manager (issue [#2445])

CocoaPods trunk went read-only on 2 December 2026, so on 8 December 2026 the iOS wrapper moved to Swift Package Manager with `cap spm-migration-assistant` (Capacitor CLI 8.6.3) and the manual steps after it. Every plugin in use ships a `Package.swift` at its current version. The setup is described in [Architecture - Capacitor](../architecture/capacitor.md).

- **Removed:** `Podfile`, `Podfile.lock`, `App.xcworkspace` and the CocoaPods build phases and xcconfigs. The release workflow, `tools/run-ios-simulator.mjs` and the documented commands build `App.xcodeproj`.
- **Added:** `CapApp-SPM` (generated by every sync and linked to the app target), `debug.xcconfig` with `CAPACITOR_DEBUG`, and `Package.resolved`, the lockfile Xcode resolves against.
- **Kept:** bundle identifier, signing, entitlements, `PrivacyInfo.xcprivacy`, the build settings, and the Firebase backend selection phase. The Crashlytics dSYM phase runs `run` from the Firebase SDK checkout. The project-level deployment target moved from 14.0 to the app target's 15.6, because the sync takes the package's platform from it.
- **Resolved versions.** SwiftPM resolves the newest release each plugin allows, so the Firebase Apple SDK moved from 12.7.0 (the last CocoaPods resolution) to 12.19.3, GoogleSignIn from 9.0.0 to 9.2.0 and AppCheckCore from 11.2.0 to 11.3.2, all within their majors. The Analytics product with IDFA support also links `GoogleAdsOnDeviceConversion` 3.7.0, which the CocoaPods build did not; its effect on the App Store privacy report is part of the TestFlight check.
- **Validation:** a simulator build that launches to the sign-in screen, and a signed Release archive and App Store export with the push, Sign in with Apple, associated-domains and App Attest entitlements unchanged. The SDKs' privacy manifests are in the bundle and scanned into the privacy report. The TestFlight checks (sign-in, a Bite with a photo, a push notification, a Crashlytics report, App Check) run with the device checks at the end of epic [#2437].

### Angular template checks (issue [#2449])

Angular 22.2 and 22.3 added two opt-in template checks. On 8 December 2026 one of them was turned on.

- **`strictUnknownElements: true`** sits next to `strictTemplates: true` in every `angularCompilerOptions` block (127 tsconfigs). Before, an unknown tag that carried an attribute directive, such as `<bt-misspelled-tag routerLink="/">`, built without a word, because the directive matched it. Now it fails the build with NG8001. Turning it on reported nothing in the four apps.
- **`strictUnclaimedEventNames` stays off.** It fails a build on a camelCase event binding that no directive on the element declares as an output. Ionic's standalone components (9.0.15, and the 9.0.16 nightly of the same day) declare no Angular outputs. They re-emit `ionInput`, `ionChange`, `didDismiss` and the rest as DOM events at runtime. Turning the check on gave 132 NG8030 errors across the four apps, every one an Ionic event, and Angular's documentation advises against the option in this case. As a result, a misspelled output on one of our own components still builds, because the compiler treats it as a DOM event listener. Revisit when `@ionic/angular` declares its events as outputs: count the NG8030 errors with the option on, and turn it on if none are left.
- **Validation:** the four production builds and Storybook build clean, and lint and tests pass for every project. A deliberate unknown tag with `routerLink` fails `nx run bite-tribe:build:production` with the option on and builds with it off.

### Ionic 9 components (issue [#2450])

On 8 December 2026 the app was checked against three Ionic 9 changes. One was adopted.

- **`ion-img` is gone.** Ionic 9 deprecates it. The restaurant photo and the menu header photo now use a plain `<img loading="lazy" decoding="async">` with an empty `alt`, as `ion-img` rendered it. The browser defers loading, as `ion-img`'s IntersectionObserver did. The issue named two more templates in the business app, but they did not exist. The Loki settle step now waits only on plain `<img>` elements.
- **Flags stay `flag-icons` spans.** Ionic 9's `ion-icon` can wrap content in its default slot, but its host is a 1em square and the flags are 4:3. Every flag would have needed its width overridden to look the same as before. Its RTL handling mirrors directional icons, and a flag must never be mirrored, so wrapping gives the flags nothing.
- **The `ion-select` options stay plain text.** An image in an option's `start` slot renders only with the global `innerHTMLTemplatesEnabled: true`. That switch would also render every alert, toast and loading message as sanitised HTML. A flag also fits a language poorly: `en`, `ar`, `es`, `pt` and `zh` have no single country. A `description` adds nothing to the language selects, because each option already shows the language's own name in every locale. The other selects (theme, country, currency, table and dish choices) have nothing an image or description would add.

### Storybook on the Vite builder (issue [#2451])

On 9 December 2026 the Storybook host moved from the webpack-based `@storybook/angular` to `@storybook/angular-vite` 11.0.3, with its peer `@analogjs/vite-plugin-angular` 3.0.1. The 99 story files import from `@storybook/angular-vite`, the `storybook` and `build-storybook` targets run its builders, and `@storybook/angular` is uninstalled. The switch was taken without waiting for Loki to prove as stable as before, because Loki is to be replaced by Vitest Browser Mode.

- **Inline styles are SCSS.** `inlineStylesExtension: 'scss'` matches the `inlineStyleLanguage` every app sets. Read as plain CSS, nested rules such as the Dietary Dispute Sheet's counts lost their colour.
- **JIT stays on.** Story templates are compiled at runtime, so `jit: false` stops every story with "JIT compiler unavailable". The JIT inline-style module fails to parse an escaped backtick in an inline `styles` string, so the comments in the App Check and auth storage gates quote with `'` instead.
- **`process.env` is defined as `{}`** in `viteFinal`. The production build leaves no `process` reference, but the dev server did, and every story importing `app-release.ts` threw `process is not defined` under `nx storybook`.
- **Flags are served at `/flags/`.** `flag-icons` builds its `url()`s from a Sass variable, which the Vite build neither rewrites nor copies.
- **A dead declaration went.** `likes.component.scss` set `background-color: var(#2d333c)`, which browsers drop. The Vite minifier rejects it, so the line was removed; nothing renders differently.
- **The Loki shim** treats Storybook 11's story-store proxy, which throws on every read until the index is ready, as not ready yet. Before, the dev server logged an uncaught error from the shim.
- **Validation:** On the same commit, two uncached builds took 19 s and 16 s on webpack and 18 s and 17 s on Vite, so build time is unchanged; the output went from 133 MB to 109 MB. All 745 stories are in the index, as before. Loki matches all 1252 references with no story skipped. `Pages/Profile/Bite Search Without Matches` (laptop) differed once by an invisible 595 pixels and passed on re-run, as it has flaked since Ionic 9 on the webpack build too. The dev server starts, and stories with flags and app-release values render without console errors.

### Large screens (issue [#2452])

Capacitor 9's large-screen support waits on the Capacitor 9 upgrade (issue [#2446]). On 9 December 2026 there was still no 9.x of `@capacitor-firebase` (8.7.0) or of `@capawesome/capacitor-file-picker` (8.1.1). Their npm peer range reads `>=8.0.0`, but their native code is built against Capacitor 8. This part only pins a setting and records the Capacitor 8 baseline.

- **The Android splash fade is set explicitly.** `launchFadeOutDuration: 200` in `apps/bite-tribe-android/capacitor.config.ts` is the fade the Android 12 splash screen API plays today, Capacitor 8's default. Capacitor 9 changes the default to 0, so the app keeps its fade across the upgrade, and nothing changes now.
- **Native fill on Capacitor 8.** The iOS app is universal (`TARGETED_DEVICE_FAMILY = "1,2"`) and allows all four iPad orientations, and the Android activity locks no orientation. The QA builds filled the iPad Pro 11-inch (M5) simulator and a 2560 × 1600 Android tablet emulator in portrait and landscape, and Android reported no letterboxing. Both builds stopped at the App Check gate, which a simulator passes only with a registered debug token, so no screen past it was seen natively.
- **Content at tablet size.** One story per page, 36 in all, rendered at 1194 × 834 and 834 × 1194: nothing is cut off and nothing scrolls sideways. In landscape most pages keep the phone-width centre column with wide margins. The layout question is issue [#2474], kept out of this upgrade.
- **Still open:** checking the signed-in screens natively on both tablets, after the Capacitor 9 upgrade and with the device checks at the end of epic [#2437], and the 9.1 foldable API if it has shipped by then.

### Store reads through selectSignal (issue [#2454])

NgRx has offered `store.selectSignal()` since version 16. Until 13 December 2026 nothing used it: the facade exposed 61 `x$` streams, and components and services turned them into signals themselves with 137 `toSignal` calls.

- The facade now has a signal for every selector. `loginFailed` and `loginPending` also use `selectSignal`.
- 126 `toSignal` calls in 35 files became plain reads of the facade signals, with their 75 `initialValue`s and 3 `requireSync`s. The other 11 stay, because each feeds an RxJS pipeline: the seven `switchMap`s from `restaurantIdFromUrl$` in the table services and the four `toObservable(tripId)` pipelines of the trip-detail services.
- 58 of the 61 streams lost their last consumer and were removed. `bite$`, `publicUser$` and `restaurantIdFromUrl$` stay. The facade's duplicate signals `bucketlist` and `followType` went too; the one reader of `bucketlist`, a Bite effect, now reads `selectedBucketlist`.
- No `?.` or `??` guard was removed. A type-aware lint found a few that the new types make unnecessary, on `settings`, the nearby-restaurant list and resource values, and the specs cover the not-loaded-yet state those guards handle.
- 36 specs now mock the facade with signals. A mock that returned `of()` had fallen back to the component's `initialValue`; one test, which expected an empty user id, now sets `signal('')` itself.

## Completion Criteria

The roadmap is complete when:

- Nx 23 and every official `@nx/*` package are aligned.
- `@nxext/capacitor` is aligned with Nx 23. Superseded: it was removed in issue [#2443].
- Cypress and the legacy Cypress project are gone.
- Playwright owns all E2E coverage.
- `nx-loki` is gone and direct `oblador/loki` commands own visual regression.
- Local and CI Node.js versions are explicitly aligned.
- Angular 22 and TypeScript 6 have landed only after their dependency prerequisites are satisfied. Done in issue [#1037]; every prerequisite was met on a published version range without a peer override.
- The deprecated `@nx/jest:jest` and `@nx/eslint:lint` executors are gone and both Jest and ESLint run through inferred targets. Done in issue [#1379], ahead of the Nx 24 removal.
- The full validation gate is green and remaining exceptions are recorded in [Current State - Known Issues](known-issues.md).

## Related Pages

- [Current State - Roadmap](roadmap.md)
- [Current State - Known Issues](known-issues.md)
- [Current State - Release State](release-state.md)
- [Architecture - Nx Workspace](../architecture/nx-workspace.md)
- [Architecture - Testing](../architecture/testing.md)
- [Implementation - Testing](../implementation/testing.md)
- [Implementation - Release And Build Workflow](../implementation/release-and-build-workflow.md)

[#933]: https://github.com/muhammedgaygisiz/travellers-apps/issues/933
[#1030]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1030
[#1031]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1031
[#1032]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1032
[#1033]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1033
[#1034]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1034
[#1035]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1035
[#1036]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1036
[#1037]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1037
[#1038]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1038
[#1039]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1039
[#1040]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1040
[#1219]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1219
[#1374]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1374
[#1375]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1375
[#1378]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1378
[#1379]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1379
[#1380]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1380
[#1381]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1381
[#1382]: https://github.com/muhammedgaygisiz/travellers-apps/issues/1382
[#2437]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2437
[#2438]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2438
[#2439]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2439
[#2440]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2440
[#2441]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2441
[#2442]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2442
[#2443]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2443
[#2444]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2444
[#2450]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2450
[#2451]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2451
[#2453]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2453
[#2454]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2454
[#2474]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2474
[#2452]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2452
[#2446]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2446
[#2451]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2451
[#2445]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2445
[#2449]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2449
[#2450]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2450
[#2507]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2507
