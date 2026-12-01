import { computed, inject, Injectable, resource, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { BiteTribeApiService } from 'bite-tribe/api';
import type { Bite, Like } from 'model';
import { haversineDistance, resourceFailed, resourceValue } from 'utils';
import { BiteTribeStoreService } from '../bite-tribe-store.service';
import { sortByCriteria } from '../bites/utils/sort-by-criteria';

const NO_BITES: Bite[] = [];

/**
 * The Bites of the people a member follows, for the Your tribe page and its
 * Bitemap (GitHub issue #2387, epic #2384).
 *
 * One root service, so the map shows the very list the page holds rather than
 * a second read of it. The list comes from the member's timeline, read whole;
 * distance comes from the position the home feed already holds, and the order
 * from the page's own sort chip, nearest first until the member picks another.
 *
 * The read is repeated on every visit to the page, so a follow or an unfollow
 * made elsewhere shows on return.
 */
@Injectable({ providedIn: 'root' })
export class YourTribeService {
  private readonly store = inject(BiteTribeStoreService);
  private readonly api = inject(BiteTribeApiService);

  private readonly userId = toSignal(this.store.userId$);
  private readonly position = toSignal(this.store.position$);
  private readonly likes = toSignal(this.store.likes$, {
    initialValue: [] as Like[],
  });
  private readonly exchangeRates = toSignal(this.store.exchangeRates$, {
    initialValue: {} as Record<string, number>,
  });
  private readonly blockedUserIds = toSignal(this.store.blockedUserIds$, {
    initialValue: [] as string[],
  });

  private readonly sortingState = signal('distance');
  readonly sorting = this.sortingState.asReadonly();

  private readonly timeline = resource({
    params: () => {
      const userId = this.userId();

      return userId ? { userId } : undefined;
    },
    loader: async () => {
      const bites = await this.api.timelineBites();

      this.seedLikes(bites);

      return bites;
    },
    defaultValue: NO_BITES,
  });

  /** Read guarded, so a failed read reports itself instead of throwing (#1232). */
  private readonly loaded = resourceValue(this.timeline, NO_BITES);

  readonly failed = resourceFailed(this.timeline);

  readonly isLoading = computed(() => this.timeline.isLoading());

  /**
   * The list as shown: without anyone blocked since it was read - `blockUser`
   * prunes the timeline itself, but not before the screen is back - with the
   * member's likes and their distance, in the chosen order.
   */
  readonly bites = computed((): Bite[] => {
    const blocked = new Set(this.blockedUserIds());
    const likes = this.likes();
    const position = this.position();

    const bites = this.loaded()
      .filter((bite) => !bite.userId || !blocked.has(bite.userId))
      .map((bite) => ({
        ...bite,
        likes: likes.filter((like) => like.biteId === bite.id),
        distance: haversineDistance(
          bite.position?.latitude,
          bite.position?.longitude,
          position?.latitude,
          position?.longitude,
          'km',
        ),
      }));

    return sortByCriteria(bites, this.sorting(), this.exchangeRates());
  });

  /** Settled, readable and holding nothing: the member's tribe is empty. */
  readonly isEmpty = computed(
    () =>
      !!this.userId() &&
      !this.isLoading() &&
      !this.failed() &&
      this.bites().length === 0,
  );

  setSorting(sorting: string): void {
    this.sortingState.set(sorting);
  }

  /** Reads the timeline again; the first read starts on its own. */
  reload(): void {
    this.timeline.reload();
  }

  /** Likes are read per list rather than with the Bites, as on the feed. */
  private seedLikes(bites: Bite[]): void {
    const userId = this.userId();

    if (!userId || bites.length === 0) {
      return;
    }

    void this.api
      .loadLikesForBites(bites, userId)
      .then((likes) => this.store.notifyLikesLoaded(likes))
      .catch(() => undefined);
  }
}
