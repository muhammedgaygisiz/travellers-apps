import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  OnInit,
  untracked,
} from '@angular/core';
import { GuestBitesPage } from './guest-bites-page.component';
import { GuestBitesService } from './guest-bites.service';

/**
 * Guest Bites, at `restaurant/:restaurantId/menu/:menuId/guest-bites`, and for
 * a mobile vendor without a menu at `restaurant/:restaurantId/guest-bites`
 * (GitHub issue #2479).
 */
@Component({
  template: `
    <bt-guest-bites-page
      class="ion-page"
      [restaurant]="service.restaurant()"
      [menu]="service.menu()"
      [bites]="service.bites()"
      [vendorBites]="service.vendorBites()"
      (linkBite)="service.link($event)"
      (dismissBite)="service.dismiss($event)"
      (linkVendorBite)="service.linkToVendor($event)"
      (dismissVendorBite)="service.dismissForVendor($event)"
    />
  `,
  imports: [GuestBitesPage],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuestBitesContainer implements OnInit {
  service = inject(GuestBitesService);

  /**
   * The vendor's unlinked Bites are read once the restaurant is known to be
   * mobile (GitHub issue #2346): the restaurants can land after the page
   * opens.
   */
  private readonly vendorBitesReader = effect(() => {
    const restaurant = this.service.restaurant();

    if (restaurant?.mobile === true && restaurant.id) {
      untracked(() => void this.service.loadVendorBites(restaurant.id));
    }
  });

  ngOnInit(): void {
    void this.service.load();
  }
}
