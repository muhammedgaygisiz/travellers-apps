import { CollectionMigrationResult } from 'bite-tribe-admin/migrations-data-access';

export { type CollectionMigrationResult };

/**
 * The migrations that rewrite a whole collection in one call.
 *
 * Unlike the per-Bite actions on this page, these take no target: the operator
 * presses once and the callable walks the collection itself. Both are
 * idempotent, so a second press is safe — which is what makes a plain button
 * enough, with no confirmation step in front of it.
 */
export const COLLECTION_MIGRATIONS = [
  'review-timestamps',
  'menu-item-ids',
  'menu-item-stats',
  'bite-image-status',
  'bite-countries',
  'restaurant-owner-ids',
  'follower-acceptance',
  // Diners' confirmations deleted once nobody confirms a label (#2414).
  'dietary-disputes-only',
  // The two passes of the stored-photo backfill (issue #2143), on one surface.
  'image-moderation-report',
  'image-moderation-backfill',
  // The two kinds of run of the timeline back-fill (issue #2386), on one
  // surface.
  'timeline-backfill-dry-run',
  'timeline-backfill',
] as const;

export type CollectionMigrationName = (typeof COLLECTION_MIGRATIONS)[number];

/**
 * What the last run of one migration did, as far as the operator needs to know.
 *
 * A collection-wide rewrite leaves nothing on the page to look at, so the
 * outcome has to be reported explicitly — otherwise pressing the button again
 * is the only way to find out whether the first press worked. Same reasoning as
 * the release announcement above it (issue #1194).
 */
export interface CollectionMigrationState {
  status: 'running' | 'done' | 'failed';
  /**
   * The counts the run reported. Absent if it failed, and while it is running
   * unless the migration reports progress, as the ones that span several
   * calls do: then it holds the counts so far.
   */
  result?: CollectionMigrationResult;
}

/** The last run of each migration, keyed by name. Absent until first pressed. */
export type CollectionMigrationStates = Partial<
  Record<CollectionMigrationName, CollectionMigrationState>
>;
