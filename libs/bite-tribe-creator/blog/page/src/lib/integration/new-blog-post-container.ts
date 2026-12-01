import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TripPickerComponent } from '../components/trip-picker/trip-picker';
import { BlogService } from './blog.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TripPickerComponent],
  template: `
    <bt-creator-trip-picker
      class="ion-page"
      [trips]="service.trips()"
      [loading]="service.tripsLoading()"
      [biteTribeUrl]="service.biteTribeUrl"
      (pickTrip)="service.startPost($event)"
    />
  `,
})
export class NewBlogPostContainer {
  service = inject(BlogService);

  ionViewWillEnter(): void {
    void this.service.loadTrips();
  }
}
