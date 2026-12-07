/**
 * The emulator suite.
 *
 * `transformIgnorePatterns` carries the non-obvious line: it lets the transform
 * below reach into `node_modules` for the packages Jest cannot load as they
 * ship.
 *
 * - `jose`: `firebase-admin` reaches `jwks-rsa`, which imports `jose`, and
 *   jose 6 ships as ESM only - so every spec that loads a module importing
 *   `firebase-functions/https` failed to parse. Nothing here verifies an ID
 *   token; the specs hand a handler its decoded `request.auth` directly. The
 *   dependency is on the path regardless, and it has to be loadable.
 * - `teeny-request`, `gaxios`, and `node-fetch` with its ESM-only
 *   dependencies: `@google-cloud/storage` 8 (from `firebase-admin` 14.5) sends
 *   Storage requests through teeny-request 11 and gaxios 7/8, which load
 *   node-fetch 3 with a dynamic `import()`. Jest refuses that without
 *   `--experimental-vm-modules`, so every spec touching Storage failed;
 *   compiled to CommonJS it becomes a `require`. gaxios is also nested under
 *   other packages, so the pattern tests the innermost `node_modules` segment.
 *   Production runs plain Node, where the import works as shipped.
 */
module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/src/**/*.emulator-spec.ts'],
  transform: {
    '^.+\\.ts$': [
      'ts-jest',
      {
        tsconfig: '<rootDir>/tsconfig.dev.json',
      },
    ],
    '^.+\\.js$': [
      'ts-jest',
      {
        isolatedModules: true,
        tsconfig: {
          allowJs: true,
          module: 'commonjs',
          target: 'es2022',
        },
      },
    ],
  },
  transformIgnorePatterns: [
    '/node_modules/(?!(jose|teeny-request|gaxios|node-fetch|data-uri-to-buffer|fetch-blob|formdata-polyfill)/)(?!.*/node_modules/)',
  ],
  moduleFileExtensions: ['ts', 'js', 'json'],
  // Many specs race two Firestore transactions on one document. The loser is
  // retried with the Admin SDK's backoff, which starts at about a second and
  // grows, so on a slow CI runner a test can pass 5 s without a wrong result.
  // These specs assert results, not speed. See GitHub issue #1946.
  testTimeout: 30_000,
};
