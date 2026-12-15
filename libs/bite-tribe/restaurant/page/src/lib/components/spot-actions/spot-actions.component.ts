import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { IonButton, IonIcon } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

/**
 * A plan's spot on its place's page (issue #2506): which plan it is on, and
 * Create Bite here, Navigate and Remove from plan. The not-verified place page
 * and a known restaurant's page show it alike, opened from the plan.
 */
@Component({
  selector: 'bt-spot-actions',
  template: `
    @if (listName()) {
      <p class="on-plan text-small" data-testid="spot-on-plan">
        <ion-icon name="location-outline" aria-hidden="true" />
        {{ 'spot-on-plan' | transloco: { list: listName() } }}
        @if (triedWith(); as bite) {
          ·
          <ion-icon
            name="checkmark-circle-outline"
            color="success"
            aria-hidden="true"
          />
          {{ 'plan-tried-with' | transloco: { bite } }}
        }
      </p>
    }
    <div class="place-actions" data-testid="place-actions">
      <ion-button
        class="create-bite"
        expand="block"
        data-testid="spot-create-bite"
        (click)="createBiteClick.emit()"
      >
        <ion-icon slot="start" name="camera-outline" aria-hidden="true" />
        {{ 'spot-create-bite' | transloco }}
      </ion-button>
      <ion-button
        fill="outline"
        data-testid="spot-navigate"
        (click)="navigateClick.emit()"
      >
        <ion-icon slot="start" name="navigate-outline" aria-hidden="true" />
        {{ 'spot-navigate' | transloco }}
      </ion-button>
      <ion-button
        fill="outline"
        color="danger"
        data-testid="spot-remove"
        (click)="removeSpotClick.emit()"
      >
        <ion-icon slot="start" name="trash-outline" aria-hidden="true" />
        {{ 'spot-remove' | transloco }}
      </ion-button>
    </div>
  `,
  styles: `
    :host {
      display: block;
      margin-top: 1rem;
    }

    .on-plan {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      margin: 0 0 8px;
      color: var(--ion-color-medium);
    }

    .place-actions {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;

      ion-button {
        margin: 0;
      }

      .create-bite {
        grid-column: 1 / -1;
      }
    }
  `,
  imports: [IonButton, IonIcon, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpotActionsComponent {
  /** The plan's list, for the line that says why the actions are here. */
  readonly listName = input<string>();
  /** The name of the owner's Bite that tried the spot, once tried. */
  readonly triedWith = input<string>();

  readonly createBiteClick = output<void>();
  readonly navigateClick = output<void>();
  readonly removeSpotClick = output<void>();
}
