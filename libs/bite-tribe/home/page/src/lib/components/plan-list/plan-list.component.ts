import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { IonButton, IonIcon } from '@ionic/angular';
import { NgTemplateOutlet } from '@angular/common';
import { TranslocoPipe } from '@jsverse/transloco';
import type { PlanItem } from 'bite-tribe/home-data-access';
import { BiteComponent } from 'bite-tribe-common/bite';
import { DishCardComponent, SpotCardComponent } from 'bite-tribe-common/spot';

/**
 * A plan's spots and Bites in one list (issue #2503), under an "Add spot"
 * button: what is still to try first, then what was tried. A tried spot names
 * the Bite that tried it. Shared by a trip's Plan tab and the Bucket List page,
 * which lists only its spots here.
 *
 * Spots and Bites are cards in the columns of the Bite feed, so on the Bucket
 * List page the spots line up with the list's Bites below them.
 */
@Component({
  selector: 'bt-plan-list',
  template: `
    <ion-button
      expand="block"
      fill="outline"
      data-testid="add-spot"
      (click)="addSpot.emit()"
    >
      {{ 'add-spot-title' | transloco }}
    </ion-button>
    @if (items().length > 0) {
      <div class="plan-grid" data-testid="plan-list">
        @for (item of open(); track item.key) {
          <ng-container
            *ngTemplateOutlet="card; context: { $implicit: item }"
          />
        }
        @if (tried().length > 0) {
          <h3 class="plan-tried-heading" data-testid="plan-tried">
            {{ 'plan-tried' | transloco }}
          </h3>
          @for (item of tried(); track item.key) {
            <ng-container
              *ngTemplateOutlet="card; context: { $implicit: item }"
            />
          }
        }
      </div>
    }

    <ng-template #card let-item>
      <div
        class="plan-card"
        [class.tried]="item.tried"
        [attr.data-testid]="item.key"
      >
        @if (item.kind === 'spot') {
          <bt-spot-card
            [spot]="item.spot"
            [distance]="item.distance"
            [bite]="item.bite"
            [tried]="item.tried"
            (cardClick)="openItem.emit(item)"
          />
        } @else {
          @if (item.tried) {
            <bt-bite
              readonly
              [bite]="item.bite"
              (biteClick)="openItem.emit(item)"
            />
          } @else {
            <bt-dish-card
              readonly
              [bite]="item.bite"
              (biteClick)="openItem.emit(item)"
            />
          }
        }
        @if (item.tried) {
          <!-- The Bucket List's tick for a tried-out Bite (bite-list). -->
          <ion-icon
            class="tried-badge"
            name="checkmark-circle-outline"
            color="success"
            [attr.aria-label]="'plan-tried' | transloco"
          />
        }
      </div>
    </ng-template>
  `,
  styles: `
    /* The breakpoints of the Bite feed's grid (bite-list.component.scss). */
    $desktop-breakpoint: 1024px;
    $wide-desktop-breakpoint: 1280px;

    :host {
      display: block;
    }

    .plan-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 1rem;
      align-items: start;
      margin: 1rem 0;

      @media (width >= $desktop-breakpoint) {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      @media (width >= $wide-desktop-breakpoint) {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }

    .plan-tried-heading {
      grid-column: 1 / -1;
      margin: 0.5rem 0 0;
      color: var(--ion-color-medium);
    }

    .plan-card {
      position: relative;

      &.tried bt-bite {
        opacity: 0.6;
      }
    }

    .tried-badge {
      z-index: 1;
      position: absolute;
      top: 0.75rem;
      inset-inline-end: 0.75rem;
      font-size: 2rem;
      background-color: var(--ion-color-card-background);
      border-radius: 50%;
    }
  `,
  imports: [
    BiteComponent,
    IonButton,
    IonIcon,
    NgTemplateOutlet,
    DishCardComponent,
    SpotCardComponent,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlanListComponent {
  readonly items = input<readonly PlanItem[]>([]);

  readonly addSpot = output<void>();
  readonly openItem = output<PlanItem>();

  /** A Bite card reads its distance off the Bite, so it is put there. */
  private readonly cards = computed(() =>
    this.items().map((item) =>
      item.kind === 'bite' && item.distance
        ? { ...item, bite: { ...item.bite, distance: item.distance } }
        : item,
    ),
  );

  protected readonly open = computed(() =>
    this.cards().filter(({ tried }) => !tried),
  );
  protected readonly tried = computed(() =>
    this.cards().filter(({ tried }) => tried),
  );
}
