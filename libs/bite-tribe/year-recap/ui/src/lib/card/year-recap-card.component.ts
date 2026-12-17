import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import type { YearRecapCard } from 'model';
import { YearRecapPhotoComponent } from '../photo/year-recap-photo.component';

/**
 * The home page's way into the year-end recap (GitHub issue #2538): the
 * member's own year with a few of their photos, or the tribe's year for a
 * member without a Bite in it.
 */
@Component({
  selector: 'bt-year-recap-card',
  template: `
    @let shown = card();
    <button
      type="button"
      data-testid="year-recap-card"
      (click)="openRecap.emit()"
    >
      @if (shown.photoBites.length) {
        <span class="fan" aria-hidden="true">
          @for (bite of shown.photoBites; track bite.id) {
            <bt-year-recap-photo [bite]="bite" />
          }
        </span>
      } @else {
        <img src="assets/icons/logo.svg" alt="" />
      }
      <span class="text">
        <b>{{
          (shown.hasBites ? 'year-recap-title' : 'year-recap-card-tribe-title')
            | transloco: { year: shown.year }
        }}</b>
        <span>{{
          (shown.hasBites ? 'year-recap-card-text' : 'year-recap-card-tribe')
            | transloco
        }}</span>
      </span>
      <ion-icon name="chevron-forward-outline" aria-hidden="true" />
    </button>
  `,
  styleUrl: './year-recap-card.component.scss',
  imports: [IonIcon, TranslocoPipe, YearRecapPhotoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class YearRecapCardComponent {
  readonly card = input.required<YearRecapCard>();

  readonly openRecap = output<void>();
}
