import nx from '@nx/eslint-plugin';
import storybook from 'eslint-plugin-storybook';

export default [
  ...nx.configs['flat/base'],
  ...nx.configs['flat/typescript'],
  ...nx.configs['flat/javascript'],
  {
    // Generated output that is gitignored and therefore absent on a fresh CI
    // checkout, but present for anyone who has run a build or a Capacitor
    // sync. Without these ignores the very same lint command is green in CI
    // and reports tens of thousands of errors in compiled bundles locally,
    // which makes `nx affected -t lint` useless as a pre-push check.
    //
    // `functions/lib` is `tsc` output; the Firebase-CLI `.eslintrc.js` used to
    // carry it as `ignorePatterns` but that file was never actually applied.
    // The iOS and Android entries are the copied web bundle that
    // `capacitor sync` writes into the native wrappers.
    ignores: [
      '**/dist',
      'apps/bite-tribe-firebase/functions/lib',
      'apps/bite-tribe-ios/ios/App/App/public',
      'apps/bite-tribe-android/android/app/build',
      'apps/bite-tribe-android/android/app/src/main/assets/public',
    ],
  },
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          enforceBuildableLibDependency: true,
          allow: [
            '^.*/eslint(\\.base)?\\.config\\.[cm]?[jt]s$',
            // Build-time esbuild plugin shared by both app builds. It runs in
            // Node before bundling and never ends up in an app bundle.
            '^.*/tools/env-var-plugin$',
            // Release tooling for the marketing version. Like the plugin above
            // it runs in Node, and is only reached from a spec that covers it.
            '^.*/tools/native-version\\.mjs$',
            // The Vitest test environment every project's `src/test-setup.ts`
            // starts, and the workspace mock two specs extend (issue #2507).
            // Both run only under Vitest.
            '^.*/tools/vitest/setup-env/zone(less)?$',
            '^.*/__mocks__/@capacitor-firebase/firestore/index$',
            // The one remaining cross-app data-access dependency, listed so it
            // is visible rather than silently permitted. `bite-tribe-business`
            // edit-menu reads `restaurant` and `menu` and calls `saveMenu`
            // through the consumer's library.
            //
            // Unlike the restaurant case this is not a write surface only one
            // app uses: both menu pages use the same three members, so whether
            // it should be split per app or promoted to a shared scope is a
            // real decision rather than a move. See GitHub issue #1318; issue
            // #1317 added the constraint this entry excuses.
            '^bite-tribe/menu-data-access$',
          ],
          depConstraints: [
            {
              sourceTag: 'type:app',
              onlyDependOnLibsWithTags: ['type:shell', 'scope:common'],
            },
            {
              sourceTag: 'type:shell',
              onlyDependOnLibsWithTags: [
                'type:feature',
                'type:store',
                'scope:common',
                'type:model',
              ],
            },
            {
              sourceTag: 'type:feature',
              onlyDependOnLibsWithTags: [
                'type:ui',
                'type:data-access',
                'type:model',
                'type:store',
                'scope:common',
              ],
            },
            {
              sourceTag: 'type:data-access',
              onlyDependOnLibsWithTags: [
                'type:store',
                'scope:common',
                'type:api',
                'type:model',
              ],
            },
            {
              // A store may build on another store: the consumer app's
              // effects (bite-tribe/consumer-store) on the shared one
              // (GitHub issue #2427).
              sourceTag: 'type:store',
              onlyDependOnLibsWithTags: [
                'scope:common',
                'type:api',
                'type:model',
                'type:store',
              ],
            },
            {
              sourceTag: 'scope:common',
              onlyDependOnLibsWithTags: ['scope:common'],
            },
            {
              sourceTag: 'type:ui',
              onlyDependOnLibsWithTags: [
                'type:ui',
                'scope:common',
                'type:model',
              ],
            },
            {
              sourceTag: 'scope:bite-tribe',
              onlyDependOnLibsWithTags: [
                'scope:bite-tribe',
                'scope:common',
                'type:ui',
              ],
            },
            // The business app shares the platform layers with the consumer app
            // - one Firebase client (`type:api`), one NgRx store (`type:store`),
            // one domain model - but not its features or its feature-local
            // data-access. Without this entry `scope:bite-tribe-business` had no
            // constraint at all, which is how the business edit-restaurant page
            // came to read and write through the consumer's own
            // `bite-tribe/restaurant-data-access` while its sibling
            // new-restaurant page used the business one. Two services in one
            // library, two data-access libraries, same entity (issue #1317).
            {
              sourceTag: 'scope:bite-tribe-business',
              onlyDependOnLibsWithTags: [
                'scope:bite-tribe-business',
                'scope:common',
                'type:api',
                'type:store',
                'type:model',
                'type:ui',
              ],
            },
            // The admin app is a third scope on the same terms as the
            // business one: it shares the platform layers - one Firebase
            // client, one NgRx store, one domain model - and nothing else.
            // Written when the scope was created rather than afterwards,
            // because a scope with no entry here is unconstrained rather than
            // restricted, which is exactly how the business libraries came to
            // import the consumer app's feature-local data-access (issue
            // #1317). An operator surface that could reach into either app's
            // features would make the split this scope exists for cosmetic.
            {
              sourceTag: 'scope:bite-tribe-admin',
              onlyDependOnLibsWithTags: [
                'scope:bite-tribe-admin',
                'scope:common',
                'type:api',
                'type:store',
                'type:model',
                'type:ui',
              ],
            },
            // The Bite Creator app (issue #2130) is a fourth scope on the same
            // terms: the shared platform layers and nothing else. BiteTrail
            // creation moved here out of the business scope, so neither app
            // may reach into the other's features.
            {
              sourceTag: 'scope:bite-tribe-creator',
              onlyDependOnLibsWithTags: [
                'scope:bite-tribe-creator',
                'scope:common',
                'type:api',
                'type:store',
                'type:model',
                'type:ui',
              ],
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/explicit-function-return-type': 'error',
      // The apps bootstrap through `provideIonicAngular` from `@ionic/angular`,
      // which since Ionic 9 is the standalone build (issue #2441; before that
      // it was `@ionic/angular/standalone`). In that build a custom element
      // only exists once something calls its `defineCustomElement`, which the
      // standalone controllers do in their constructor and the identically
      // named exports of `@ionic/angular/lazy` do not. `createOverlay` then
      // awaits `customElements.whenDefined(tag)` forever, so `await create()`
      // hangs with no error and no rejection - this silently blocked
      // registration for a whole release (issue #1219). `MenuController` was
      // affected too, because the two entry points wrap different
      // `menuController` singletons. Nothing in the workspace needs the lazy
      // build, so the whole entry point is banned rather than a list of names;
      // the one shared service the standalone entry does not re-export,
      // `AngularDelegate`, comes from `@ionic/angular/common`. Specs are
      // deliberately not exempt: a mock provided against the lazy token is
      // never injected into code that resolves the standalone one. See
      // [[Current State - Known Issues]].
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@ionic/angular/lazy',
              message:
                "Import from '@ionic/angular' (the standalone build). The lazy build's controllers never define their custom element, so create() never resolves and the caller hangs forever (issue #1219).",
              allowTypeImports: true,
            },
            // Toasts go through `ToastService` in `libs/common/toast`, which
            // owns position, colour, duration and the translation lookup.
            // Fourteen call sites used to build their own `create()` options
            // and disagreed on all four; the only two that passed a colour were
            // the Bite paths, so a failed registration, settings save or
            // bucket-list write rendered in the same grey as a success and had
            // to be read to be understood. Requiring the service is what keeps
            // a new call site from re-introducing an uncoloured toast at
            // whichever position its library happens to pick (issue #1305).
            //
            // `toast.service.ts` is the one file that has to reach the
            // controller and disables this rule inline. Specs are deliberately
            // not exempt: a spec that provides a `ToastController` mock is
            // asserting options no call site builds any more.
            {
              name: '@ionic/angular',
              importNames: ['ToastController'],
              message:
                "Raise toasts through `ToastService` from 'toast'. It owns position, colour, duration and the translation lookup, so every toast encodes its outcome visually (issue #1305).",
              allowTypeImports: false,
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      '**/*.ts',
      '**/*.tsx',
      '**/*.cts',
      '**/*.mts',
      '**/*.js',
      '**/*.jsx',
      '**/*.cjs',
      '**/*.mjs',
    ],
    rules: {},
  },
  // Storybook's own rules. `eslint-plugin-storybook` has been installed for a
  // long time but never actually applied: the block that used to sit here was
  // eslintrc syntax (`extends: ['plugin:storybook/recommended']`) with
  // `files: ['*.stories.*']`, and an unprefixed glob matches only files
  // directly in the basePath directory, never a story nested under `src`. It
  // was removed with the rest of the eslintrc leftovers in issue #1379 and is
  // reinstated here as flat config, whose own globs are `**/`-prefixed.
  ...storybook.configs['flat/recommended'],
];
