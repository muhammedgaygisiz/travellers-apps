import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import {
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonIcon,
  IonText,
} from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { DistanceComponent } from 'common/distance';
import type { Bite, Spot } from 'model';

/**
 * A plan's spot as a card the size of a Bite card, so spots and Bites share
 * one grid. Where a Bite shows its photo, a spot shows the amber pin of the
 * trip map, a "Spot" badge and a dashed amber outline: a place still to eat
 * at, not a dish someone ate. Once tried it names the Bite that tried it and
 * steps back like a tried Bite.
 */
@Component({
  selector: 'bt-spot-card',
  template: `
    <ion-card
      btPressable
      role="button"
      tabindex="0"
      [class.tried]="tried()"
      [attr.aria-label]="spot().name"
      (click)="cardClick.emit()"
      (keydown.enter)="cardClick.emit()"
    >
      <div class="spot-visual">
        <span class="spot-badge">
          <ion-icon name="location-outline" aria-hidden="true" />
          {{ 'spot-card-badge' | transloco }}
        </span>
        <span class="spot-pin" aria-hidden="true">
          <ion-icon name="location-outline" />
        </span>
      </div>
      <div class="spot-details">
        <ion-card-header class="ion-display-flex ion-flex-column">
          <ion-card-title>
            <ion-text color="secondary" class="copytext spot-name">
              {{ spot().name }}
            </ion-text>
          </ion-card-title>
          <ion-card-subtitle class="spot-meta smalltext">
            <ion-text color="secondary" class="spot-address">
              {{ spot().address }}
            </ion-text>
            @if (distance() && !tried()) {
              <bt-distance [distance]="distance()" />
            }
          </ion-card-subtitle>
        </ion-card-header>
        <ion-card-content>
          @if (tried()) {
            <span class="spot-state spot-state-tried">
              {{ 'plan-tried-with' | transloco: { bite: bite()?.name } }}
            </span>
          } @else {
            <span class="spot-state">
              <ion-icon name="ellipse-outline" aria-hidden="true" />
              {{ 'spot-card-open' | transloco }}
            </span>
          }
        </ion-card-content>
      </div>
    </ion-card>
  `,
  styles: `
    :host {
      display: block;
      --border-radius: 46px;
      --spot-amber: #f08c00;
    }

    ion-card {
      margin: 0;
      cursor: pointer;
      border-radius: var(--border-radius);
      border: 2px dashed var(--spot-amber);
      box-shadow: none;
      background-color: var(--ion-color-card-background);

      &.tried {
        opacity: 0.6;
        border-style: solid;
        border-color: var(--ion-color-medium);
      }
    }

    .spot-visual {
      position: relative;
      height: 220px;
      display: flex;
      align-items: center;
      justify-content: center;
      background-color: rgb(240 140 0 / 14%);
    }

    .spot-badge {
      position: absolute;
      top: 1.25rem;
      inset-inline-start: 1.5rem;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 0.8rem;
      color: #633806;
      background-color: #fff;
    }

    .spot-pin {
      width: 88px;
      height: 88px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      background-color: #fff;
      border: 4px solid var(--spot-amber);
      color: var(--spot-amber);
      font-size: 44px;
    }

    .tried .spot-pin {
      border-color: var(--ion-color-medium);
      color: var(--ion-color-medium);
    }

    ion-card-header {
      padding: 10px 15px 0;
    }

    .spot-name {
      word-break: break-word;
    }

    .spot-meta {
      padding-top: 0.5rem;
      display: flex;
      justify-content: space-between;
      align-items: start;
      gap: 1rem;
    }

    .spot-address {
      overflow-wrap: anywhere;
    }

    ion-card-content {
      min-height: 60px;
      padding: 8px 16px 16px;
      display: flex;
      align-items: center;
    }

    .spot-state {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--spot-amber);
    }

    .spot-state-tried {
      color: var(--ion-color-medium);
    }
  `,
  imports: [
    DistanceComponent,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardSubtitle,
    IonCardTitle,
    IonIcon,
    IonText,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpotCardComponent {
  readonly spot = input.required<Spot>();
  /** Kilometres from the device, as `bt-distance` reads it. */
  readonly distance = input<string>();
  /** The owner's Bite at the spot, named once the spot was tried. */
  readonly bite = input<Bite>();
  readonly tried = input(false);

  readonly cardClick = output<void>();
}
