import {
  DocumentReference,
  FieldPath,
  Firestore,
  getFirestore,
} from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { CallableRequest } from 'firebase-functions/https';
import { onAppCheck } from '../shared/callable-options';
import { MIGRATION_RUNS_COLLECTION } from '../shared/migration-runs';
import { logOperatorAction } from '../shared/operator-log';
import { requireAdmin } from '../shared/roles';
import { USERS_COLLECTION } from '../shared/utils/user-blocks';
import { filterBiteReceiverUids, loadFollowerEdges } from './bite-receivers';
import { loadRecentTimelineBites, writeTimelineEntries } from './timeline';

/**
 * Fills the timeline of every follow made before the timeline existed
 * (GitHub issue #2386, epic #2384), once.
 *
 * The timeline triggers (issue #2385) write entries from their deploy on: on a
 * new Bite and on a new follow. A follow made before them has none. This walks
 * `/users` as authors and, for each one, writes the author's most recent
 * listable Bites into the timeline of every follower who receives them - the
 * same receiving rule and the same writer as the back-fill on a new follow,
 * `backfillTimelineForFollow`. Reading the author's Bites once per author
 * rather than once per follow edge is the only difference.
 *
 * **Dry run first.** A dry run counts the follow edges and the entries a run
 * would write, and writes no entry.
 *
 * **Idempotent.** An entry's id is its Bite's id, so a second run rewrites the
 * same documents with the same content and adds none.
 *
 * **Resumable.** One call works through one page of authors, keeps the last
 * author it finished as its cursor in `migrationRuns`, and says whether the
 * run is complete. The next call carries on after that author - after a
 * failed call or a closed tab as well - and the call after a complete run
 * starts a new one. An author is written whole or, if the call dies halfway,
 * written again whole by the next call, which the idempotence makes harmless.
 */

/** The progress document of each kind of run. */
export const TIMELINE_BACKFILL_RUN_DOCS = {
  dryRun: 'timeline-backfill-dry-run',
  run: 'timeline-backfill',
} as const;

/**
 * Authors per call. An author with many followers is the costly case - each
 * receiving follower gets up to twenty entries - so the page is small enough
 * that one call ends well inside {@link TIMELINE_BACKFILL_TIMEOUT_SECONDS}.
 */
export const TIMELINE_BACKFILL_PAGE_SIZE = 25;

export const TIMELINE_BACKFILL_TIMEOUT_SECONDS = 540;

export interface TimelineBackfillCounts {
  /** User documents walked as authors. */
  users: number;
  /** Follow edges found on those authors, receiving or not. */
  follows: number;
  /** Timeline entries written, or in a dry run the ones a run would write. */
  entries: number;
}

export interface BackfillTimelinesResult extends TimelineBackfillCounts {
  dryRun: boolean;
  /** False while authors are left to walk; call again to continue. */
  complete: boolean;
}

export interface BackfillTimelinesRequest {
  dryRun?: unknown;
}

/** What `migrationRuns/{doc}` keeps between calls. */
export interface TimelineBackfillRun {
  startedAt: number;
  updatedAt: number;
  completedAt?: number;
  /** The id of the last author finished; the next page starts after it. */
  cursor?: string;
  counts: TimelineBackfillCounts;
}

const emptyCounts = (): TimelineBackfillCounts => ({
  users: 0,
  follows: 0,
  entries: 0,
});

const runRef = (db: Firestore, dryRun: boolean): DocumentReference =>
  db
    .collection(MIGRATION_RUNS_COLLECTION)
    .doc(
      dryRun
        ? TIMELINE_BACKFILL_RUN_DOCS.dryRun
        : TIMELINE_BACKFILL_RUN_DOCS.run,
    );

const readRun = async (
  db: Firestore,
  dryRun: boolean,
): Promise<TimelineBackfillRun | undefined> => {
  const snapshot = await runRef(db, dryRun).get();

  return snapshot.exists ? (snapshot.data() as TimelineBackfillRun) : undefined;
};

