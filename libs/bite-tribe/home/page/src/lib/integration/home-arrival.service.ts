import {
  computed,
  effect,
  inject,
  Injectable,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { FollowSuggestionsService } from 'bite-tribe/follow-suggestions-data-access';
import { HomeDataAccessService } from 'bite-tribe/home-data-access';
import { TribeSlotService } from 'bite-tribe/store';
import { YearRecapDataAccessService } from 'bite-tribe/year-recap-data-access';

/** How long a feed that is ready waits for what stands above it. */
export const HOME_ARRIVAL_LIMIT_MS = 2000;

interface Admitted {
  slot: boolean;
  card: boolean;
}

/**
 * Lets the recap card, the tribe slot and the Bites arrive on home together
 * (issue #2545). They load separately, and one that came late pushed the
 * Bites down while the member was about to tap one.
 *
 * The first home load waits until the card and the slot have their answer, at
 * most {@link HOME_ARRIVAL_LIMIT_MS} after the feed is ready. What is not
 * there by then stays away until the next moment nobody is about to tap:
 * the next visit to home, or a pull to refresh.
 */
@Injectable({ providedIn: 'root' })
export class HomeArrivalService {
  private readonly dataAccess = inject(HomeDataAccessService);
  private readonly slotService = inject(TribeSlotService);
  private readonly yearRecap = inject(YearRecapDataAccessService);
  private readonly followSuggestions = inject(FollowSuggestionsService);

  /** Other pages share home's services, so nothing waits before home opens. */
  private readonly started = signal(false);

  /** What may show, or nothing while home still waits. Per account. */
  private readonly admitted = linkedSignal<
    string | undefined,
    Admitted | undefined
  >({
    source: () => this.dataAccess.userId(),
    computation: () => undefined,
  });

  /** Whether the first home load still holds the feed back. */
  readonly waiting = computed(() => this.started() && !this.admitted());

  readonly tribeSlot = computed(() =>
    this.admitted()?.slot ? this.slotService.slot() : undefined,
  );

  readonly yearRecapCard = computed(() =>
    this.admitted()?.card ? this.yearRecap.card() : undefined,
  );

  private readonly settled = computed(() => {
    const slot = this.slotService.slot();

    return (
      !!slot &&
      this.yearRecap.cardSettled() &&
      // The empty slot is the suggestions card, so it waits for those too.
      !(slot.state === 'empty' && this.followSuggestions.isLoading())
    );
  });

  private readonly feedReady = computed(
    () =>
      this.dataAccess.sortedHomeBites().length > 0 ||
      !this.dataAccess.isBitesLoading(),
  );

  private readonly release = effect((onCleanup) => {
    if (!this.waiting()) {
      return;
    }

    if (this.settled()) {
      untracked(() => this.admit());
      return;
    }

    if (this.feedReady()) {
      const limit = setTimeout(() => this.admit(), HOME_ARRIVAL_LIMIT_MS);

      onCleanup(() => clearTimeout(limit));
    }
  });

  /** Home is open for the first time; later calls change nothing. */
  start(): void {
    this.started.set(true);
  }

  /** Lets in what has arrived since; changes nothing while home waits. */
  admitLate(): void {
    if (this.admitted()) {
      this.admit();
    }
  }

  private admit(): void {
    const before = this.admitted();

    this.admitted.set({
      slot: !!before?.slot || !!this.slotService.slot(),
      card: !!before?.card || !!this.yearRecap.card(),
    });
  }
}
