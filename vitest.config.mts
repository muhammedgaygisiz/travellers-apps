import { defineConfig } from 'vitest/config';

/**
 * Every Angular project's Vitest config, so `npx vitest` at the root, and an
 * editor's test explorer, run the whole workspace at once (issue #2507). Nx
 * runs each project on its own through the `test` target. storybook-host stays
 * out, as it always was from the test run.
 */
export default defineConfig({
  test: {
    projects: [
      'apps/*/vite.config.mts',
      'libs/**/vite.config.mts',
      '!apps/storybook-host/vite.config.mts',
    ],
  },
});
