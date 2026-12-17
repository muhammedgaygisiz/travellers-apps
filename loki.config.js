// Loki visual regression configuration.
//
// Invoked directly through the upstream oblador/loki CLI (see the `loki:*`
// scripts in package.json and the tools/loki.mjs wrapper) instead of the
// removed `nx-loki` Nx adapter. The wrapper serves the Storybook static build
// produced by `npm run build:storybook` (dist/storybook/storybook-host) and
// points Loki at it via `host.docker.internal` so the same command works
// locally and in CI.
module.exports = {
  diffingEngine: 'looks-same',
  // Per-pixel colour-distance threshold (CIEDE2000) below which a pixel counts
  // as unchanged. ~2.3 is the "just noticeable difference" for human vision, so
  // 2.5 absorbs sub-pixel anti-aliasing noise - which `looks-same` misses on
  // curved borders such as rounded button corners, causing rare phantom diffs
  // even though the render is otherwise deterministic - while still flagging any
  // visible change. Keep as low as practical; do not raise it to hide real diffs.
  chromeTolerance: 2.5,
  // `looks-same` already skips anti-aliased pixels, but at its strictest
  // setting it misses the edge of a curve that Chrome anti-aliases one of two
  // ways from run to run. Since Ionic 9 that failed about one CI run in three:
  // two pixels of an SVG avatar ring, seven of a dashed rounded border (issue
  // #2525). This loosens only the test that decides whether a pixel is
  // anti-aliasing; any other pixel is still held to `chromeTolerance`, and a
  // one-pixel shift, a one-pixel line or a slight colour change still fail.
  'looks-same': { antialiasingTolerance: 4 },
  chromeRetries: 5,
  // Loki's defaults plus `--disable-partial-raster`. When only part of a page
  // is repainted, Chrome redraws just that area over the old pixels, and a curve
  // that crosses its edge is anti-aliased differently than in a full paint. On a
  // busy runner an image landing after the first paint caused exactly that, and
  // `Components/Dish Card/Open` failed on its dashed border (issue #2547).
  // With the flag every repaint draws the whole tile, as a first paint does.
  chromeFlags:
    '--headless --disable-gpu --hide-scrollbars --disable-partial-raster',
  // Loki fails a story if any request fails to load. Visual references must not
  // depend on live third-party services (OpenStreetMap tiles, web fonts, Google
  // avatars, Firebase Storage photos, ...), which can be blocked or flaky inside
  // the docker Chrome. `fetchFailIgnore` is compiled to a case-insensitive
  // RegExp and tested against each failed URL: this negative lookahead ignores
  // failures from every host except our own served Storybook build
  // (host.docker.internal, see tools/loki.mjs), so a genuinely missing bundled
  // asset still fails the story while external noise does not.
  fetchFailIgnore: '^https?://(?!host\\.docker\\.internal)',
  configurations: {
    'chrome.laptop': {
      target: 'chrome.docker',
      width: 1366,
      height: 768,
      deviceScaleFactor: 1,
      mobile: false,
    },
    'chrome.iphone7': {
      target: 'chrome.docker',
      preset: 'iPhone 7',
      // The admin and business apps are desktop web products: an operator or
      // a restaurant opens them on a laptop, and neither ships as a native
      // build. A phone reference for them asserts a layout nobody uses, so
      // their stories are baselined at `chrome.laptop` only (issue #1547).
      // The Bite Creator app is web-only too, but a creator may well open it
      // on a phone, so its stories are baselined here as well (issue #2330).
      //
      // `skipStories` is matched per configuration against `kind + ' ' + name`
      // (see @loki/runner/src/commands/test/run-tests.js), which is why the
      // apps carry top-level story titles of their own. The story-level
      // `parameters.loki.skip` is the wrong tool here - it would drop the
      // story from every configuration, including this one's laptop sibling.
      skipStories: '^(Admin|Business)/',
    },
  },
};
