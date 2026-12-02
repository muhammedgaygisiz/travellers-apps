import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { YourTribeService } from 'bite-tribe/store';
import { MapPageComponent } from '../components/map-page/map-page.component';
import { MapService } from './map.service';

/**
 * The Your tribe page's Bitemap: the page's own Bites and no others (GitHub
 * issue #2387). Both read the one root list, so the map needs no read of its
 * own; opened straight from a link, the list's first read starts here.
 */
@Component({
  selector: 'your-tribe-map-container',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MapPageComponent],
  template: `
    <map-page
      class="ion-page"
      [bites]="tribe.bites()"
      [isAuthenticated]="service.isAuthenticated()"
      [userId]="service.userId()"
      (logoutClick)="service.logout()"
      (likeButtonClick)="service.likeButtonClicked($event)"
      (biteClick)="service.biteClicked($event)"
    />
  `,
})
export class YourTribeMapContainerComponent {
  protected readonly service = inject(MapService);
  protected readonly tribe = inject(YourTribeService);

  ionViewDidEnter(): void {
    FirebaseAnalytics.setCurrentScreen({ screenName: 'Your Tribe Map' });
  }
}
