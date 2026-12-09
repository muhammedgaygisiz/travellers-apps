import type { Bite } from './bite';

/**
 * A member's timeline (GitHub issue #2385, epic #2384): one entry per Bite of
 * every account the member follows and receives Bites from, stored at
 * `/users/{uid}/timeline/{biteId}`.
 *
 * A read model kept by Firebase Functions triggers under the rule the new-Bite
 * push reads. Readable by the member alone; a client writes only `viewedAt`
 * on its own entries (GitHub issue #2470). Repeated
 * in `apps/bite-tribe-firebase/functions/src/functions/users/timeline.ts`,
 * because the Functions project cannot reach a library;
 * `timeline-parity.spec.ts` there keeps the two in step.
 */
export const TIMELINE_SUBCOLLECTION = 'timeline';

export interface TimelineEntry {
  biteId: string;
  authorUid: string;
  /** ISO 8601, the Bite's own `createdAt`. */
  createdAt?: string;
  /** Milliseconds, the Bite's own `createdAtTimestamp`. */
  createdAtTimestamp?: number;
  latitude?: number;
  longitude?: number;
  geohash?: string;
  city?: string;
  /**
   * ISO 8601, when the member opened this Bite's detail page (GitHub issue
   * #2470). The one field a client writes, on its own entries; the triggers
   * merge, so a rewrite keeps it.
   */
  viewedAt?: string;
}

/** The path of one member's entry for one Bite. */
export const timelineEntryPath = (uid: string, biteId: string): string =>
  `users/${uid}/${TIMELINE_SUBCOLLECTION}/${biteId}`;

/**
 * A timeline Bite as its readers get it: the Bite itself, and when the member
 * opened it, if they have (GitHub issue #2470).
 */
export interface TimelineBite {
  bite: Bite;
  viewedAt?: string;
}
