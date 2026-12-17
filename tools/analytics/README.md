# Analytics tooling

Agent-operable access to the launch analytics defined in
[`ssot/implementation/analytics-events.md`](../../ssot/implementation/analytics-events.md).

- **`dashboard.config.mjs`** — dashboard-as-code: the launch monitoring tiles
  (one source of truth for the report and the docs).
- **`report.mjs`** — queries the tiles against the GA4 Data API and prints the
  metrics. Run it via `npm run analytics:report`.
- **`provision-bigquery.mjs`** — owns the GA4 → BigQuery export link as
  config-as-code. Run it via `npm run analytics:bigquery`.
- **`funnel.config.mjs`** — the order-to-Bite conversion funnel as data
  (issue #1114). Its own configuration rather than a section of
  `dashboard.config.mjs`, because the launch dashboard is scoped to launch
  signals and whether the table platform feeds the core product is a different
  question. Nothing runs it directly: it is the list a reader reads, and
  `analytics-events.spec.ts` fails if it drifts from the taxonomy or from the
  query below.
- **`share-image-funnel.config.mjs`** — the share-as-image funnel as data
  (issue #1733): menu, entry, composer, layout, hand-off. Its own
  configuration for the same reason, and kept in step with the taxonomy and
  its query by the same spec.
- **`crawlers.config.mjs`** — the data-centre towns whose web traffic is
  link-preview crawlers rather than people (issue #1709). The cohort queries
  and the App Check throttle tiles filter on it, and `analytics-events.spec.ts`
  fails if a query's copy of the list drifts from it.
- **`queries/*.sql`** — checked-in SQL against the export, run by `query.mjs`
  via `npm run analytics:query`. `order-to-bite-funnel.sql` is that funnel as
  numbers, per restaurant per day, and `share-image-funnel.sql` the share
  funnel per day.

## Quick start

```bash
# No credentials needed — prints the planned GA4 queries:
npm run analytics:report -- --dry-run

# Live run (after the one-time setup below):
npm run analytics:report              # last 7 days, table
npm run analytics:report -- --days=30 --json
```

Flags: `--days=<n>` (default 7), `--json`, `--dry-run`, `--help`.

## One-time setup

You need a **GA4 property id** and a **service account** that may read it.

1. **Find the GA4 property id.** Firebase Analytics reports into a linked GA4
   property. In the Google Analytics console: _Admin → Property settings →
   Property ID_ (a number like `123456789`). This is `GA4_PROPERTY_ID`.

2. **Create a service account.** Google Cloud console → _IAM & Admin → Service
   Accounts → Create_ (in the project that backs the Firebase app). No project
   IAM roles are required for read-only reporting.

3. **Grant it access to the GA4 property.** This is the step people miss: access
   is granted **on the GA4 property**, not via Cloud IAM. Google Analytics →
   _Admin → Property Access Management → +_ → add the service account's email
   (`...@...iam.gserviceaccount.com`) with the **Viewer** role. (Add **Editor**
   only if you later provision config via the Admin API — see below.)

4. **Enable the API.** In the Cloud project, enable the
   _Google Analytics Data API_ (`analyticsdata.googleapis.com`).

5. **Download a key and point the tooling at it.** Create a JSON key for the
   service account. Store it **outside the repo** (or as `service-account*.json`,
   which is git-ignored). Then set the two env vars — copy `.env.example` to
   `tools/analytics/.env` (git-ignored) or export them:

   ```bash
   export GA4_PROPERTY_ID=123456789
   export GOOGLE_APPLICATION_CREDENTIALS=/absolute/path/to/service-account.json
   ```

   > `.env` is not auto-loaded. Export the vars in your shell/CI, or prefix the
   > command: `env $(grep -v '^#' tools/analytics/.env | xargs) npm run analytics:report`.

6. **Run it.** `npm run analytics:report`.

## Daily digest (automated)

`digest.mjs` compares the current window against the previous one, shows deltas,
and raises threshold alerts defined per tile in `dashboard.config.mjs`
(`expect: { min, maxDropPct, maxRisePct }` — `maxRisePct` is for tiles where up
is the bad direction, such as the error count).

```bash
npm run analytics:digest              # Markdown, last 7 days vs previous 7
npm run analytics:digest -- --json    # machine-readable
npm run analytics:digest -- --dry-run # windows + thresholds, no API call
```

The **Analytics digest** GitHub Action
(`.github/workflows/analytics-digest.yml`) runs this daily and posts the result
as a comment on a tracking issue titled **"Daily analytics digest"** (created
automatically on first run). To enable it, add in the repo settings:

- **Secret `GA4_SA_KEY`** — the full contents of the service-account JSON key.
- **Variable `GA4_PROPERTY_ID`** — `487035057`.

Trigger it manually any time from the Actions tab ("Run workflow").

## What it reports

Event-count and active-user tiles are queried live, and so is the stability set:

- **Active users** and **Crash-free users** count _people_ over events of every
  app, and are therefore the only two tiles that have to say whose. The two
  year recap tiles count people too, by events only the consumer app sends. All three apps report to one property through one measurement id, and
  the business app started reporting at all with the table operations of issue
  #1098 — so both are scoped to the consumer surface through the user-scoped
  `app_surface` dimension both apps set. Every other tile filters by event name,
  and each of those names consumer events only.

  The filter is written as **not the other surfaces** rather than as
  `= consumer`, which is the difference between a working filter and a tile that
  reads zero. GA4 does not backfill a custom dimension, so every session
  collected before `app_surface` was registered carries no value, and so does
  every session from an app release predating it; `= consumer` excluded all of
  it and dropped `Active users` to 0 the minute the dimension was registered.
  Unlabelled traffic is consumer traffic — the business app sent nothing at all
  before #1098 — so it is kept.

  `activeUsers` is an approximate distinct count and filtering changes the
  aggregation path, so the filtered figure differs slightly from the unfiltered
  one (70 against 66 on the same window when this landed). The step is the
  filter, not traffic.

- **Crash-free users** — GA4 has no crash-free metric, so it is derived from two
  `activeUsers` calls: everyone in the window, and the subset who triggered
  `app_exception`, which is the event Crashlytics itself logs on a native crash.
  Over zero active users it reports `n/a` rather than a flattering 100%. The
  surface filter goes on **both** calls: a total over everyone against an
  affected subset over one app is a rate over two populations, and the error
  flatters.
- **Unhandled errors** — the count of `exception`, logged by
  `FirebaseErrorHandlerService` for every unhandled Angular error on all three
  platforms. Kept out of the crash-free rate because these are usually
  survivable; folding them in would understate the rate against the console.
- **Top unhandled errors** — the same event grouped by its `description`
  parameter. This needs the `description` custom dimension (see below); until it
  is registered the digest prints a pointer to that command instead of failing,
  and because GA4 does not backfill a dimension, the breakdown fills from the
  day it is registered rather than retroactively.

The surface filter degrades rather than fails. GA4 answers a dimension it has
not been told about with `INVALID_ARGUMENT`, so a scoped tile whose dimension is
not registered yet re-runs unfiltered and the run prints a warning naming the
provisioning command — the same tolerance `description` has had, extended to the
tiles that resolve to a single number, because those had exited and would have
taken the live 06:00 digest down. Until it is registered, the two user counts are
the unfiltered figures they always were and the digest says so above the table.

The digest also carries two sections the Data API cannot produce at all, read
from the BigQuery export (see below): the **activation funnel** and
**retention**. Both degrade to a line naming the reason if BigQuery is
unreachable, so a revoked role cannot take the daily artifact down with it.

It ends with **posting streaks** (issue #2150, epic #2034), the two weekly
numbers no analytics source holds: users with a streak of 2 weeks or more, and
streaks broken in the last resync. `resyncBiteCounts` writes them every Monday
to the Firestore document `/meta/postingStreakStats`, counts only, and the
digest reads that one document (`streaks.mjs`). The third streak number,
**Posting-streak milestones (yesterday)**, is an ordinary tile: GA4
`celebration_shown` events with `moment` `posting-streak`, counted over
yesterday alone whatever `--days` says. The section degrades to a line naming
the reason, and flags a resync older than 8 days. Firestore rules keep the
document from every app.

The digest reads it with the same service account, which needs one more role
on the Firebase project:

```bash
gcloud projects add-iam-policy-binding bite-tribe \
  --member=serviceAccount:analytics-reporter@bite-tribe.iam.gserviceaccount.com \
  --role=roles/datastore.viewer
```

The role reads all of Firestore, not only that document; the digest code is
what keeps it to the two counts. `FIREBASE_PROJECT_ID` overrides the project,
which is otherwise the service account's own.

One tile stays console-only, because nothing has a read API for it:

- **Crash stack traces and non-fatals** — Firebase Crashlytics → Issues. Counts
  come from GA4; traces and `recordException` reports exist only in Crashlytics.

D1/D7 retention was on this list until issue #987 computed it from the export.

## BigQuery export (raw event data)

The Data API is aggregated, sampled and quota-limited, and it cannot express a
retention cohort or a funnel at all. The **GA4 → BigQuery export** writes the
raw event stream into `analytics_<propertyId>`, where SQL can do those things
and join against Firestore data. It is the foundation for
[issue #987](https://github.com/muhammedgaygisiz/travellers-apps/issues/987).

`provision-bigquery.mjs` owns the export link, so it is reproducible rather
than a click someone once made in the console.

```bash
npm run analytics:bigquery                 # print the planned link (no creds needed)
npm run analytics:bigquery -- --status     # current link, dataset, delivered tables
npm run analytics:bigquery -- --apply      # create the link (idempotent)
```

Defaults, each deliberate:

- **Daily export only.** Streaming (`--streaming`) is billed per GB ingested and
  produces `events_intraday_*`; cohorts and funnels read the daily tables.
- **Dataset location `EU`** (`--location=`, `BIGQUERY_DATASET_LOCATION`). GA4
  fixes this at link creation and cannot move the dataset afterwards, so it is
  chosen for the EU user base and for the PII questions in issue #989.
- **No advertising id.** BiteTribe runs no ad attribution, so exporting
  IDFA/AAID would only widen the PII surface.
- **All data streams.** `exportStreams` is left unset, so a stream added later
  is exported without editing the script.

The first daily table arrives **up to 24 hours** after the link is enabled —
in practice sooner. The link created on 1 September 2026 at 03:10 CEST had
delivered `events_20260831` inside 20 hours: the first delivery covered the day
_before_ the link existed. Do not plan around more history than that, though.
One prior day is what was observed, not a documented backfill window, and
nothing reaches back to the start of the soft launch.

### Activation funnel and retention cohorts

Both are checked in, and both are run by the digest as well as by hand:

```bash
npm run analytics:query -- activation-funnel --days=14
npm run analytics:query -- retention-cohorts --days=30
```

The steps and horizons are declared in `cohorts.config.mjs`;
`analytics-events.spec.ts` fails if they drift from the taxonomy or from the
SQL that measures them.

Four things to know before reading a number:

- **Arrival is `first_open` or `first_visit`.** GA4 logs one for an app install
  and the other for a web session. A funnel naming only the first reports no
  web arrivals at all.
- **Crawlers are left out.** Web arrivals from the data-centre towns in
  `crawlers.config.mjs` are link-preview crawlers (issue #1709). The funnel
  counts them in `crawler_arrivals` instead of `arrived`, and retention drops
  them from the cohort. The same list splits the App Check throttle tile into
  people and crawlers.
- **An unmatured horizon is blank, not zero.** A cohort three days old has no
  D7 yet, and a 0 there would read as total churn. Maturity is measured against
  the last day the export actually delivered, which is routinely yesterday
  rather than today.
- **`--days` has to cover the horizon.** D7 needs the window to reach seven
  days past a cohort, so `--days=7` matures only its oldest day. Use 30 or
  more. Nothing exists before 31 August 2026 either way.

### One-time access, and who can do what

`--status` and `--dry-run` need only the **Viewer** the reporting tooling
already has. Creating the link and querying the export each need a grant beyond
that, and neither can be self-granted by the service account.

**To create the link** — one of:

- **Raise the service account to Administrator** on the GA4 property (Analytics
  → Admin → Property Access Management), then `npm run analytics:bigquery --
--apply`. **Editor is not enough**: with Editor every read in this script
  succeeds and only the create is denied, which looks like a broken script
  rather than a missing grant. The account also needs permission to create the
  dataset in the target Cloud project (`roles/bigquery.admin`, or
  `bigquery.datasets.create`).
- **Or link it in the console** — GA4 → Admin → Product links → BigQuery links →
  _Link_. Pick the `bite-tribe` project, **daily** frequency, dataset location
  **EU**, advertising id **off**. This is the same link the script would create,
  and console linking grants the Analytics service agent its BigQuery
  permissions implicitly. Confirm afterwards with
  `npm run analytics:bigquery -- --status`.

**In the Cloud project**, whichever path is used:

1. **Billing enabled**, and the **BigQuery API** on (`bigquery.googleapis.com`).
2. **The Analytics service agent may write the dataset.** Console linking grants
   this. If the link was created through the API, grant
   `firebase-measurement@system.gserviceaccount.com` **BigQuery User** and
   **BigQuery Job User**.
3. **The analytics service account may read it.** Grant
   `analytics-reporter@bite-tribe.iam.gserviceaccount.com`
   `roles/bigquery.jobUser` on the project (to run queries) and
   `roles/bigquery.dataViewer` on the project or the export dataset (to read
   it). Reporting needed no project IAM at all; querying does — without this,
   `npm run analytics:query` fails with `bigquery.jobs.create` denied.

```bash
gcloud projects add-iam-policy-binding bite-tribe \
  --member=serviceAccount:analytics-reporter@bite-tribe.iam.gserviceaccount.com \
  --role=roles/bigquery.jobUser
gcloud projects add-iam-policy-binding bite-tribe \
  --member=serviceAccount:analytics-reporter@bite-tribe.iam.gserviceaccount.com \
  --role=roles/bigquery.dataViewer
```

### Running checked-in SQL

Queries live in `queries/*.sql` so analysis is reviewable and repeatable. Each
file may use two placeholders that the runner fills in:

- `${EVENTS_TABLE}` — the fully qualified wildcard events table.
- `@start_date` / `@end_date` — the window as `YYYYMMDD` strings, for
  `_TABLE_SUFFIX`.

```bash
npm run analytics:query -- --list                       # checked-in queries
npm run analytics:query -- event-counts                 # last 7 days
npm run analytics:query -- event-counts --days=30 --json
npm run analytics:query -- event-counts --dry-run       # resolved SQL, no API call
npm run analytics:query -- event-counts --intraday      # streaming tables
```

`_TABLE_SUFFIX BETWEEN @start_date AND @end_date` excludes the intraday tables
on its own, because their suffix under the `events_*` wildcard sorts outside a
numeric date range. `--intraday` switches the wildcard rather than the filter.

## Config-as-code: key events + custom dimensions

`provision-ga4.mjs` registers the launch **key events** (conversions) and the
**custom dimensions** for event parameters (`method`, `verified`, `rating`,
`description`, `fatal`) via the Analytics Admin API, so they show up in GA4
reports and are queryable. `description` is what the top-unhandled-errors
breakdown groups by.

```bash
npm run analytics:provision            # prints the plan (safe, no changes)
npm run analytics:provision -- --apply # creates anything missing (idempotent)
```

Extra one-time requirements for `--apply` (reads only, dry-run needs nothing):

1. Enable the **Analytics Admin API** (`analyticsadmin.googleapis.com`) in the
   Cloud project.
2. Raise the service account's role on the GA4 property from **Viewer** to
   **Editor** (Analytics → Admin → Property Access Management).
