import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { IonBadge, IonButton, IonIcon } from '@ionic/angular/standalone';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { GetImagePipe } from 'bite-tribe-common/bite';
import { FollowSuggestionsComponent } from 'bite-tribe/follow-suggestions-ui';
import {
  biteCreatedAtMs,
  TRIBE_NEARBY_RADIUS_IN_M,
  TRIBE_RAIL_FEW_BITES,
  type Bite,
  type FollowSuggestion,
  type TribeSlot,
} from 'model';
import { formatDistance, formatRelativeAge } from './tribe-slot-format';

/** How much of the rail must be on screen, and for how long, to count as seen. */
const SEEN_THRESHOLD = 0.5;
const SEEN_AFTER_MS = 1000;

/**
 * The tribe slot on home (GitHub issue #2388, epic #2384): what the people a
 * member follows have eaten, in the place the follow suggestions card held.
 *
 * Presentational: the state comes in decided (`decideTribeSlot` in `model`)
 * and every action goes out. The four states:
 *
 * 1. `rail` - a horizontal rail of nearby Bites headed by how many are new,
 *    ending with a card offering people to follow when it holds fewer than
 *    three;
 * 2. `nearby` - one line with the count of nearby Bites and a few faces;
 * 3. `far` - one line naming the most recent Bite's author, place and age;
 * 4. `empty` - the follow suggestions card alone, exactly as before the slot.
 *
 * The follow suggestions under states 1 to 3 are whatever the host passes:
 * nothing until the member asks for them from the rail's closing card.
 */
@Component({
  selector: 'bt-tribe-slot',
  templateUrl: './tribe-slot.component.html',
  styleUrl: './tribe-slot.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IonBadge,
    IonButton,
    IonIcon,
    TranslocoPipe,
    GetImagePipe,
    FollowSuggestionsComponent,
  ],
})
export class TribeSlotComponent {
  private readonly transloco = inject(TranslocoService);

  slot = input.required<TribeSlot>();

  suggestions = input<FollowSuggestion[]>([]);
  suggestionsPending = input<ReadonlySet<string>>(new Set());
  suggestionsLoading = input(false);
  suggestionsDismissible = input(true);

  readonly seeAll = output<void>();
  readonly biteClick = output<Bite>();
  /** The rail's closing card: the member wants people to follow. */
  readonly findPeople = output<void>();
  /** The rail has been at least half on screen for a second. */
  readonly railSeen = output<void>();

  readonly follow = output<FollowSuggestion>();
  readonly suggestionsShown = output<number>();
  readonly suggestionsDismiss = output<void>();
  readonly openProfile = output<string>();

  protected readonly fewBites = TRIBE_RAIL_FEW_BITES;
  protected readonly erroredImages = signal<ReadonlySet<string>>(new Set());

  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly radius = computed(() =>
    formatDistance(TRIBE_NEARBY_RADIUS_IN_M, this.lang()),
  );

  private readonly rail = viewChild<ElementRef<HTMLElement>>('rail');

  constructor() {
    effect((onCleanup) => {
      const element = this.rail()?.nativeElement;

      if (!element || typeof IntersectionObserver === 'undefined') {
        return;
      }

      let timer: ReturnType<typeof setTimeout> | undefined;
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (
            entry?.isIntersecting &&
            entry.intersectionRatio >= SEEN_THRESHOLD
          ) {
            timer ??= setTimeout(() => {
              observer.disconnect();
              this.railSeen.emit();
            }, SEEN_AFTER_MS);
            return;
          }

          clearTimeout(timer);
          timer = undefined;
        },
        { threshold: SEEN_THRESHOLD },
      );

      observer.observe(element);

      onCleanup(() => {
        clearTimeout(timer);
        observer.disconnect();
      });
    });
  }

  protected distance(meters: number): string {
    return formatDistance(meters, this.lang());
  }

  protected age(bite: Bite): string {
    const createdAt = biteCreatedAtMs(bite);

    return createdAt === undefined
      ? ''
      : formatRelativeAge(createdAt, Date.now(), this.lang());
  }

  /** The `-one` key for exactly one, as the leaderboard does (issue #2094). */
  protected countKey(key: string, count: number): string {
    return count === 1 ? `${key}-one` : key;
  }

  protected onImageError(id: string): void {
    this.erroredImages.update((ids) => new Set(ids).add(id));
  }
}
