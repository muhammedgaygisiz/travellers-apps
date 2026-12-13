import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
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

/**
 * The tribe slot on home (GitHub issue #2388, epic #2384): what the people a
 * member follows have eaten, in the place the follow suggestions card held.
 *
 * Presentational: the state comes in decided (`decideTribeSlot` in `model`)
 * and every action goes out. The four states:
 *
 * 1. `rail` - a horizontal rail of the tribe's unopened Bites of the last 24
 *    hours, newest first, each photo ringed by the time it has left and the
 *    youngest marked `New` (issue #2470), ending with a card offering people
 *    to follow when it holds fewer than three;
 * 2. `nearby` - one line with the count of nearby Bites and a few faces;
 * 3. `far` - one line naming the most recent Bite's author, place and age;
 *    both lines open the Your tribe page from anywhere on them;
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
  /** Whether an empty answer says so, for the list the rail opened (#2473). */
  suggestionsShowEmpty = input(false);

  readonly seeAll = output<void>();
  readonly biteClick = output<Bite>();
  /** The rail's closing card: the member wants people to follow. */
  readonly findPeople = output<void>();

  readonly follow = output<FollowSuggestion>();
  readonly suggestionsShown = output<number>();
  readonly suggestionsDismiss = output<void>();
  readonly openProfile = output<string>();
  readonly searchPeople = output<void>();

  protected readonly fewBites = TRIBE_RAIL_FEW_BITES;
  protected readonly erroredImages = signal<ReadonlySet<string>>(new Set());

  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly radius = computed(() =>
    formatDistance(TRIBE_NEARBY_RADIUS_IN_M, this.lang()),
  );

  protected distance(meters: number): string {
    return formatDistance(meters, this.lang());
  }

  /** How long ago a rail Bite was posted: "5 hours ago". */
  protected ageAgo(ageMs: number): string {
    return formatRelativeAge(-ageMs, 0, this.lang());
  }

  /**
   * The ring's visible length, out of the `pathLength` of 100 its rect
   * declares: the share of the 24 hours the Bite has left.
   */
  protected ringDash(timeLeft: number): string {
    const left = Math.round(Math.min(1, Math.max(0, timeLeft)) * 1000) / 10;

    return `${left} 100`;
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
