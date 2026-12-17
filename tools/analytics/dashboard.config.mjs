/**
 * Dashboard-as-code: the launch monitoring tiles, defined once so the metrics
 * CLI (`report.mjs`) and the docs share a single source of truth.
 *
 * These tiles mirror the "Launch Dashboard Spec" table in
 * `ssot/implementation/analytics-events.md`, which is derived from the
 * product event taxonomy in
 * `libs/common/ta-firestore/src/lib/analytics/analytics-events.ts`.
 *
 * Every tile is a total for the window it is queried over, never a per-day
 * rate. `eventCount` sums the window, and GA4's `activeUsers` counts distinct
 * users within it - 15 for one day against 40 for seven on the same property -
 * so a title promising a daily figure would misreport by roughly the window
 * length. The window is stated in the digest header instead.
 *
 * Tile `type`:
 * - `eventCount`      GA4 Data API runReport, metric `eventCount`, filtered to
 *                     `events` via the `eventName` dimension.
 * - `activeUsers`     GA4 Data API runReport, metric `activeUsers`. With
 *                     `events`, only the people who sent one of them.
 * - `crashFreeUsers`  Two `activeUsers` calls - all users, and users who
 *                     triggered `events` - expressed as a percentage. This is
 *                     the GA4-derived stand-in for the Crashlytics tile; see
 *                     the note on the `crash-free-users` tile below.
 * - `breakdown`       Top `limit` values of `dimension` for `events`, by event
 *                     count. Rendered as a list rather than a single number.
 * - `console`         Cannot be expressed through the Data API *or* the
 *                     BigQuery export - Crashlytics stack traces, which have
 *                     no read API at all; surfaced as a manual pointer.
 *                     Cohort retention was one of these until issue #987 gave
 *                     it a query.
 */

/**
 * @typedef {'eventCount' | 'activeUsers' | 'crashFreeUsers' | 'breakdown' | 'console'} TileType
 */

/**
 * @typedef {Object} DashboardTile
 * @property {string} id
 * @property {string} title
 * @property {'Activation'|'Creation'|'Discovery'|'Retention'|'Launch monitoring'} category
 * @property {TileType} type
 * @property {string[]} [events]  event names to count (for `eventCount`,
 *                                `crashFreeUsers` and `breakdown`), or to
 *                                count the people of (for `activeUsers`)
 * @property {string} [metric]    GA4 metric (for `activeUsers`)
 * @property {string} [dimension] GA4 dimension to group by (for `breakdown`)
 * @property {number} [limit]     rows to keep (for `breakdown`, default 5)
 * @property {'consumer'|'business'|'creator'} [surface]
 *           Restrict the tile to sessions from one app, through the user-scoped
 *           `app_surface` dimension. Only needed where a tile counts *users*:
 *           every event-name tile already names one app's events. Absent means
 *           the whole property, which is what every tile meant before the
 *           business app started reporting to it.
 * @property {'exclude'|'only'} [crawlers]
 *           Leave out, or keep only, link-preview crawler traffic: the web
 *           platform from a data-centre town listed in `crawlers.config.mjs`
 *           (issue #1709). Only `eventCount` tiles take it. Absent means both.
 * @property {Record<string, string>} [eventParams]
 *           Keep only events whose registered parameters have these values,
 *           e.g. `{ moment: 'posting-streak' }`. Only `eventCount` tiles take
 *           it, and each parameter must be a custom dimension in
 *           `provision-ga4.mjs`.
 * @property {'yesterday'} [window]
 *           Count yesterday alone, against the day before, whatever `--days`
 *           says. Absent means the `--days` window.
 * @property {'%'} [unit]         display unit; percentages format and compare
 *                                in percentage points
 * @property {string} [source]    human description for `console` tiles
 * @property {{ min?: number, maxDropPct?: number, maxRisePct?: number }} [expect]
 *           Alert thresholds used by `digest.mjs`:
 *           - `min`         alert if the current-window value is below this.
 *           - `maxDropPct`  alert if the value dropped more than this percent
 *                           versus the previous window.
 *           - `maxRisePct`  alert if the value rose more than this percent
 *                           versus the previous window. For tiles where up is
 *                           the bad direction, such as error counts.
 */

