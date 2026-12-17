import { DOCUMENT } from '@angular/common';
import {
  computed,
  DestroyRef,
  effect,
  inject,
  Injectable,
  signal,
  untracked,
} from '@angular/core';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import {
  BiteTribeApiService,
  loadVisibleProfile,
  visibleTaggedUsers,
} from 'bite-tribe/api';
import { BiteTribeStoreService } from 'bite-tribe/store';
import {
  isYearRecapOpen,
  YEAR_RECAP_PEOPLE,
  yearRecapCard,
  yearRecapPeople,
  yearRecapSlides,
  type Bite,
  type PublicUser,
  type YearRecapCard,
  type YearRecapSlide,
  type YearRecapTotals,
} from 'model';
import {
  AnalyticsEvent,
  AnalyticsService,
  type YearRecapSharedParams,
} from 'ta-firestore';

export const YEAR_RECAP_TOTALS = 'meta/yearRecap';

/** How often an open app asks whether the recap has opened or closed. */
const CLOCK_TICK_MS = 60 * 1000;

const TOTALS_FIELDS = [
  'year',
  'opensAtTimestamp',
  'closesAtTimestamp',
  'biteCount',
  'countryCount',
  'cityCount',
  'updatedAtTimestamp',
] as const satisfies readonly (keyof YearRecapTotals)[];

/** The document as the app may use it: backend-written, but untyped. */
export const toYearRecapTotals = (
  data: Record<string, unknown> | null | undefined,
): YearRecapTotals | undefined =>
  data && TOTALS_FIELDS.every((field) => Number.isFinite(data[field]))
    ? (data as unknown as YearRecapTotals)
    : undefined;

/** One recap as it was when it was opened; nothing in it changes while it plays. */
export interface YearRecap {
  totals: YearRecapTotals;
  slides: YearRecapSlide[];
  /** The profiles of the people on the table slide. */
  people: PublicUser[];
}

interface OwnBites {
  userId: string;
  bites: Bite[];
}

/**
 * The year-end recap (GitHub issue #2538, epic #2536): the home page's card,
 * and the recap itself.
 *
 * The backend's `/meta/yearRecap` alone says whether a recap is open and of
 * which year, so neither needs an app update. The home page asks for it on
 * every visit; the member's own Bites, which cost one read each, are read for
 * the card only while a recap is open, and again only when the profile's Bite
 * count has changed.
 */
@Injectable({ providedIn: 'root' })
export class YearRecapDataAccessService {
  private readonly store = inject(BiteTribeStoreService);
  private readonly api = inject(BiteTribeApiService);
  private readonly analytics = inject(AnalyticsService);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  private readonly userId = this.store.userId;
  private readonly profile = this.store.publicUser;
  private readonly blockedUserIds = this.store.blockedUserIds;

  private readonly now = signal(Date.now());
  private readonly totals = signal<YearRecapTotals | undefined>(undefined);
  private readonly ownBites = signal<OwnBites | undefined>(undefined);
  private readonly totalsAnswered = signal(false);
  private readonly ownBitesFailed = signal(false);

  /** The Bites last asked for, by account and Bite count. */
  private ownBitesKey = '';
  private clockStarted = false;

  private readonly isOpen = computed(() => {
    const totals = this.totals();

    return !!totals && isYearRecapOpen(totals, this.now());
  });

  /**
   * What the home page's card shows, or nothing while no recap is open or the
   * member's Bites are not read yet. Another account's Bites never count.
   */
  readonly card = computed((): YearRecapCard | undefined => {
    const totals = this.totals();
    const own = this.ownBites();

    return totals && this.isOpen() && own && own.userId === this.userId()
      ? yearRecapCard(own.bites, totals.year)
      : undefined;
  });

  /**
   * Whether {@link card} has its answer, a card or none, so home can wait for
   * it (issue #2545). A failed read is an answer too.
   */
  readonly cardSettled = computed(
    () =>
      this.totalsAnswered() &&
      (!this.isOpen() ||
        this.ownBitesFailed() ||
        this.ownBites()?.userId === this.userId()),
  );

  private readonly readOwnBitesForCard = effect(() => {
    const userId = this.userId();
    const profile = this.profile();

    if (!this.totals() || !this.isOpen() || !userId || !profile) {
      return;
    }

    const key = `${userId}|${profile.biteCount ?? 0}`;

    if (key !== this.ownBitesKey) {
      this.ownBitesKey = key;
      untracked(() => void this.readOwnBites(userId));
    }
  });

