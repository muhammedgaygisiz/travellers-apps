/**
 * Provision GA4 config-as-code (Analytics Admin API).
 *
 * Registers the launch **key events** (conversions) and the **custom
 * dimensions** for event parameters, so they become first-class in GA4 reports
 * and queryable via the Data API. Derived from the taxonomy in
 * `libs/common/ta-firestore/src/lib/analytics/analytics-events.ts`.
 *
 * Safe by default: prints the plan. Pass `--apply` to create anything missing
 * (idempotent — existing entries are skipped).
 *
 * Usage:
 *   node tools/analytics/provision-ga4.mjs           # dry-run plan
 *   node tools/analytics/provision-ga4.mjs --apply   # create missing entries
 *
 * Requires the service account to have **Editor** on the GA4 property and the
 * Analytics Admin API (analyticsadmin.googleapis.com) enabled. See README.md.
 */

import { fail, loadEnv, resolvePropertyId } from './ga4.mjs';

loadEnv();

/** Events promoted to GA4 key events (conversions). */
const KEY_EVENTS = [
  'sign_up',
  'first_bite_created',
  'bite_created',
  'bucketlist_created',
  'bucketlist_rated',
];

/**
 * Parameters and properties promoted to custom dimensions.
 *
 * `scope` defaults to `EVENT`. A `USER`-scoped entry describes the person
 * rather than the event, which is what a filter over `activeUsers` needs.
 *
 * Only low-cardinality values are registered. GA4 allows 50 event-scoped
 * dimensions and collapses a high-cardinality one into `(other)` rows, so the
 * ids the table events carry - `restaurant_id`, `table_id`, `visit_id` - are
 * deliberately absent: they are read from the BigQuery export by
 * `queries/table-operations.sql` and `queries/order-to-bite-funnel.sql`, which
 * carry every parameter whether GA4 knows it or not.
 */
