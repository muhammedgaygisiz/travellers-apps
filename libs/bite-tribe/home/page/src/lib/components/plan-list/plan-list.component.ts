import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import {
  IonButton,
  IonIcon,
  IonItem,
  IonItemDivider,
  IonLabel,
  IonList,
  IonThumbnail,
} from '@ionic/angular';
import { NgTemplateOutlet } from '@angular/common';
import { TranslocoPipe } from '@jsverse/transloco';
import type { PlanItem } from 'bite-tribe/home-data-access';
import { GetImagePipe } from 'bite-tribe-common/bite';
import { DistanceComponent } from 'common/distance';

/**
 * A plan's spots and Bites in one list (issue #2503), under an "Add spot"
 * button: what is still to try first, then what was tried. A tried spot names
 * the Bite that tried it. Shared by a trip's Plan tab and the Bucket List page,
 * which lists only its spots here.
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
      <ion-list lines="full" data-testid="plan-list">
        @for (item of open(); track item.key) {
          <ng-container *ngTemplateOutlet="row; context: { $implicit: item }" />
        }
        @if (tried().length > 0) {
          <ion-item-divider data-testid="plan-tried">
            <ion-label>{{ 'plan-tried' | transloco }}</ion-label>
          </ion-item-divider>
          @for (item of tried(); track item.key) {
            <ng-container
              *ngTemplateOutlet="row; context: { $implicit: item }"
            />
          }
        }
      </ion-list>
    }

    <ng-template #row let-item>
      <ion-item
        button
        [detail]="false"
        [class.tried]="item.tried"
        [attr.data-testid]="item.key"
        (click)="openItem.emit(item)"
      >
        @if (item.kind === 'spot') {
          <ion-icon
            slot="start"
            [name]="item.tried ? 'checkmark-circle' : 'location-outline'"
            [color]="item.tried ? 'success' : 'warning'"
            aria-hidden="true"
          />
          <ion-label>
            <h2>{{ item.spot.name }}</h2>
            @if (item.bite) {
              <p>
                {{ 'plan-tried-with' | transloco: { bite: item.bite.name } }}
              </p>
            } @else {
              <p>{{ item.spot.address }}</p>
            }
          </ion-label>
        } @else {
          <ion-thumbnail slot="start">
            <img [src]="item.bite | getImage" alt="" loading="lazy" />
          </ion-thumbnail>
          <ion-label>
            <h2>{{ item.bite.name }}</h2>
            <p>{{ item.bite.place }}</p>
          </ion-label>
          @if (item.tried) {
            <ion-icon
              slot="end"
              name="checkmark-circle"
              color="success"
              aria-hidden="true"
            />
          }
        }
        @if (item.distance && !item.tried) {
          <bt-distance slot="end" [distance]="item.distance" />
        }
      </ion-item>
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
    }

    ion-list {
      margin-top: 8px;
    }

    ion-thumbnail {
      --size: 40px;
      --border-radius: 8px;
    }

    .tried h2 {
      color: var(--ion-color-medium);
    }
  `,
  imports: [
    DistanceComponent,
    GetImagePipe,
    IonButton,
    IonIcon,
    IonItem,
    IonItemDivider,
    IonLabel,
    IonList,
    IonThumbnail,
    NgTemplateOutlet,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlanListComponent {
  readonly items = input<readonly PlanItem[]>([]);

  readonly addSpot = output<void>();
  readonly openItem = output<PlanItem>();

  protected readonly open = computed(() =>
    this.items().filter(({ tried }) => !tried),
  );
  protected readonly tried = computed(() =>
    this.items().filter(({ tried }) => tried),
  );
}
