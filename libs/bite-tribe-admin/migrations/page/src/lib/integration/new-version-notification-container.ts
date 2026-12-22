import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnInit,
} from '@angular/core';
import { NewVersionNotification } from '../component/new-version-notification/new-version-notification';
import { MigrationsService } from './migrations.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NewVersionNotification],
  template: `
    <lib-new-version-notification
      class="ion-page"
      [notification]="service.newVersionNotification()"
      [yearRecap]="service.yearRecapOpening()"
      (sendNewVersionNotification)="service.sendNewVersionNotification($event)"
      (openYearRecap)="service.openYearRecap()"
      (logoutClick)="service.logout()"
    />
  `,
})
export class NewVersionNotificationContainer implements OnInit {
  readonly service = inject(MigrationsService);

  ngOnInit(): void {
    void this.service.loadYearRecapOpening();
  }
}