/** Back-fills, or in a dry run counts, one author's followers. */
const backfillAuthor = async (
  db: Firestore,
  authorUid: string,
  author: FirebaseFirestore.DocumentData,
  dryRun: boolean,
): Promise<TimelineBackfillCounts> => {
  const edges = await loadFollowerEdges(db, authorUid);
  const receivers = await filterBiteReceiverUids(db, authorUid, author, edges);

  if (receivers.length === 0) {
    return { users: 1, follows: edges.length, entries: 0 };
  }

  const bites = await loadRecentTimelineBites(db, authorUid);
  const entries = dryRun
    ? receivers.length * bites.length
    : await writeTimelineEntries(db, receivers, bites);

  return { users: 1, follows: edges.length, entries };
};

const addCounts = (
  into: TimelineBackfillCounts,
  add: TimelineBackfillCounts,
): TimelineBackfillCounts => ({
  users: into.users + add.users,
  follows: into.follows + add.follows,
  entries: into.entries + add.entries,
});

/**
 * Runs one call of the back-fill: continues the stored run, or starts a new
 * one when there is none or the last one is complete, and works through one
 * page of authors. Returns the run's counts so far and whether it is complete.
 * `onStart` and `onComplete` are told when a run starts and ends, for the
 * operator log.
 */
export const backfillTimelines = async ({
  db = getFirestore(),
  dryRun,
  now = (): number => Date.now(),
  onStart,
  onComplete,
}: {
  db?: Firestore;
  dryRun: boolean;
  now?: () => number;
  onStart?: () => void;
  onComplete?: (run: TimelineBackfillRun) => void;
}): Promise<BackfillTimelinesResult> => {
  const stored = await readRun(db, dryRun);
  let run: TimelineBackfillRun;

  if (!stored || stored.completedAt !== undefined) {
    const startedAt = now();

    run = { startedAt, updatedAt: startedAt, counts: emptyCounts() };
    onStart?.();
  } else {
    run = stored;
  }

  let query = db
    .collection(USERS_COLLECTION)
    .orderBy(FieldPath.documentId())
    .limit(TIMELINE_BACKFILL_PAGE_SIZE);

  if (run.cursor) {
    query = query.startAfter(run.cursor);
  }

  const page = await query.get();
  let counts = run.counts;

  for (const user of page.docs) {
    counts = addCounts(
      counts,
      await backfillAuthor(db, user.id, user.data(), dryRun),
    );
  }

  const last = page.docs[page.docs.length - 1];

  run = {
    ...run,
    updatedAt: now(),
    counts,
    ...(last ? { cursor: last.id } : {}),
    ...(page.size < TIMELINE_BACKFILL_PAGE_SIZE ? { completedAt: now() } : {}),
  };

  await runRef(db, dryRun).set(run);

  const complete = run.completedAt !== undefined;

  logger.info(`backfillTimelines: ${dryRun ? 'dry run' : 'run'} call`, {
    complete,
    ...run.counts,
  });

  if (complete) {
    onComplete?.(run);
  }

  return { dryRun, complete, ...run.counts };
};

/**
 * Runs one call of the timeline back-fill.
 *
 * Operator-only: it writes into every member's timeline. A run logs one
 * operator action - `started` when it begins, `succeeded` with its counts
 * when it completes - however many calls it takes. A `started` with no
 * `succeeded` is a run that has not finished yet.
 */
export const backfillTimelinesHandler = async (
  request: CallableRequest<BackfillTimelinesRequest | undefined>,
): Promise<BackfillTimelinesResult> => {
  requireAdmin(request);

  const dryRun = request.data?.dryRun === true;

  return backfillTimelines({
    dryRun,
    onStart: () =>
      logOperatorAction(request, {
        action: 'backfillTimelines',
        targetType: 'user',
        outcome: 'started',
        details: { dryRun },
      }),
    onComplete: (run) =>
      logOperatorAction(request, {
        action: 'backfillTimelines',
        targetType: 'user',
        outcome: 'succeeded',
        details: { dryRun, ...run.counts },
      }),
  });
};

export const backfillTimelinesCallable = onAppCheck(
  { timeoutSeconds: TIMELINE_BACKFILL_TIMEOUT_SECONDS, memory: '512MiB' },
  backfillTimelinesHandler,
);
