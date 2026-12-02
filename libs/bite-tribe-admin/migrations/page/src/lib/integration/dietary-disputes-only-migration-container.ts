import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DietaryDisputesOnlyMigration } from '../component/dietary-disputes-only-migration/dietary-disputes-only-migration';
import { MigrationsService } from './migrations.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DietaryDisputesOnlyMigration],
  template: `
    <lib-dietary-disputes-only-migration
      class="ion-page"
      [state]="service.collectionMigrationState('dietary-disputes-only')"
      (runMigration)="service.runCollectionMigration($event)"
      (logoutClick)="service.logout()"
    />
  `,
})
export class DietaryDisputesOnlyMigrationContainer {
  readonly service = inject(MigrationsService);
}
