import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { IonContent } from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';
import { PageComponent } from 'common/ui/page';
import {
  CollectionMigrationName,
  CollectionMigrationState,
} from '../../model/collection-migration';
import { CollectionMigration } from '../collection-migration/collection-migration';

/**
 * The timeline back-fill as its own operator surface (issue #2386).
 *
 * Fills the timeline of every follow made before the timeline existed, once.
 * A dry run counts the follow edges and the entries a run would write and
 * writes none; the run writes them. Both report their counts after every page,
 * one card each.
 */
@Component({
  selector: 'lib-timeline-backfill',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageComponent, IonContent, CollectionMigration, TranslocoPipe],
  template: `
    <ta-page
      [chrome]="{ showFooter: false, fullWidth: true, enableBackButton: true }"
      [isAuthenticated]="true"
      (logoutClick)="logoutClick.emit()"
    >
      <ion-content class="ion-padding">
        <h2>{{ 'admin-tool-timeline-backfill' | transloco }}</h2>
        <p>{{ 'timeline-backfill-hint' | transloco }}</p>

        <lib-collection-migration
          [migration]="dryRun"
          [state]="dryRunState()"
          (run)="runMigration.emit($event)"
        />
        <lib-collection-migration
          [migration]="run"
          [state]="runState()"
          (run)="runMigration.emit($event)"
        />
      </ion-content>
    </ta-page>
  `,
})
export class TimelineBackfill {
  readonly dryRunState = input<CollectionMigrationState | undefined>(undefined);
  readonly runState = input<CollectionMigrationState | undefined>(undefined);

  readonly runMigration = output<CollectionMigrationName>();
  readonly logoutClick = output<void>();

  protected readonly dryRun: CollectionMigrationName =
    'timeline-backfill-dry-run';
  protected readonly run: CollectionMigrationName = 'timeline-backfill';
}