/** @type {DashboardTile[]} */
export const DASHBOARD_TILES = [
  {
    id: 'activated-users',
    title: 'New activated users',
    category: 'Activation',
    type: 'eventCount',
    events: ['sign_up'],
    expect: { min: 1, maxDropPct: 60 },
  },
  {
    id: 'bites-created',
    title: 'Bites created',
    category: 'Creation',
    type: 'eventCount',
    events: ['bite_created'],
    expect: { min: 1, maxDropPct: 60 },
  },
  {
    id: 'bucketlists-created',
    title: 'Bucket lists created',
    category: 'Creation',
    type: 'eventCount',
    events: ['bucketlist_created'],
  },
  {
    id: 'ratings-submitted',
    title: 'Ratings submitted',
    category: 'Creation',
    type: 'eventCount',
    events: ['bucketlist_rated'],
  },
  {
    id: 'searches',
    title: 'Searches',
    category: 'Discovery',
    type: 'eventCount',
    events: ['search_performed'],
    expect: { maxDropPct: 60 },
  },
  {
    id: 'content-views',
    title: 'Restaurant + Bite views',
    category: 'Discovery',
    type: 'eventCount',
    events: ['restaurant_viewed', 'bite_viewed'],
  },
  // The two tiles that count people rather than events, and therefore the two
  // that have to say which app's people (issue #1584). Every other tile filters
  // by event name, and every one of those names consumer events.
  {
    id: 'active-users',
    title: 'Active users',
    category: 'Retention',
    type: 'activeUsers',
    metric: 'activeUsers',
    surface: 'consumer',
  },
  // The posting-streak milestones of epic #2034 (issue #2150): the 4, 12, 26
  // and 52 weeks in a row that issue #2149 celebrates. A day rather than the
  // window, because the epic is read against the day's figure; the other two
  // streak numbers are weekly and come from Firestore, in their own section.
  {
    id: 'posting-streak-milestones',
    title: 'Posting-streak milestones (yesterday)',
    category: 'Retention',
    type: 'eventCount',
    events: ['celebration_shown'],
    eventParams: { moment: 'posting-streak' },
    window: 'yesterday',
  },
  // The year-end recap of epic #2536 (issue #2539): how many members opened it,
  // and how many of them shared a slide. Zero for most of the year, so neither
  // has a threshold. No surface: only the consumer app sends these events.
  {
    id: 'year-recap-opened',
    title: 'Members who opened the year recap',
    category: 'Retention',
    type: 'activeUsers',
    events: ['year_recap_opened'],
  },
  {
    id: 'year-recap-shared',
    title: 'Members who shared a recap slide',
    category: 'Retention',
    type: 'activeUsers',
    events: ['year_recap_shared'],
  },
  // D1/D7 retention was a `console` tile here until issue #987. It is now
  // computed from the BigQuery export by `queries/retention-cohorts.sql` and
  // printed by the digest's own Retention section, so leaving the pointer
  // would tell a reader to go and look up a number the same artifact already
  // shows them. What stays console-only is what the export cannot answer:
  // behavioural cohorts and segment overlap in GA4's exploration builder,
  // which are an analyst's tool rather than a daily tile.
  // Stability. Two distinct signals, deliberately not merged into one number:
  //
  // - `app_exception` is logged by Crashlytics itself when a native process
  //   crashes, so a user counted here experienced the same event Crashlytics
  //   would report. That makes it the honest basis for a crash-free rate.
  // - `exception` is logged by `FirebaseErrorHandlerService` for every
  //   unhandled Angular error, on all three platforms. Those are usually
  //   survivable, so folding them into the crash-free rate would understate it
  //   against the Crashlytics console. They get their own count instead.
  //
  // The crash-free rate is scoped to the consumer app on *both* halves. A
  // native crash cannot happen in the web-only business app, so leaving staff
  // sessions in the denominator alone would inflate the rate by however many
  // of them there were.
  {
    id: 'crash-free-users',
    title: 'Crash-free users',
    category: 'Launch monitoring',
    type: 'crashFreeUsers',
    events: ['app_exception'],
    surface: 'consumer',
    unit: '%',
    expect: { min: 99 },
  },
  {
    id: 'unhandled-errors',
    title: 'Unhandled errors',
    category: 'Launch monitoring',
    type: 'eventCount',
    events: ['exception'],
    expect: { maxRisePct: 100 },
  },
  {
    id: 'top-errors',
    title: 'Top unhandled errors',
    category: 'Launch monitoring',
    type: 'breakdown',
    events: ['exception'],
    // Needs the `description` event parameter registered as a custom dimension
    // (`npm run analytics:provision -- --apply`). GA4 does not backfill a
    // dimension, so this stays empty for traffic collected before it existed.
    dimension: 'customEvent:description',
    limit: 5,
  },
  // A client that entered the App Check SDK's one-day throttle can reach
  // nothing App Check protects for the life of that page instance, and before
  // issue #1621 the only trace of it was a line in a browser console on a page
  // nobody was watching. Any count here is worth looking at: the state is meant
  // to be rare, and the tile exists to say how rare rather than to let it be
  // inferred.
  //
  // Split in two by issue #1709. Link-preview crawlers fail reCAPTCHA, so every
  // Instagram post put a handful of them in the throttle, and one count made
  // App Check look like it was locking people out. People carry the alert;
  // the crawler count is there so the split can be checked, and alerts on
  // nothing.
  {
    id: 'app-check-throttled',
    title: 'Clients in the App Check throttle',
    category: 'Launch monitoring',
    type: 'eventCount',
    events: ['app_check_throttled'],
    crawlers: 'exclude',
    expect: { maxRisePct: 0 },
  },
  {
    id: 'app-check-throttled-crawlers',
    title: 'Crawlers in the App Check throttle',
    category: 'Launch monitoring',
    type: 'eventCount',
    events: ['app_check_throttled'],
    crawlers: 'only',
  },
  {
    id: 'crash-detail',
    title: 'Crash stack traces and non-fatals',
    category: 'Launch monitoring',
    type: 'console',
    source: 'Firebase Crashlytics → Issues',
  },
];
