import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
} from '@angular/core';
import { IonModal } from '@ionic/angular';
import { AddSpotDataAccessService } from 'bite-tribe/home-data-access';
import type { GooglePlace } from 'model';
import { AddSpotComponent } from '../components/add-spot/add-spot.component';

/**
 * "Add spot" as a sheet over a page that shows a Bucket List's spots: a
 * trip's Plan tab or the Bucket List page (issue #2502). A pick adds the spot
 * to `bucketlistId` and closes the sheet, without a toast: the spot shows at
 * the top of the list underneath. Each opening starts a new search.
 */
@Component({
  selector: 'bt-add-spot-sheet',
  template: `
    <ion-modal [isOpen]="open()" (didDismiss)="onDismiss()">
      <ng-template>
        <bt-add-spot
          [googlePlaces]="data.googlePlaces()"
          [googlePlacesLoading]="data.googlePlacesLoading()"
          [knownRestaurants]="data.knownRestaurants()"
          [userPosition]="data.position()"
          (searchPlaces)="data.search($event)"
          (addPlace)="addPlace($event)"
          (addRestaurant)="addRestaurant($event)"
          (closeSheet)="closed.emit()"
        />
      </ng-template>
    </ion-modal>
  `,
  imports: [AddSpotComponent, IonModal],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddSpotSheetComponent {
  protected readonly data = inject(AddSpotDataAccessService);

  readonly bucketlistId = input<string | undefined>();
  readonly open = input(false);

  readonly closed = output<void>();

  protected onDismiss(): void {
    this.data.search('');
    this.closed.emit();
  }

  protected addPlace(place: GooglePlace): void {
    const bucketlistId = this.bucketlistId();

    if (bucketlistId) {
      void this.data.addPlace(bucketlistId, place);
      this.closed.emit();
    }
  }

  protected addRestaurant(restaurantId: string): void {
    const bucketlistId = this.bucketlistId();

    if (bucketlistId) {
      this.data.addRestaurant(bucketlistId, restaurantId);
      this.closed.emit();
    }
  }
}
