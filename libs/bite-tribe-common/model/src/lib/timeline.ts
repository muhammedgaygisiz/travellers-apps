/**
 * A member's timeline (GitHub issue #2385, epic #2384): one entry per Bite of
 * every account the member follows and receives Bites from, stored at
 * `/users/{uid}/timeline/{biteId}`.
 *
 * A read model kept by Firebase Functions triggers under the rule the new-Bite
 * push reads. Readable by the member alone and written by no client. Repeated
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
}

/** The path of one member's entry for one Bite. */
export const timelineEntryPath = (uid: string, biteId: string): string =>
  `users/${uid}/${TIMELINE_SUBCOLLECTION}/${biteId}`;