  /**
   * Asks whether a recap is open, for the home page's card. A failed read
   * leaves what was known before.
   */
  async refreshCard(): Promise<void> {
    this.startClock();

    if (!untracked(this.userId)) {
      return;
    }

    try {
      this.totals.set(await this.readTotals());
    } catch (error) {
      console.warn('Could not read whether the year recap is open:', error);
    } finally {
      this.totalsAnswered.set(true);
    }
  }

  /**
   * The recap as of now, or nothing while none is open. Reads the member's
   * Bites every time, so a Bite posted a moment ago counts. Rejects when the
   * totals or the Bites could not be read.
   */
  async loadRecap(): Promise<YearRecap | undefined> {
    const userId = untracked(this.userId);
    const totals = await this.readTotals();

    this.now.set(Date.now());
    this.totals.set(totals);

    if (!userId || !totals || !isYearRecapOpen(totals, Date.now())) {
      return undefined;
    }

    const bites = await this.api.bitesByUser(userId);

    this.ownBites.set({ userId, bites });

    const people = await this.visiblePeople(bites, totals.year);

    return {
      totals,
      slides: yearRecapSlides(
        bites,
        totals.year,
        new Set(people.map((person) => person.userId)),
      ),
      people,
    };
  }

  trackOpened(slideCount: number): void {
    this.analytics.logEvent(AnalyticsEvent.YearRecapOpened, {
      slide_count: slideCount,
    });
  }

  trackFinished(): void {
    this.analytics.logEvent(AnalyticsEvent.YearRecapFinished);
  }

  /** An image of a slide left the app; not that it was posted anywhere. */
  trackShared(
    slide: YearRecapSharedParams['slide'],
    target: YearRecapSharedParams['target'],
  ): void {
    this.analytics.logEvent(AnalyticsEvent.YearRecapShared, { slide, target });
  }

  private async readTotals(): Promise<YearRecapTotals | undefined> {
    const { snapshot } = await FirebaseFirestore.getDocument({
      reference: YEAR_RECAP_TOTALS,
    });

    return toYearRecapTotals(snapshot?.data);
  }

  private async readOwnBites(userId: string): Promise<void> {
    this.ownBitesFailed.set(false);

    try {
      const bites = await this.api.bitesByUser(userId);

      // The account may have changed while the Bites were on their way.
      if (untracked(this.userId) === userId) {
        this.ownBites.set({ userId, bites });
      }
    } catch (error) {
      // Asked for again on the next visit to the home page.
      this.ownBitesKey = '';
      this.ownBitesFailed.set(true);
      console.warn('Could not read the Bites for the year recap card:', error);
    }
  }

  /**
   * The people tagged most often whom the member may still see, by the Bite
   * details page's own rule. Read a few at a time, because most members need
   * no more than the first three profiles.
   */
  private async visiblePeople(
    bites: readonly Bite[],
    year: number,
  ): Promise<PublicUser[]> {
    const tagged = yearRecapPeople(bites, year);
    const visible: PublicUser[] = [];

    for (
      let start = 0;
      start < tagged.length && visible.length < YEAR_RECAP_PEOPLE;
      start += YEAR_RECAP_PEOPLE
    ) {
      const profiles = await Promise.all(
        tagged
          .slice(start, start + YEAR_RECAP_PEOPLE)
          // One profile that cannot be read costs that person, not the recap.
          .map(({ userId }) =>
            loadVisibleProfile(userId).catch(() => undefined),
          ),
      );

      visible.push(
        ...visibleTaggedUsers(
          profiles.filter((user): user is PublicUser => !!user?.displayName),
          untracked(this.blockedUserIds),
        ),
      );
    }

    return visible;
  }

  /**
   * Keeps the card in step with the opening and closing moments while the app
   * stays open, and asks the backend again when the app comes back.
   */
  private startClock(): void {
    if (this.clockStarted) {
      return;
    }

    this.clockStarted = true;

    const interval = setInterval(() => this.now.set(Date.now()), CLOCK_TICK_MS);
    const onVisible = (): void => {
      if (this.document.visibilityState !== 'hidden') {
        this.now.set(Date.now());
        void this.refreshCard();
      }
    };

    this.document.addEventListener('visibilitychange', onVisible);
    this.destroyRef.onDestroy(() => {
      clearInterval(interval);
      this.document.removeEventListener('visibilitychange', onVisible);
    });
  }
}
