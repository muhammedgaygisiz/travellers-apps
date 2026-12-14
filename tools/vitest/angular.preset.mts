import angular from '@analogjs/vite-plugin-angular';
import { existsSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { defineConfig, type ViteUserConfig } from 'vitest/config';

/**
 * The shared Vitest setup for every Angular project (issue #2507). Each
 * project's `vite.config.mts` only calls this with its own folder, the way each
 * `jest.config.ts` used to extend `jest.preset.js`.
 */
const workspaceRoot = resolve(import.meta.dirname, '../..');

/**
 * Packages that ship ES modules Node cannot load straight from node_modules, so
 * Vite transforms them like source. The same list the Jest configs kept as
 * NODE_MODULES_TO_IGNORE.
 */
const INLINE_DEPENDENCIES = [
  // Firebase stays external: inlined, Vite resolves its Node build against
  // the `util` polyfill, which has no TextEncoder.
  /^(?!.*[/]@?firebase[/]).*\.mjs$/,
  /ionicons/,
  /@ionic\//,
  /@stencil\//,
  /@capacitor\//,
  /@capacitor-firebase\//,
  /@jsverse\//,
  /leaflet\.markercluster/,
];

export interface AngularVitestOptions {
  /**
   * Type-check the specs with `tsc` before they run; see typecheck.ts. Only
   * for projects whose specs Jest type-checked through plain `ts-jest`.
   */
  typecheck?: boolean;
}

export const angularVitestConfig = (
  projectRoot: string,
  { typecheck = false }: AngularVitestOptions = {},
): ViteUserConfig => {
  const { name } = JSON.parse(
    readFileSync(join(projectRoot, 'project.json'), 'utf8'),
  ) as { name: string };
  const fromRoot = relative(workspaceRoot, projectRoot);
  const projectSetup = join(projectRoot, 'src/test-setup.ts');

  return defineConfig({
    root: projectRoot,
    cacheDir: join(workspaceRoot, 'node_modules/.vite', fromRoot),
    resolve: { tsconfigPaths: true },
    // Vite only serves files below the nearest package.json, and the
    // publishable libraries carry their own, so started from their folder
    // (as Nx does) they could not load tools/vitest or __mocks__.
    server: { fs: { allow: [workspaceRoot] } },
    plugins: [angular({ tsconfig: join(projectRoot, 'tsconfig.spec.json') })],
    test: {
      name,
      watch: false,
      passWithNoTests: true,
      globals: true,
      environment: 'jsdom',
      include: ['src/**/*.spec.{ts,js}'],
      setupFiles: [
        join(workspaceRoot, 'tools/vitest/setup-workspace.ts'),
        ...(existsSync(projectSetup) ? [projectSetup] : []),
      ],
      globalSetup: typecheck
        ? [join(workspaceRoot, 'tools/vitest/typecheck.ts')]
        : [],
      server: { deps: { inline: INLINE_DEPENDENCIES } },
      // The format the Jest snapshots were written in, kept so that no
      // snapshot changes with the runner.
      snapshotFormat: { escapeString: true, printBasicPrototype: true },
      reporters: ['default'],
      coverage: {
        // Istanbul counts branches the way Jest did, so the 80 % gate keeps its
        // meaning.
        provider: 'istanbul',
        reportsDirectory: join(workspaceRoot, 'coverage', fromRoot),
        reporter: ['html'],
        exclude: ['**/*.spec.ts', '**/*.stories.ts', 'src/test-setup.ts'],
        thresholds: {
          branches: 80,
          functions: 80,
          lines: 80,
          statements: 80,
        },
      },
    },
  });
};
