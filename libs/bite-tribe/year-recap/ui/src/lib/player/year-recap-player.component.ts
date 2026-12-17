import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { IonIcon } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { PublicUser, YearRecapSlide, YearRecapTotals } from 'model';
import { YearRecapSlideComponent } from '../slide/year-recap-slide.component';
import { yearRecapSlideColours } from '../slide/year-recap-slide-style';
import { isRtl } from '../slide/year-recap-text';
import {
  isShareableSlide,
  type ShareableYearRecapSlide,
} from '../share/year-recap-image';

/** A press longer than this held the slide; it was no tap. */
export const YEAR_RECAP_TAP_MS = 350;

interface Bar {
  key: string;
  state: 'done' | 'current' | 'ahead';
}

/**
 * Plays the year-end recap like a story (GitHub issue #2538).
 *
 * The timer is the current bar's own CSS animation: its end moves on to the
 * next slide, and pausing the animation stops the time where it is. With
 * `prefers-reduced-motion: reduce` the bar has no animation, so it never ends
 * and the member moves on by hand.
 *
 * The two tap areas are buttons of their own, so a screen reader and a
 * keyboard have the same way through, and they follow the reading direction.
 */
@Component({
  selector: 'bt-year-recap-player',
  templateUrl: './year-recap-player.component.html',
  styleUrl: './year-recap-player.component.scss',
  imports: [IonIcon, TranslocoPipe, YearRecapSlideComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class YearRecapPlayerComponent {
  readonly slides = input.required<YearRecapSlide[]>();
  readonly totals = input.required<YearRecapTotals>();
  readonly people = input<PublicUser[]>([]);
  readonly startAt = input(0);
  /** False while the page is not the one on screen. */
  readonly active = input(true);

  readonly closed = output<void>();
  /** The last slide came on screen; once. */
  readonly finished = output<void>();
  /** The member wants an image of this slide. */
  readonly shared = output<ShareableYearRecapSlide>();

  private readonly transloco = inject(TranslocoService);

  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  /** Set here, because the app itself sets no direction for any language. */
  protected readonly direction = computed(() =>
    isRtl(this.lang()) ? 'rtl' : 'ltr',
  );

  protected readonly index = linkedSignal(() => this.startAt());
  protected readonly paused = signal(false);
  private readonly held = signal(false);
  private readonly inBackground = signal(false);

  /** Counts every start of a slide, so that starting it again refills its bar. */
  private readonly starts = signal(0);

  private pressedAt: number | undefined;

  protected readonly current = computed(() => this.slides()[this.index()]);

  /** The slide on screen, unless it may not leave the app. */
  protected readonly shareable = computed(() => {
    const slide = this.current();

    return isShareableSlide(slide) ? slide : undefined;
  });

  protected readonly isLast = computed(
    () => this.index() >= this.slides().length - 1,
  );

  protected readonly running = computed(
    () =>
      this.active() && !this.paused() && !this.held() && !this.inBackground(),
  );

  protected readonly colours = computed(() =>
    yearRecapSlideColours(this.current().kind),
  );

  protected readonly bars = computed((): Bar[] => {
    const index = this.index();
    const starts = this.starts();

    return this.slides().map((slide, position) => ({
      key: position === index ? `${slide.kind}-${starts}` : slide.kind,
      state:
        position === index ? 'current' : position < index ? 'done' : 'ahead',
    }));
  });

  private hasFinished = false;

  private readonly reportFinished = effect(() => {
    if (this.isLast() && !this.hasFinished) {
      this.hasFinished = true;
      untracked(() => this.finished.emit());
    }
  });

  constructor() {
    const document = inject(DOCUMENT);
    const onVisibility = (): void =>
      this.inBackground.set(document.visibilityState === 'hidden');

    document.addEventListener('visibilitychange', onVisibility);
    inject(DestroyRef).onDestroy(() =>
      document.removeEventListener('visibilitychange', onVisibility),
    );
  }

  protected press(event: PointerEvent): void {
    this.pressedAt = event.timeStamp;
    this.held.set(true);
  }

  protected release(): void {
    this.held.set(false);
  }

  protected tap(event: MouseEvent, step: 1 | -1): void {
    // A keyboard or a screen reader clicks without a press: `detail` is 0.
    const heldFor =
      this.pressedAt === undefined || event.detail === 0
        ? 0
        : event.timeStamp - this.pressedAt;

    this.pressedAt = undefined;

    if (heldFor <= YEAR_RECAP_TAP_MS) {
      this.move(step);
    }
  }

  protected timeUp(): void {
    this.move(1);
  }

  protected togglePause(): void {
    this.paused.update((paused) => !paused);
  }

  /** The last slide stays, and going back from the first one starts it again. */
  private move(step: 1 | -1): void {
    if (step === 1 && this.isLast()) {
      return;
    }

    this.index.update((index) => Math.max(0, index + step));
    this.starts.update((starts) => starts + 1);
  }
}
