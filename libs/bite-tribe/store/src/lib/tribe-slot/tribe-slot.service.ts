import {
  computed,
  effect,
  inject,
  Injectable,
  resource,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { BiteTribeApiService, ProfileApiService } from 'bite-tribe/api';
import {
  decideTribeSlot,
  tribeSlotAuthorIds,
  type Bite,
  type TribeSlot,
  type TribeSlotAuthor,
  type TribeSlotState,
} from 'model';
import { AnalyticsEvent, AnalyticsService } from 'ta-firestore';
import { resourceFailed, resourceValue } from 'utils';
import { BiteTribeStoreService } from '../bite-tribe-store.service';

/** One home load: the timeline as read, and the seen marker as it stood. */
interface TribeSlotLoad {
  bites: Bite[];
  seenAt?: string;
  /** When the timeline was read; what the seen marker is set to. */
  readAt: string;
  /** The profile's `followingCount` when the timeline was read. */
  followingCount?: number;
}

/**
 * The tribe slot on home (GitHub issue #2388, epic #2384): which of its four
 * states it is in, the authors it names, and the seen marker behind `New`.
 *
 * A home load reads the member's timeline once, together with the
 * `tribeSeenAt` their profile held at that moment, so the `New` marks of a
 * load stay put after the rail writes a newer marker; the next load, a pull
 * to refresh or a fresh start, picks it up. The position is the one the home
 * feed already holds; the slot never asks for one.
 *
 * Kept apart from `YourTribeService`: that page re-reads on every visit and
 * sorts by its own chip, while the slot reads once per home load.
 */
@Injectable({ providedIn: 'root' })
export class TribeSlotService {
  private readonly store = inject(BiteTribeStoreService);
  private readonly api = inject(BiteTribeApiService);
  private readonly profileApi = inject(ProfileApiService);
  private readonly analytics = inject(AnalyticsService);

  private readonly userId = toSignal(this.store.userId$);
  private readonly profile = toSignal(this.store.publicUser$);
  private readonly position = toSignal(this.store.position$);
  private readonly blockedUserIds = toSignal(this.store.blockedUserIds$, {
    initialValue: [] as string[],
  });

  /**
   * Only turns true, so a profile written by the rail's own marker does not
   * count as a reason to read the timeline again.
   */
  private readonly profileReady = computed(() => !!this.profile());

  /** Nothing is read until home asks: other pages share its services. */
  private readonly requested = signal(false);

  private readonly timeline = resource({
    params: () => {
      const userId = this.userId();

      return this.requested() && userId && this.profileReady()
        ? { userId }
        : undefined;
    },
    loader: async (): Promise<TribeSlotLoad> => {
      // `params` waits for the profile, so it is always there by now.
      const { tribeSeenAt: seenAt, followingCount } = {
        ...untracked(this.profile),
      };
      const readAt = new Date().toISOString();
      const bites = await this.api.timelineBites();

      return { bites, seenAt, readAt, followingCount };
    },
  });

  private readonly loaded = resourceValue(this.timeline);
  private readonly failed = resourceFailed(this.timeline);

  /** The authors read so far, by uid, kept across loads. */
  private readonly authorCache = signal<ReadonlyMap<string, TribeSlotAuthor>>(
    new Map(),
  );

  private readonly visibleBites = computed((): Bite[] => {
    const blocked = new Set(this.blockedUserIds());

    return (this.loaded()?.bites ?? []).filter(
      (bite) => !bite.userId || !blocked.has(bite.userId),
    );
  });

  /** The state without names, which says whose names to read. */
  private readonly decision = computed((): TribeSlot | undefined => {
    const load = this.loaded();

    if (!load) {
      return undefined;
    }

    return decideTribeSlot({
      bites: this.visibleBites(),
      position: this.position(),
      seenAt: load.seenAt,
    });
  });

  private readonly missingAuthorIds = computed((): string => {
    const decision = this.decision();
    const cache = this.authorCache();

    return decision
      ? tribeSlotAuthorIds(decision)
          .filter((userId) => !!userId && !cache.has(userId))
          .join(',')
      : '';
  });

  private readonly authors = resource({
    params: () => {
      const ids = this.missingAuthorIds();

      return ids ? { ids } : undefined;
    },
    loader: async ({ params }) => {
      const ids = params.ids.split(',');
      const users = await Promise.all(
        ids.map((userId) =>
          this.profileApi.getUserById(userId).catch(() => undefined),
        ),
      );

      this.authorCache.update((cache) => {
        const next = new Map(cache);

        ids.forEach((userId, index) => {
          const user = users[index];

          next.set(userId, {
            userId,
            displayName: user?.displayName || undefined,
            photoUrl: user?.photoUrl || undefined,
          });
        });

        return next;
      });
    },
  });

  /**
   * What the slot shows, or nothing while the timeline loads or the authors
   * it names are still being read: a rail without names that then gained
   * them would jump. A timeline that could not be read shows the follow
   * suggestions card, as home did before the slot.
   */
  readonly slot = computed((): TribeSlot | undefined => {
    if (this.failed()) {
      return { state: 'empty' };
    }

    const load = this.loaded();

    if (!load || this.missingAuthorIds() || this.authors.isLoading()) {
      return undefined;
    }

    return decideTribeSlot({
      bites: this.visibleBites(),
      position: this.position(),
      seenAt: load.seenAt,
      authors: this.authorCache(),
    });
  });

  private shownStates = new Set<TribeSlotState>();
  private seenWritten = false;

  /**
   * A follow or an unfollow is a new home load for the slot (epic #2384):
   * once the profile's `followingCount` - written by a trigger seconds after
   * the edge - differs from the one the load read with, the timeline is read
   * again, so an unfollowed author's Bites leave the slot without waiting for
   * a pull to refresh. The read itself drops an author no longer followed.
   */
  private readonly reloadOnFollowChange = effect(() => {
    const load = this.loaded();
    const followingCount = this.profile()?.followingCount;

    if (
      load &&
      followingCount !== undefined &&
      followingCount !== load.followingCount
    ) {
      untracked(() => this.reload());
    }
  });

  /** Starts the first home load; later calls change nothing. */
  request(): void {
    this.requested.set(true);
  }

  /** Reads the timeline and the seen marker again: a new home load. */
  reload(): void {
    this.shownStates = new Set();
    this.seenWritten = false;
    this.timeline.reload();
  }

  /** `tribe_slot_shown`, once per state a home load settles on. */
  trackShown(state: TribeSlotState): void {
    if (this.shownStates.has(state)) {
      return;
    }

    this.shownStates.add(state);
    this.analytics.logEvent(AnalyticsEvent.TribeSlotShown, { state });
  }

  trackSeeAll(state: Exclude<TribeSlotState, 'empty'>): void {
    this.analytics.logEvent(AnalyticsEvent.TribeSlotSeeAll, { state });
  }

  /**
   * The rail has been on screen: Bites read in this load are no longer new
   * from the next one. Written once per load, and set to when the timeline
   * was read rather than to now, so a Bite posted since is still new next
   * time. A failed write only means the marks come back.
   */
  async markRailSeen(): Promise<void> {
    const load = this.loaded();

    if (this.seenWritten || !load || this.slot()?.state !== 'rail') {
      return;
    }

    this.seenWritten = true;

    try {
      await this.profileApi.markTribeSeen(load.readAt);
    } catch (error) {
      this.seenWritten = false;
      console.warn('Failed to save the tribe seen marker:', error);
    }
  }
}
