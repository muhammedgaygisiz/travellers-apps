import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import type { Bite, YearRecapSlide, YearRecapTotals } from 'model';
import {
  YEAR_RECAP_TAP_MS,
  YearRecapPlayerComponent,
} from '../year-recap-player.component';

const TOTALS: YearRecapTotals = {
  year: 2026,
  opensAtTimestamp: 0,
  closesAtTimestamp: 1,
  biteCount: 1940,
  countryCount: 41,
  cityCount: 212,
  updatedAtTimestamp: 0,
};
const bite = { id: 'b', name: 'Zopf', place: 'Home', image: '' } as Bite;
const YEAR: YearRecapSlide = {
  kind: 'year',
  biteCount: 1,
  countryCount: 1,
  cityCount: 1,
  newestBite: bite,
  photoBites: [],
};
const SLIDES: YearRecapSlide[] = [
  YEAR,
  { kind: 'bestDish', bite: { ...bite, rating: 5 } },
  { kind: 'tribe' },
];

describe(YearRecapPlayerComponent.name, () => {
  let fixture: ComponentFixture<YearRecapPlayerComponent>;
  const finished = vi.fn();
  const closed = vi.fn();

  const query = (testId: string): HTMLElement =>
    fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);
  const shown = (): string | null =>
    query('year-recap').getAttribute('data-slide');
  const stopped = (): boolean =>
    query('year-recap').classList.contains('stage--stopped');
  const currentBar = (): HTMLElement =>
    fixture.nativeElement.querySelector('.bar__fill--current');

  const timeUp = (): void => {
    currentBar().dispatchEvent(new Event('animationend'));
    fixture.detectChanges();
  };

  /** A press of `ms` on a tap area, as a finger makes it. */
  const press = (testId: string, ms = 50): void => {
    const area = query(testId);
    const at = (type: string, timeStamp: number): Event => {
      const event = new MouseEvent(type, { bubbles: true, detail: 1 });
      Object.defineProperty(event, 'timeStamp', { value: timeStamp });
      return event;
    };

    area.dispatchEvent(at('pointerdown', 1000));
    area.dispatchEvent(at('pointerup', 1000 + ms));
    area.dispatchEvent(at('click', 1000 + ms));
    fixture.detectChanges();
  };

  const create = (slides = SLIDES): void => {
    fixture = TestBed.createComponent(YearRecapPlayerComponent);
    fixture.componentRef.setInput('slides', slides);
    fixture.componentRef.setInput('totals', TOTALS);
    fixture.componentInstance.finished.subscribe(finished);
    fixture.componentInstance.closed.subscribe(closed);
    fixture.detectChanges();
  };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [
        YearRecapPlayerComponent,
        TranslocoTestingModule.forRoot({ langs: { en: {} } }),
      ],
    });
  });

  it('moves on when the time is up, and the last slide stays', () => {
    create();
    expect(shown()).toBe('year');

    timeUp();
    expect(shown()).toBe('bestDish');
    expect(finished).not.toHaveBeenCalled();

    timeUp();
    timeUp();
    expect(shown()).toBe('tribe');
    expect(finished).toHaveBeenCalledTimes(1);
  });

  it('offers to share the slide on screen, but never the table', () => {
    const shared = vi.fn();
    create([YEAR, { kind: 'table', people: [] }, { kind: 'tribe' }]);
    fixture.componentInstance.shared.subscribe(shared);

    query('year-recap-share').click();
    expect(shared).toHaveBeenCalledWith(YEAR);

    timeUp();
    expect(shown()).toBe('table');
    expect(query('year-recap-share')).toBeNull();

    timeUp();
    query('year-recap-share').click();
    expect(shared).toHaveBeenLastCalledWith({ kind: 'tribe' });
  });

  it('shows one bar per slide, full for those seen', () => {
    create([YEAR, { kind: 'tribe' }]);
    const bars = (): NodeListOf<HTMLElement> =>
      fixture.nativeElement.querySelectorAll('.bar__fill');
    expect(bars()).toHaveLength(2);

    timeUp();

    expect(bars()[0].classList).toContain('bar__fill--done');
    expect(bars()[1].classList).toContain('bar__fill--current');
  });

  it('moves with the two areas, and starts the first slide again', () => {
    create();
    press('year-recap-next');
    expect(shown()).toBe('bestDish');
    press('year-recap-back');
    expect(shown()).toBe('year');

    const bar = currentBar();
    press('year-recap-back');

    expect(shown()).toBe('year');
    expect(currentBar()).not.toBe(bar);
  });

  it('stays on the last slide when tapped, and says so', () => {
    create([{ kind: 'tribe' }]);

    press('year-recap-next');

    expect(shown()).toBe('tribe');
    expect(query('year-recap-next').getAttribute('aria-disabled')).toBe('true');
    expect(finished).toHaveBeenCalledTimes(1);
  });

  it('stops while held, and a long press moves nowhere', () => {
    create();
    query('year-recap-next').dispatchEvent(
      new MouseEvent('pointerdown', { bubbles: true }),
    );
    fixture.detectChanges();
    expect(stopped()).toBe(true);

    query('year-recap-next').dispatchEvent(
      new MouseEvent('pointerup', { bubbles: true }),
    );
    fixture.detectChanges();
    expect(stopped()).toBe(false);

    press('year-recap-next', YEAR_RECAP_TAP_MS + 1);
    expect(shown()).toBe('year');
  });

  it('moves for a click without a press, as a screen reader makes it', () => {
    create();
    press('year-recap-next', YEAR_RECAP_TAP_MS + 1);

    query('year-recap-next').dispatchEvent(
      new MouseEvent('click', { bubbles: true, detail: 0 }),
    );
    fixture.detectChanges();

    expect(shown()).toBe('bestDish');
  });

  it('keeps the same bar through a pause, so the time goes on from there', () => {
    create();
    const bar = currentBar();

    query('year-recap-pause').click();
    fixture.detectChanges();
    expect(stopped()).toBe(true);
    expect(query('year-recap-pause').getAttribute('aria-label')).toContain(
      'year-recap-play',
    );

    query('year-recap-pause').click();
    fixture.detectChanges();
    expect(stopped()).toBe(false);
    expect(currentBar()).toBe(bar);
  });

  it('stops while another page or another app is in front', () => {
    create();
    fixture.componentRef.setInput('active', false);
    fixture.detectChanges();
    expect(stopped()).toBe(true);

    fixture.componentRef.setInput('active', true);
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    visibility.mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    fixture.detectChanges();
    expect(stopped()).toBe(true);

    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    fixture.detectChanges();
    expect(stopped()).toBe(false);
    visibility.mockRestore();
  });

  it('names BiteTribe at the bottom of every slide', () => {
    create();

    for (const kind of ['year', 'bestDish', 'tribe']) {
      expect(shown()).toBe(kind);
      expect(query('year-recap-brand').textContent).toContain('bitetribe.app');
      timeUp();
    }
  });

  it('reads from right to left in Arabic', () => {
    create();
    expect(query('year-recap').dir).toBe('ltr');

    TestBed.inject(TranslocoService).setActiveLang('ar');
    fixture.detectChanges();

    expect(query('year-recap').dir).toBe('rtl');
  });

  it('closes', () => {
    create();
    query('year-recap-close').click();
    expect(closed).toHaveBeenCalled();
  });
});