const CUSTOM_DIMENSIONS = [
  { parameterName: 'method', displayName: 'Sign up method' },
  { parameterName: 'verified', displayName: 'Restaurant verified' },
  { parameterName: 'rating', displayName: 'BiteTrail rating' },
  // Stability. `FirebaseErrorHandlerService` sends both parameters on every
  // `exception` event; without the dimension the digest can count errors but
  // not name them. GA4 does not backfill, so registering this late means the
  // top-errors breakdown starts from the day it is applied.
  { parameterName: 'description', displayName: 'Error description' },
  { parameterName: 'fatal', displayName: 'Error fatal' },
  // Table operations (issue #1098). `from_status` is what separates freeing an
  // occupied table from putting a blocked one back into service, and `outcome`
  // a visit staff closed from one nobody ever looked at.
  { parameterName: 'from_status', displayName: 'Table status left' },
  { parameterName: 'outcome', displayName: 'Visit outcome' },
  // The order-to-Bite funnel (issue #1114). `has_account` is the segmentation
  // that issue asks for and says exactly one thing: whether a registered member
  // was signed in. `status` separates a table staff had already seated from one
  // they have only been told about, `surface` which screen offered a Bite, and
  // `source` what a published Bite was made from.
  //
  // Two of these are shared parameter names, which GA4 registers once across
  // every event that sends them: `outcome` above now also carries how a scan
  // resolved, and `surface` is already sent by the email-verification prompts
  // and the coach marks. Nothing breaks - a dimension is a parameter name, and
  // every reading of one picks an event first - but a breakdown by `surface`
  // with no event filter mixes three unrelated vocabularies.
  { parameterName: 'has_account', displayName: 'Guest had an account' },
  { parameterName: 'status', displayName: 'Table session status' },
  { parameterName: 'surface', displayName: 'Prompt surface' },
  // `source` stays registered for the history it labels: issue #2381 renamed
  // it to `entry_point`, because GA4 reads an event parameter named `source`
  // as the session's traffic source and every in-app event that sent one
  // re-attributed its session. `entry_point` is the same vocabulary on
  // `bite_created`, `user_followed`, `world_globe_country_tap` and
  // `email_verification_synced`, so a breakdown by it needs an event filter.
  { parameterName: 'source', displayName: 'Bite source' },
  { parameterName: 'entry_point', displayName: 'Entry point' },
  // The share-as-image funnel (issue #1733). `target` is the share menu entry,
  // `format` and `template` what the image was made as, `action` whether it was
  // saved or shared, and `reason` why a hand-off did not happen. `bite_id` is
  // not registered, for the reason the table ids are not: it is read from the
  // export by `queries/share-image-funnel.sql`.
  //
  // `reason` is a shared parameter name like `surface`: the email-verification
  // resend, the account deletion, the follow suggestions and the App Check
  // telemetry already send one, each with its own vocabulary, so a breakdown
  // by it needs an event filter.
  { parameterName: 'target', displayName: 'Share target' },
  { parameterName: 'format', displayName: 'Share image format' },
  { parameterName: 'template', displayName: 'Share image template' },
  { parameterName: 'action', displayName: 'Share image action' },
  { parameterName: 'reason', displayName: 'Failure reason' },
  // Which slide of the year-end recap was shared (issue #2539), one of six.
  // Where it went rides on the shared `target` registered above.
  { parameterName: 'slide', displayName: 'Year recap slide' },
  // The visited-countries globe (issue #1787). `country_code` is an ISO
  // alpha-2 code, so at most ~250 values - low enough to register.
  { parameterName: 'own_profile', displayName: 'Own profile' },
  { parameterName: 'country_code', displayName: 'Country code' },
  { parameterName: 'has_bites', displayName: 'Country has Bites' },
  { parameterName: 'control', displayName: 'Zoom control' },
  // The celebrations (issues #1795, #2031, #2013). `moment` is one of ten
  // fixed values. The `count` and `rank` the #2013 moments carry are left
  // out: they are read from the BigQuery export.
  { parameterName: 'moment', displayName: 'Celebration moment' },
  // A web visitor handed to a store (issue #1759). `store` is the listing; the
  // page it was followed from rides on the shared `surface` registered above.
  { parameterName: 'store', displayName: 'Store listing' },
  // The city landing page a visit came from (issue #1492). `destination` is
  // not registered: it has two values and reads fine as an event filter.
  { parameterName: 'city_page', displayName: 'City page' },
  // The blog post a visit came from, or a creator published (issue #2399).
  // `destination` rides unregistered as for the city pages; `first_publish`
  // is a boolean and reads fine as an event filter.
  { parameterName: 'blog_post', displayName: 'Blog post' },
  // The AI Bite description (issue #2030): what a Generate tap ended in, on
  // which form, and where a posted Bite's description came from.
  { parameterName: 'result', displayName: 'Generate result' },
  { parameterName: 'mode', displayName: 'Bite form mode' },
  { parameterName: 'description_source', displayName: 'Description source' },
  // The AI dish explanation (issue #2106) reuses `result` above for how a
  // request settled; `language` is the app language it was asked in.
  { parameterName: 'language', displayName: 'App language' },
  // Which app the session came from (issue #1098). Both apps report to one
  // property through one measurement id, so this is the only thing separating
  // a staff shift from a diner's session - and `activeUsers` counts people,
  // which is why it is user-scoped rather than event-scoped.
  {
    parameterName: 'app_surface',
    displayName: 'App surface',
    scope: 'USER',
  },
];

const EDITOR_HINT =
  'This needs the service account to have Editor on the GA4 property ' +
  '(Analytics → Admin → Property Access Management) and the Analytics Admin ' +
  'API enabled (analyticsadmin.googleapis.com). See tools/analytics/README.md.';

function parseArgs(argv) {
  const args = { apply: false, help: false };
  for (const raw of argv) {
    if (raw === '--help' || raw === '-h') args.help = true;
    else if (raw === '--apply') args.apply = true;
    else fail(`Unknown argument "${raw}". Try --help.`);
  }
  return args;
}

