import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { Bite, isBiteVisibleTo, TIMELINE_SUBCOLLECTION } from 'model';
import type { TimelineEntry } from 'model';
import { USERS_COLLECTION } from '../../utils/user-collection-key';
import { loadBiteById } from './load-bite-by-id';
import { isStoredBite } from './load-bites-by-bucketlist';

/**
 * The Bites of one member's timeline that they may see: the Your tribe page
 * (GitHub issue #2387).
 *
 * The timeline (`/users/{uid}/timeline`, issue #2385) names the Bites; each is
 * read from `/bites`, because the entry carries only what the triggers need to
 * place it. Two kinds of entry are dropped on the way:
 *
 * - one whose Bite is gone, or no longer listable, in the moment before the
 *   trigger that removes the entry lands;
 * - one whose author the member no longer follows, in the moment before
 *   `pruneTimelineOnUnfollow` lands, so an unfollow shows at once.
 *
 * The result is unordered; the caller sorts it by its own chip.
 *
 * Both collections are read in full. The rules let the member alone read
 * either, and a refusal is thrown, not swallowed, so the page can say it
 * failed rather than claim the member follows nobody.
 */
export const loadTimelineBites = async (uid: string): Promise<Bite[]> => {
  const [timeline, following] = await Promise.all([
    FirebaseFirestore.getCollection({
      reference: `${USERS_COLLECTION}/${uid}/${TIMELINE_SUBCOLLECTION}`,
    }),
    FirebaseFirestore.getCollection({
      reference: `${USERS_COLLECTION}/${uid}/following`,
    }),
  ]);

  const followed = new Set(
    following.snapshots.map(
      (snapshot) =>
        (snapshot.data as { followedUid?: string } | null)?.followedUid ??
        snapshot.id,
    ),
  );

  const biteIds = timeline.snapshots
    .map((snapshot) => ({
      ...(snapshot.data as Partial<TimelineEntry> | null),
      biteId: snapshot.id,
    }))
    .filter(({ authorUid }) => !!authorUid && followed.has(authorUid))
    .map(({ biteId }) => biteId);

  if (biteIds.length === 0) {
    return [];
  }

  const bites = await Promise.all(biteIds.map((id) => loadBiteById(id)));

  return bites.filter(
    (bite): bite is Bite => isStoredBite(bite) && isBiteVisibleTo(bite, uid),
  );
};
