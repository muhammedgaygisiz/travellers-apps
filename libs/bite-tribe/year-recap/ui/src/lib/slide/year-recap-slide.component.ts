import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { IonIcon } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  isListableBite,
  type Bite,
  type PublicUser,
  type YearRecapSlide,
  type YearRecapTotals,
} from 'model';
import { YearRecapPhotoComponent } from '../photo/year-recap-photo.component';

/** The reactions in the order the Bite itself shows them. */
const REACTIONS = [
  { field: 'thumbup', emoji: '👍' },
  { field: 'drooling', emoji: '🤤' },
  { field: 'mindblown', emoji: '🤯' },
] as const;

/**
 * The tribe on its slide: the seven brand characters and the logo. Each has a
 * class, because the cookie sits elsewhere and is drawn at another size in
 * every file; the stylesheet makes the cookies equal.
 */
const CREW = [
  { id: 'viking', src: 'assets/characters/01-viking.svg' },
  { id: 'arab', src: 'assets/characters/02-arab.svg' },
  { id: 'ethiopian', src: 'assets/characters/03-ethiopian.svg' },
  { id: 'logo', src: 'assets/icons/logo.svg' },
  { id: 'chinese', src: 'assets/characters/05-chinese.svg' },
  { id: 'japanese', src: 'assets/characters/06-japanese.svg' },
  { id: 'swiss', src: 'assets/characters/07-swiss.svg' },
  { id: 'turk', src: 'assets/characters/04-turk.svg' },
];

/**
 * How many photos fill the year slide's grid without a hole, for the number
 * there are: nine, six, four or fewer.
 */
const gridSize = (photos: number): number =>
  [9, 6, 4].find((size) => photos >= size) ?? photos;

interface TablePerson {
  userId: string;
  name: string;
  photoUrl?: string;
  biteCount: number;
}

/**
 * What one slide of the year-end recap says (GitHub issue #2538). It draws in
 * units of `--u`, a 300th of the stage's width, which the player sets, so a
 * slide keeps its proportions on every screen.
 */
@Component({
  selector: 'bt-year-recap-slide',
  templateUrl: './year-recap-slide.component.html',
  styleUrl: './year-recap-slide.component.scss',
  imports: [IonIcon, NgTemplateOutlet, TranslocoPipe, YearRecapPhotoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class YearRecapSlideComponent {
  private readonly transloco = inject(TranslocoService);

  readonly slide = input.required<YearRecapSlide>();
  readonly totals = input.required<YearRecapTotals>();
  /** The profiles the table slide names. */
  readonly people = input<PublicUser[]>([]);

  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  private readonly numberFormat = computed(
    () => new Intl.NumberFormat(this.lang()),
  );

  protected readonly crew = CREW;
  protected readonly stars = [1, 2, 3, 4, 5];

  protected readonly tablePeople = computed((): TablePerson[] => {
    const slide = this.slide();

    if (slide.kind !== 'table') {
      return [];
    }

    return slide.people.flatMap(({ userId, biteCount }) => {
      const user = this.people().find((person) => person.userId === userId);

      return user
        ? [
            {
              userId,
              name: user.displayName,
              photoUrl: user.photoUrl || undefined,
              biteCount,
            },
          ]
        : [];
    });
  });

  /** The `-one` key for exactly one, as the tribe slot does. */
  protected countKey(key: string, count: number): string {
    return count === 1 ? `${key}-one` : key;
  }

  protected format(count: number): string {
    return this.numberFormat().format(count);
  }

  protected gridPhotos(photos: Bite[]): Bite[] {
    return photos.slice(0, gridSize(photos.length));
  }

  protected hasPhoto(bite: Bite): boolean {
    return isListableBite(bite);
  }

  protected place(bite: Bite): string {
    return [bite.place, bite.city].filter((part) => !!part).join(' · ');
  }

  protected reactions(bite: Bite): { emoji: string; count: number }[] {
    return REACTIONS.map(({ field, emoji }) => ({
      emoji,
      count: bite[field] ?? 0,
    })).filter(({ count }) => count > 0);
  }

  protected initial(name: string): string {
    return (Array.from(name.trim())[0] ?? '').toLocaleUpperCase(this.lang());
  }
}
