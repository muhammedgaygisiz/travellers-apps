import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TimelineBackfill } from '../component/timeline-backfill/timeline-backfill';
import { MigrationsService } from './migrations.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TimelineBackfill],
  template: `
    <lib-timeline-backfill
      class="ion-page"
      [dryRunState]="
        service.collectionMigrationState('timeline-backfill-dry-run')
      "
      [runState]="service.collectionMigrationState('timeline-backfill')"
      (runMigration)="service.runCollectionMigration($event)"
      (logoutClick)="service.logout()"
    />
  `,
})
export class TimelineBackfillContainer {
  readonly service = inject(MigrationsService);
}
