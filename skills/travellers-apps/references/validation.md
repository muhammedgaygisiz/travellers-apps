# Validation

## Workflow

1. Confirm the repository root:

```bash
git status --short --branch
```

2. Identify touched projects:

```bash
git diff --name-only
```

Map changed files to the nearest `project.json`. Project names may contain slashes, for example `bite-tribe/profile` and `bite-tribe/api`; do not infer names by replacing slashes with hyphens.

3. For narrow library changes, prefer the direct Vitest command against the project's own `vite.config.mts`. This avoids the recurring Nx daemon/project-graph startup stall while still using the library's real test setup.

4. Try focused Nx tests when the project graph behavior itself needs coverage, when the target has no direct equivalent, or when the user explicitly asks for Nx:

```bash
NX_DAEMON=false npx nx test "<project-name>"
```

Do not pass `--runInBand`: it is a Jest flag, and Vitest refuses it. Run one Nx target at a time. Parallel Nx runs may block each other on project graph construction.

If Nx starts without useful output for roughly 10 seconds, stop it and use the direct command for the touched project. Report that Nx was bypassed because of the recurring silent startup/project-graph stall.

5. If Nx is silent, hangs, or reports project graph trouble, stop early. `project.json` declares no test target — `@nx/vitest` infers `test` from the `vite.config.mts` in the project root (issue #2507). Run that config directly:

```bash
npx vitest run --config libs/bite-tribe/profile/page/vite.config.mts
npx vitest run --config libs/bite-tribe/api/vite.config.mts
```

Use direct Vitest configs as the preferred fallback for small edits. This avoids waiting on Nx daemon/graph startup while running each library's real configuration. The Cloud Functions project is the exception: it still runs Jest, from `apps/bite-tribe-firebase/functions`.

Prefer scaffolding new Angular libraries with the repo's Nx generators so `project.json`, tsconfigs, tags, and path mappings are created consistently. Then replace the generated `vite.config.mts` with the two-line one every sibling library has, which calls `angularVitestConfig` from `tools/vitest/angular.preset.mts`, and copy a sibling's `tsconfig.spec.json` and `src/test-setup.ts`. A standalone Vitest config misses the workspace mocks, the inlined Angular/Ionic packages, and the coverage thresholds the preset carries.

## Linting And Formatting

- Most Angular/Nx libraries use repo-root ESLint through each library's `eslint.config.mjs` or Nx `lint` target. `project.json` declares no `lint` target — `@nx/eslint/plugin` infers it and runs `eslint .` with the cwd set to the project root (issue #1379). When adding a `files` or `ignores` pattern to any ESLint config, write it so it matches from either basePath; see the basePath trap in `ssot/architecture/nx-workspace.md`.
- Prefer targeted ESLint for touched Angular files:

```bash
npx eslint libs/bite-tribe/search/page/src/lib/integration/search.service.ts
```

- Run Prettier only on touched files:

```bash
npx prettier --write path/to/file.ts path/to/file.html path/to/file.scss
```

- Use Stylelint for touched SCSS when relevant:

```bash
npx stylelint path/to/file.scss
```

## Cheap Consistency Checks

Always run:

```bash
git diff --check
```

For JSON locale edits:

```bash
node -e "for (const f of process.argv.slice(1)) JSON.parse(require('fs').readFileSync(f,'utf8'))" apps/bite-tribe/src/assets/i18n/*.json apps/bite-tribe-business/src/assets/i18n/en.json
```

## Firebase Functions

For Firebase functions changes, run from `apps/bite-tribe-firebase/functions`:

```bash
npm run build
npm run lint
```

If only callable filtering/mapping changed, these are often the highest-signal checks unless function specs already exist.

Firebase functions lint uses Google style and single quotes are accepted by the current formatter/lint setup after repo Prettier.

## Known Project Paths

- `libs/bite-tribe/profile/page/project.json`
  - Name: `bite-tribe/profile`
  - Vitest config: `libs/bite-tribe/profile/page/vite.config.mts`
- `libs/bite-tribe/api/project.json`
  - Name: `bite-tribe/api`
  - Vitest config: `libs/bite-tribe/api/vite.config.mts`
- `libs/bite-tribe/search/page/project.json`
  - Name: `bite-tribe/search`
  - Vitest config: `libs/bite-tribe/search/page/vite.config.mts`
- `libs/bite-tribe/search/data-access/project.json`
  - Name: `bite-tribe/search-data-access`
  - Vitest config: `libs/bite-tribe/search/data-access/vite.config.mts`
