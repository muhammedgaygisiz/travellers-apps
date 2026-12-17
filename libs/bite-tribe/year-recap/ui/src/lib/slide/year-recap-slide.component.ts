import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { IonIcon } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  isListableBite,
  type Bite,
  type PublicUser,
  type YearRecapPerson,
  type YearRecapSlide,
  type YearRecapTotals,
} from 'model';
import {
  FOODIE_TYPE_CHARACTERS,
  photoGrid,
  YEAR_RECAP_CREW,
} from 'bite-tribe/share-image-ui';
import { YearRecapPhotoComponent } from '../photo/year-recap-photo.component';
import { countKey, placeLine } from './year-recap-text';

/** The reactions in the order the Bite itself shows them. */
const REACTIONS = [
  { field: 'thumbup', emoji: '👍' },
  { field: 'drooling', emoji: '🤤' },
  { field: 'mindblown', emoji: '🤯' },
] as const;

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

  protected readonly crew = YEAR_RECAP_CREW;
  protected readonly characters = FOODIE_TYPE_CHARACTERS;
  /** The foodie type's character did not load, so the logo takes its place. */
  protected readonly characterFailed = signal(false);
  protected readonly countKey = countKey;
  protected readonly place = placeLine;
  protected readonly stars = [1, 2, 3, 4, 5];

  protected format(count: number): string {
    return this.numberFormat().format(count);
  }

  protected gridPhotos(photos: Bite[]): Bite[] {
    return photos.slice(0, photoGrid(photos.length).count);
  }

  /** Who sits at the table: the people whose profile the recap has. */
  protected tablePeople(people: YearRecapPerson[]): TablePerson[] {
    return people.flatMap(({ userId, biteCount }) =>
      this.people()
        .filter((user) => user.userId === userId)
        .map(({ displayName, photoUrl }) => ({
          userId,
          name: displayName,
          photoUrl,
          biteCount,
        })),
    );
  }

  protected hasPhoto(bite: Bite): boolean {
    return isListableBite(bite);
  }

  protected reactions(bite: Bite): { emoji: string; count: number }[] {
    return REACTIONS.map(({ field, emoji }) => ({
      emoji,
      count: bite[field] ?? 0,
    })).filter(({ count }) => count > 0);
  }

  protected initial(name: string): string {
    return Array.from(name.trim())
      .slice(0, 1)
      .join('')
      .toLocaleUpperCase(this.lang());
  }
}