const USAGE = `Provision GA4 config-as-code (key events + custom dimensions)

Usage:
  node tools/analytics/provision-ga4.mjs [--apply]

Options:
  --apply   Create missing key events and custom dimensions (default: dry-run).
  --help    Show this help.`;

function printPlan() {
  console.log('Planned GA4 config (derived from the event taxonomy):\n');
  console.log('Key events (conversions):');
  for (const e of KEY_EVENTS) console.log(`- ${e}`);
  console.log('\nCustom dimensions:');
  for (const d of CUSTOM_DIMENSIONS) {
    console.log(
      `- ${d.parameterName} — "${d.displayName}" [${scopeOf(d)}-scoped]`,
    );
  }
}

async function apply(propertyId) {
  let AnalyticsAdminServiceClient;
  try {
    ({ AnalyticsAdminServiceClient } = await import('@google-analytics/admin'));
  } catch {
    fail(
      'The "@google-analytics/admin" package is not installed. Run `npm install` first.',
    );
  }

  const client = new AnalyticsAdminServiceClient();
  const parent = `properties/${propertyId}`;

  try {
    await provisionKeyEvents(client, parent);
    await provisionCustomDimensions(client, parent);
  } catch (error) {
    handleAdminError(error);
  }
  console.log('\nDone.');
}

async function provisionKeyEvents(client, parent) {
  const hasKeyEvents =
    typeof client.listKeyEvents === 'function' &&
    typeof client.createKeyEvent === 'function';

  console.log('\nKey events:');
  if (hasKeyEvents) {
    const [existing] = await client.listKeyEvents({ parent });
    const known = new Set(existing.map((k) => k.eventName));
    for (const eventName of KEY_EVENTS) {
      if (known.has(eventName)) {
        console.log(`- ${eventName} (exists)`);
        continue;
      }
      await client.createKeyEvent({ parent, keyEvent: { eventName } });
      console.log(`- ${eventName} (created)`);
    }
    return;
  }

  // Fallback for older Admin API surfaces.
  const [existing] = await client.listConversionEvents({ parent });
  const known = new Set(existing.map((k) => k.eventName));
  for (const eventName of KEY_EVENTS) {
    if (known.has(eventName)) {
      console.log(`- ${eventName} (exists)`);
      continue;
    }
    await client.createConversionEvent({
      parent,
      conversionEvent: { eventName },
    });
    console.log(`- ${eventName} (created)`);
  }
}

/** A dimension's scope, defaulting to the event it was sent with. */
function scopeOf(dimension) {
  return dimension.scope ?? 'EVENT';
}

async function provisionCustomDimensions(client, parent) {
  console.log('\nCustom dimensions:');
  const [existing] = await client.listCustomDimensions({ parent });
  const known = new Set(existing.map((d) => d.parameterName));
  for (const dim of CUSTOM_DIMENSIONS) {
    if (known.has(dim.parameterName)) {
      console.log(`- ${dim.parameterName} (exists)`);
      continue;
    }
    await client.createCustomDimension({
      parent,
      customDimension: {
        parameterName: dim.parameterName,
        displayName: dim.displayName,
        scope: scopeOf(dim),
      },
    });
    console.log(`- ${dim.parameterName} (created, ${scopeOf(dim)}-scoped)`);
  }
}

function handleAdminError(error) {
  const message = String(error?.message ?? error);
  if (
    /PERMISSION_DENIED|UNAUTHENTICATED|credential|API has not been used|SERVICE_DISABLED/i.test(
      message,
    )
  ) {
    console.error(`error: ${message}\n\n${EDITOR_HINT}`);
    process.exit(1);
  }
  fail(message);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(USAGE);
    return;
  }

  if (!args.apply) {
    printPlan();
    console.log('\nDry run. Re-run with --apply to create missing entries.');
    return;
  }

  const propertyId = resolvePropertyId();
  await apply(propertyId);
}

main().catch((error) => fail(String(error?.message ?? error)));
