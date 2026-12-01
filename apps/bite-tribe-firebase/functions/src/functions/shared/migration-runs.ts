/**
 * The server-only store of the progress of migrations that span several calls:
 * the stored-photo check (issue #2143) and the timeline back-fill (issue
 * #2386). One document per run kind. Denied to every client, as is every
 * collection `firestore.rules` does not name.
 */
export const MIGRATION_RUNS_COLLECTION = 'migrationRuns';
