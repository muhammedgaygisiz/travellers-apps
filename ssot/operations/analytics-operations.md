# Analytics Operations

## Purpose

How BiteTribe operates analytics after launch: how metrics are checked, how the
daily monitoring loop runs, and the roadmap for deeper analysis. Part of
[epic-907][#907] (Launch Readiness), Phase 2–4.

## Operating Principle

Keep analytics **as code** so any agent (Codex, Claude) can operate it, and
avoid console-only knowledge that lives in one person's head. Every metric,
threshold, and (eventually) query is defined in the repo and reproducible.

## What Exists (Tier 1)

Tooling lives in `tools/analytics/` (setup: `tools/analytics/README.md`):

- **Snapshot** — `npm run analytics:report` queries the launch metrics via the
  GA4 Data API.
- **Daily digest** — `npm run analytics:digest` compares the current window to
  the previous one, shows deltas, and raises threshold alerts defined per tile
  in `dashboard.config.mjs`. It carries **growth and stability in one artifact**:
  crash-free users, unhandled errors, and the top unhandled errors by message
  sit alongside the activation, creation and discovery tiles. Since issue
  [#2150] it also reports posting streaks (epic [#2034]): the milestones
  celebrated yesterday from GA4, and from the Firestore document
  `/meta/postingStreakStats`, which the Monday resync writes, the users at 2
  weeks or more and the streaks broken in that run.
- **Automation** — `.github/workflows/analytics-digest.yml` runs the digest
  daily and posts it to a **"Daily analytics digest"** GitHub issue (secret
  `GA4_SA_KEY`, variable `GA4_PROPERTY_ID`). The key's service account also
  needs `roles/datastore.viewer` for the posting-streak section, which
  otherwise prints why it is unavailable.
- **Config-as-code** — `npm run analytics:provision` registers GA4 key events
  and custom dimensions from the taxonomy (needs Editor on the property).

- **Raw event data** — `npm run analytics:bigquery` owns the GA4 → BigQuery
  export link as config-as-code, and `npm run analytics:query` runs the SQL
  checked in under `tools/analytics/queries/`. See BigQuery Export below.

- **Funnel and cohorts** — the activation funnel and D1/D7/D30 retention, as
  `queries/activation-funnel.sql` and `queries/retention-cohorts.sql` with
  their steps and horizons declared in `cohorts.config.mjs`. The digest prints
  the headline of each; `npm run analytics:query -- activation-funnel` and
  `... -- retention-cohorts --days=30` give the per-day breakdown. See
  Activation And Retention below.

Dashboard-as-code and the event taxonomy are documented in
[Implementation - Analytics Events](../implementation/analytics-events.md).

## Stability Signal

Crashlytics has no read API, so the daily stability numbers come from GA4
instead, using the events Crashlytics and the app already emit:

- **Crash-free users** is derived, not read: all active users in the window
  against the subset who triggered `app_exception`, the event Crashlytics logs
  itself when a native process crashes. Over zero active users the digest
  reports `n/a` rather than 100%, because "nobody used the app" is not a clean
  bill of health. Threshold: alert below 99%.
- **Unhandled errors** counts `exception`, which
  `FirebaseErrorHandlerService` logs for every unhandled Angular error on all
  three platforms. These are usually survivable, so they are kept out of the
  crash-free rate; folding them in would understate it against the Crashlytics
  console. Threshold: alert on a rise over 100% against the previous window.
- **Top unhandled errors** groups the same event by its `description`
  parameter, which `provision-ga4.mjs` registers as a custom dimension.
  **Registered on 31 August 2026** along with `fatal`, so the breakdown names
  errors from that date forward. GA4 does not backfill a dimension: the 128
  `exception` events already collected in the preceding 30 days all report as
  `(not set)`, and that is expected rather than a defect. Where the dimension
  is missing entirely the digest prints a pointer to the provisioning command
  rather than failing the daily run.

  Registration changed nothing about what is collected. `description` was
  already being transmitted on every error; it was only unqueryable. That also
  means any PII inside an error message was already reaching GA4, which is
  evidence for [issue 989](https://github.com/muhammedgaygisiz/travellers-apps/issues/989) rather than something this introduced.

What stays in the console is what only exists there: **stack traces and
non-fatal `recordException` reports**, in Crashlytics → Issues. GA4 says how
many and which message; Crashlytics says where in the code.

A crash-free rate pinned at exactly 100% is worth one console cross-check
before it is trusted, because an `app_exception` pipeline that never fires and
an app that never crashes look identical from the Data API.

## BigQuery Export (Tier 2)

The Data API is aggregated, sampled and quota-limited, and cannot express a
retention cohort or a funnel at all. The GA4 → BigQuery export writes the raw
event stream into `analytics_<propertyId>`, where SQL can do both and join
against Firestore data. This is the foundation [issue 987](https://github.com/muhammedgaygisiz/travellers-apps/issues/987) builds on.

The link is config-as-code in `tools/analytics/provision-bigquery.mjs`, so the
export is a reviewable decision rather than a click someone once made in the
console. Each default is deliberate:

- **Daily export, not streaming.** Streaming is billed per GB ingested;
  cohorts and funnels read the daily tables. `--streaming` enables it when a
  same-day question actually needs it.
- **Dataset location `EU`.** GA4 fixes this at link creation and cannot move
  the dataset afterwards. The EU multi-region matches the user base and keeps
  the raw event data — the data [issue 989](https://github.com/muhammedgaygisiz/travellers-apps/issues/989) has to reason about — in the EU.
- **No advertising id.** BiteTribe runs no ad attribution, so exporting
  IDFA/AAID would widen the PII surface for no analytical gain.
- **All data streams.** `exportStreams` is left unset, so the web, iOS and
  Android streams are all exported and a fourth needs no code change.

Checked-in SQL lives in `tools/analytics/queries/`, run by
`npm run analytics:query -- <id>`. Two placeholders keep a query portable:
`${EVENTS_TABLE}` for the wildcard table, and `@start_date`/`@end_date` for the
`_TABLE_SUFFIX` window. `npm run analytics:query -- --list` names them.

`table-operations` is the one query that is not a raw-data equivalent of a
dashboard tile. It computes the table turnover, the share of tables used and the
average occupancy duration of [issue 1098](https://github.com/muhammedgaygisiz/travellers-apps/issues/1098) per restaurant per service day, and it
lives here rather than on the launch dashboard for two reasons: all three are
ratios over an event parameter and two need a distinct count of one, which the
Data API cannot express, and the dashboard is scoped to launch signals on
purpose.

History effectively starts at the link. The first delivery reached back one
day — the link created on 1 September 2026 at 03:10 CEST produced
`events_20260831` inside 20 hours — but that single prior day is an observation
rather than a documented backfill window, and it is all there is. Everything
earlier in the soft launch stays Data-API-only, the same way the `description`
dimension did, so cohort work under [issue 987](https://github.com/muhammedgaygisiz/travellers-apps/issues/987) accumulates forward from
31 August 2026 rather than reading the launch retroactively.

### Access tiers

Reporting needed Viewer on the GA4 property and no Cloud IAM at all. BigQuery
needs more, in two places that are easy to confuse:

| Action                              | Needs                                                       |
| ----------------------------------- | ----------------------------------------------------------- |
| `analytics:bigquery` (plan, status) | Viewer on the GA4 property                                  |
| `analytics:bigquery -- --apply`     | **Administrator** on the property + dataset-create in Cloud |
| `analytics:query`                   | `roles/bigquery.jobUser` + `roles/bigquery.dataViewer`      |

Editor — the tier [issue-912][#912] raised the account to for
`analytics:provision` — is **not** enough to create a link. With Editor every
read succeeds and only the create is denied, which reads like a broken script
rather than a missing grant. Linking from the GA4 console is the equivalent
path and additionally grants the Analytics service agent its BigQuery
permissions implicitly.

## Activation And Retention (Tier 2)

[issue 987](https://github.com/muhammedgaygisiz/travellers-apps/issues/987)
is the second half of what the export was for. A dashboard tile counts events
in a window; these two count **people**, followed from the day they arrived.

- **Activation funnel** — arrival → onboarding started → onboarding completed
  → sign-up → first Bite, per arrival day and per platform. The two conversion
  steps are `sign_up` and `bite_created`, which are GA4 key events registered
  by `provision-ga4.mjs`, so the funnel and the GA4 console agree on what a
  conversion is. The query keeps reading the first `bite_created` per arriving
  person, which for an arrival cohort is the first Bite and keeps the history;
  `first_bite_created` ([#2382], key event since then) is the same moment
  decided once per account, for GA4's own explorations and for members who
  arrived before the window. See `Activation And Acquisition Attribution` in
  [Implementation - Analytics Events](../implementation/analytics-events.md).
  Until
  [issue 2324](https://github.com/muhammedgaygisiz/travellers-apps/issues/2324)
  only the email/password form logged `sign_up`. A Google or Apple sign-up
  logged nothing, so from app 1.1.1 on, when the start page offered those
  buttons, the sign-up step and `New activated users` read close to zero while
  people kept joining. Installs older than the release that carries the fix
  still under-report. For those weeks, use `onboarding_assistant_completed` as
  the count of new members.
- **Acquisition source and store hand-offs** — since
  [issue 1759](https://github.com/muhammedgaygisiz/travellers-apps/issues/1759)
  each arrival also carries the source and medium of its own arrival event,
  and the digest prints a `By source` table under the platform one. A campaign
  tag (`utm_source`, or the Play install referrer's) wins over GA4's
  first-touch source; the tag convention is in
  [Social Media Channels](../marketing/social-media-channels.md#campaign-tags-on-every-link).
  Web rows also count `store_handoffs`, the arrivals who followed a store link,
  because they install under a new identity and would otherwise read as lost.
  App Store campaign installs are not in the export at all: Apple reports them
  in App Store Connect only.
- **Retention cohorts** — D1/D7/D30 by arrival day. **Classic** retention:
  active on exactly that day, which is what GA4's own cohort exploration shows
  and therefore what these numbers can be checked against.

Four properties of the pair are worth knowing before reading a number from
them.

**Arrival is `first_open` _or_ `first_visit`.** GA4 logs the first on iOS and
Android and the second on the web for the same moment. Naming only one drops
every arrival on the other platform, and on this property about half of all
arrivals are on the web.

**A crawler is not an arrival.** Meta's link-preview crawlers run the page's
JavaScript, so GA4 logs a `first_visit` for each one. In the fortnight to 26
September 2026 they were 32 of 76 new web users. Since
[issue 1709](https://github.com/muhammedgaygisiz/travellers-apps/issues/1709) both queries leave out web arrivals from the data-centre
towns in `tools/analytics/crawlers.config.mjs`, and the digest says how many
it left out. A crawler from a town not on that list still counts as a person:
a burst of zero-engagement web arrivals right after a post is the sign to add
its town.

**An unmatured horizon is `NULL`, never `0`.** A cohort that arrived three days
ago has no D7. Counting it would report 0, which is indistinguishable from a
cohort that arrived and never came back - alarming and wrong in the same
direction. Maturity is judged against the last day the export actually
delivered rather than the last day requested, because GA4 writes a day's table
up to 24h late and the digest runs at 06:00.

**The cohorts are small enough that one person is several points.** In the
seven days to 22 September 2026 a D7 horizon covered 18 users. A single
returning account moves that rate by 5.6 points, so these read as direction
rather than as rates, and the digest prints the cohort size beside every
percentage for exactly that reason.

## Limits

- GA4 has no API to create visual dashboards/explorations — the config + report
  is the reproducible substitute.
- The Data API is aggregated and quota-limited; retention cohorts and raw event
  joins need BigQuery.
- Retention (D1/D7) was a console tile until
  [issue 987](https://github.com/muhammedgaygisiz/travellers-apps/issues/987)
  computed it from the export on 23 September 2026. What the export still
  cannot answer is anything before **31 August 2026**, its first delivered day,
  and D30 for a cohort that has not lived thirty days yet - the first one
  matures on 30 September 2026. GA4's exploration builder stays the place for
  behavioural cohorts and segment overlap, which are an analyst's question
  rather than a daily tile.

## Roadmap (Tier 2–3)

| Item                                     | Issue                                                                                  | Tier |
| ---------------------------------------- | -------------------------------------------------------------------------------------- | ---- |
| BigQuery export as analytics foundation  | [issue 986](https://github.com/muhammedgaygisiz/travellers-apps/issues/986)            | 2    |
| Activation funnel + retention cohorts    | [issue 987](https://github.com/muhammedgaygisiz/travellers-apps/issues/987) — **done** | 2    |
| Unified growth + stability daily digest  | [issue 988](https://github.com/muhammedgaygisiz/travellers-apps/issues/988)            | 2    |
| GDPR consent mode + PII/retention review | [issue 989](https://github.com/muhammedgaygisiz/travellers-apps/issues/989)            | 3    |

[issue 988](https://github.com/muhammedgaygisiz/travellers-apps/issues/988) is **done**, landed with the soft-launch monitoring loop under
[issue-912][#912]: the digest is one artifact answering both "are we growing?" and
"are we breaking?", and crash-free users carries a threshold. See Stability
Signal above.

Sequencing: BigQuery export ([issue 986](https://github.com/muhammedgaygisiz/travellers-apps/issues/986)) unblocked funnels/cohorts
([issue 987](https://github.com/muhammedgaygisiz/travellers-apps/issues/987), landed 23 September 2026); consent/PII
([issue 989](https://github.com/muhammedgaygisiz/travellers-apps/issues/989)) is launch-sensitive for EU and
should not slip. It waited deliberately on
[issue 987](https://github.com/muhammedgaygisiz/travellers-apps/issues/987):
enabling the consent gate resets the Firebase app instance id for anyone
passing through the undecided window, which breaks a cohort spanning that
release, so the cohort queries had to exist and be read first. That
precondition is now met.

[issue 986](https://github.com/muhammedgaygisiz/travellers-apps/issues/986) shipped the tooling, the checked-in SQL and this documentation,
and the export was **enabled on 1 September 2026** — link
`properties/487035057/bigQueryLinks/XHhCGXsiSYmA_SFBzZpf9g`, daily into
`bite-tribe.analytics_487035057` (EU), all three streams, no advertising id.
It was created through the GA4 console rather than `--apply`, because the
service account is Editor on the property and creating a link needs
Administrator; the console path grants the Analytics service agent its
BigQuery permissions as a side effect. `--status` reads the result either way.

`roles/bigquery.jobUser` + `roles/bigquery.dataViewer` were granted to
`analytics-reporter@bite-tribe.iam.gserviceaccount.com` the same day, verified
by a query job succeeding in the EU location where it previously returned
`Access Denied: bigquery.jobs.create`.

The export was confirmed **delivering on 1 September 2026**: `events_20260831`
returned 89 `screen_view`, 71 `user_engagement` and 16 `session_start` events
over 9–13 users for 18 KB scanned, which is the `event-counts` query doing
exactly what it exists to do. All three acceptance criteria on [issue 986](https://github.com/muhammedgaygisiz/travellers-apps/issues/986)
are met.

## Related Pages

- [Implementation - Analytics Events](../implementation/analytics-events.md)
- [Architecture - Analytics](../architecture/analytics.md)
- [epic-907][#907]
- [Current State - Roadmap](../current-state/roadmap.md)

[#907]: https://github.com/muhammedgaygisiz/travellers-apps/issues/907
[#912]: https://github.com/muhammedgaygisiz/travellers-apps/issues/912
[#2034]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2034
[#2150]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2150
[#2382]: https://github.com/muhammedgaygisiz/travellers-apps/issues/2382
