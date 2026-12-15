import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { BiteComponent } from 'bite-tribe-common/bite';
import type { Bite, LikeClick } from 'model';

/**
 * A plan's saved Bite still to try (issue #2506): the Bite card with a
 * "Dish · Not tried yet" badge and a dashed blue outline, so it reads as a
 * dish to eat, not one eaten. The blue matches the dish pin of the trip map,
 * as the amber of a spot card matches its pin. The plan's list and the map's
 * side panel show it alike.
 */
@Component({
  selector: 'bt-dish-card',
  template: `
    <bt-bite
      [bite]="bite()"
      [userId]="userId()"
      [readonly]="readonly()"
      (biteClick)="biteClick.emit($event)"
      (likeButtonClick)="likeButtonClick.emit($event)"
    />
    <span class="dish-badge" data-testid="plan-dish-open">
      <ion-icon name="restaurant-outline" aria-hidden="true" />
      {{ 'plan-dish-badge' | transloco }} ·
      {{ 'spot-card-open' | transloco }}
    </span>
  `,
  styles: `
    :host {
      position: relative;
      display: block;
    }

    :host ::ng-deep ion-card {
      border: 2px dashed var(--ion-color-primary);
    }

    .dish-badge {
      position: absolute;
      top: 1.25rem;
      inset-inline-start: 1.5rem;
      z-index: 1;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 0.8rem;
      color: var(--ion-color-primary-shade);
      background-color: #fff;
      pointer-events: none;
    }
  `,
  imports: [BiteComponent, IonIcon, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DishCardComponent {
  readonly bite = input.required<Bite>();
  readonly userId = input<string>();
  readonly readonly = input(false, { transform: booleanAttribute });

  readonly biteClick = output<Bite>();
  readonly likeButtonClick = output<LikeClick>();
}
