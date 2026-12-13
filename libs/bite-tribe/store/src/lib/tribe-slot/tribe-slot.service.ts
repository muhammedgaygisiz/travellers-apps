import {
  computed,
  DestroyRef,
  effect,
  inject,
  Injectable,
  resource,
  signal,
  untracked,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { BiteTribeApiService, ProfileApiService } from 'bite-tribe/api';
import {
  decideTribeSlot,
  tribeSlotAuthorIds,
  type TimelineBite,
  type TribeSlot,
  type TribeSlotAuthor,
  type TribeSlotState,
} from 'model';
import { AnalyticsEvent, AnalyticsService } from 'ta-firestore';
import { resourceFailed, resourceValue } from 'utils';
import { BiteTribeStoreService } from '../bite-tribe-store.service';

/** How often the rail's age rings and `New` badges are worked out again. */
const CLOCK_TICK_MS = 60 * 1000;

/** One home load: the timeline as read, with what the member had opened. */
interface TribeSlotLoad {
  bites: TimelineBite[];
  /** The profile's `followingCount` when the timeline was read. */
  followingCount?: number;
}

/**
 * The tribe slot on home (GitHub issue #2388, epic #2384): which of its four
 * states it is in, the authors it names, and which Bites the member opened.
 *
 * A home load reads the member's timeline once, each entry with the
 * `viewedAt` it carries. The rail is the unopened Bites of the last 24 hours
 * (GitHub issue #2470), so the time is a signal of its own, ticking every
 * minute and when the app becomes visible again, and opening a Bite's detail
 * page drops it from the rail at once through {@link markViewed}, before its
 * `viewedAt` is even written. The position is the one the home feed already
 * holds; the slot never asks for one.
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
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  private readonly userId = toSignal(this.store.userId$);
  private readonly profile = toSignal(this.store.publicUser$);
  private readonly position = toSignal(this.store.position$);
  private readonly blockedUserIds = toSignal(this.store.blockedUserIds$, {
    initialValue: [] as string[],
  });

  /**
   * Only turns true, so a later profile write does not count as a reason to
   * read the timeline again.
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
      const followingCount = untracked(this.profile)?.followingCount;
      const bites = await this.api.timeline();

      return { bites, followingCount };
    },
  });

  private readonly loaded = resourceValue(this.timeline);
  private readonly failed = resourceFailed(this.timeline);

  /** The authors read so far, by uid, kept across loads. */
  private readonly authorCache = signal<ReadonlyMap<string, TribeSlotAuthor>>(
    new Map(),
  );

  /** The time the rail is decided at; see {@link startClock}. */
  private readonly now = signal(Date.now());

  /** Bites opened since the load, so the rail drops them before the write. */
  private readonly viewedIds = signal<ReadonlySet<string>>(new Set());

  /** Bites opened before the timeline was read, marked once it is. */
  private readonly pendingViews = new Set<string>();

  private clockStarted = false;

  private readonly visibleBites = computed((): TimelineBite[] => {
    const blocked = new Set(this.blockedUserIds());

    return (this.loaded()?.bites ?? []).filter(
      ({ bite }) => !bite.userId || !blocked.has(bite.userId),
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
      now: this.now(),
      viewedIds: this.viewedIds(),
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
      now: this.now(),
      viewedIds: this.viewedIds(),
      authors: this.authorCache(),
    });
  });

  private shownStates = new Set<TribeSlotState>();

  /** A Bite opened before the timeline was read is marked once it is. */
  private readonly flushPendingViews = effect(() => {
    if (!this.loaded() || this.pendingViews.size === 0) {
      return;
    }

    const pending = [...this.pendingViews];

    this.pendingViews.clear();
    untracked(() => pending.forEach((biteId) => this.markViewed(biteId)));
  });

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
    this.startClock();
  }

  /** Reads the timeline again: a new home load. */
  reload(): void {
    this.shownStates = new Set();
    this.now.set(Date.now());
    this.timeline.reload();
  }

  /**
   * The member opened a Bite's detail page (GitHub issue #2470). A timeline
   * Bite not yet opened leaves the rail at once and gets its `viewedAt`; any
   * other Bite changes nothing. Before the timeline is read, the Bite waits
   * until it is. A failed write only means the Bite is back on the next load.
   */
  markViewed(biteId: string): void {
    if (this.viewedIds().has(biteId)) {
      return;
    }

    const load = this.loaded();

    if (!load) {
      this.pendingViews.add(biteId);
      return;
    }

    const entry = load.bites.find(({ bite }) => bite.id === biteId);

    if (!entry || entry.viewedAt) {
      return;
    }

    this.viewedIds.update((ids) => new Set(ids).add(biteId));
    this.api
      .markTimelineBiteViewed(biteId, new Date().toISOString())
      .catch((error: unknown) =>
        console.warn('Failed to mark the tribe Bite opened:', error),
      );
  }

  /**
   * Keeps {@link now} current for the rail's age rings and `New` badges: a
   * tick every minute while the page is visible, and one as soon as it is
   * visible again, which is when the app returns to the foreground.
   */
  private startClock(): void {
    if (this.clockStarted) {
      return;
    }

    this.clockStarted = true;

    const tick = (): void => {
      if (this.document.visibilityState !== 'hidden') {
        this.now.set(Date.now());
      }
    };
    const interval = setInterval(tick, CLOCK_TICK_MS);

    this.document.addEventListener('visibilitychange', tick);
    this.destroyRef.onDestroy(() => {
      clearInterval(interval);
      this.document.removeEventListener('visibilitychange', tick);
    });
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
}
