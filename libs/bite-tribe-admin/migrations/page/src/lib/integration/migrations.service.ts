import { inject, Injectable, signal } from '@angular/core';
import { MigrationsDataAccessService } from 'bite-tribe-admin/migrations-data-access';
import { Bite } from 'model';
import {
  NewVersionNotificationState,
  ReleasePlatform,
} from '../model/new-version-notification';
import {
  toYearRecapOpeningState,
  YearRecapOpeningState,
} from '../model/year-recap-opening';
import {
  CollectionMigrationName,
  CollectionMigrationResult,
  CollectionMigrationState,
  CollectionMigrationStates,
} from '../model/collection-migration';

/**
 * One service behind every operational surface in the admin app.
 *
 * The surfaces are separate pages since issue #1473, but they share one
 * Firestore read of the Bite collection and one set of run states, so splitting
 * this into six services would mean six copies of the same reload handling and
 * a re-read of every Bite per surface.
 */
@Injectable({ providedIn: 'root' })
export class MigrationsService {
  private readonly dataAccess = inject(MigrationsDataAccessService);

  bites = this.dataAccess.bites;
  addressBackfillBites = this.dataAccess.addressBackfillBites;
  restaurantClusteringEligibleBites =
    this.dataAccess.restaurantClusteringEligibleBites;

  private readonly newVersionNotificationState =
    signal<NewVersionNotificationState | null>(null);

  newVersionNotification = this.newVersionNotificationState.asReadonly();

  private readonly yearRecapOpeningState = signal<YearRecapOpeningState>({
    status: 'unknown',
  });

  yearRecapOpening = this.yearRecapOpeningState.asReadonly();

  private readonly collectionMigrationStates =
    signal<CollectionMigrationStates>({});

  collectionMigrations = this.collectionMigrationStates.asReadonly();

  /**
   * Which callable each migration name stands for. Adding a migration means
   * adding a name and its runner, not another copy of the state handling below.
   */
  private readonly migrationRunners: Record<
    CollectionMigrationName,
    (
      onProgress: (progress: CollectionMigrationResult) => void,
    ) => Promise<CollectionMigrationResult>
  > = {
    'review-timestamps': () => this.dataAccess.backfillReviewTimestamps(),
    'menu-item-ids': () => this.dataAccess.backfillMenuItemIds(),
    'menu-item-stats': () => this.dataAccess.recomputeMenuItemStats(),
    'bite-image-status': () => this.dataAccess.backfillBiteImageStatus(),
    'bite-countries': () => this.dataAccess.rebuildBiteCountries(),
    'restaurant-owner-ids': () => this.dataAccess.migrateRestaurantOwnerIds(),
    'follower-acceptance': () => this.dataAccess.backfillFollowerAcceptance(),
    'dietary-disputes-only': () =>
      this.dataAccess.migrateDietaryVotesToDisputesOnly(),
    'image-moderation-report': () =>
      this.dataAccess.runImageModerationBackfill('report'),
    'image-moderation-backfill': () =>
      this.dataAccess.runImageModerationBackfill('apply'),
    'timeline-backfill-dry-run': (onProgress) =>
      this.dataAccess.backfillTimelines(true, onProgress),
    'timeline-backfill': (onProgress) =>
      this.dataAccess.backfillTimelines(false, onProgress),
  };

  /** What the last run of one migration did, or nothing if it never ran here. */
  collectionMigrationState(
    name: CollectionMigrationName,
  ): CollectionMigrationState | undefined {
    return this.collectionMigrations()[name];
  }

  /**
   * Runs one collection-wide migration and keeps what it reported. A
   * migration that spans several calls reports its counts after each one, and
   * they are kept as the running state's result, so the page shows progress.
   *
   * A failure is kept as state rather than rethrown, for the same reason as the
   * release announcement: this app is the only place these are triggered from,
   * and an operator who just pressed the button needs to see that nothing
   * happened rather than a console error.
   */
  async runCollectionMigration(name: CollectionMigrationName): Promise<void> {
    this.setCollectionMigrationState(name, { status: 'running' });

    try {
      const result = await this.migrationRunners[name]((progress) =>
        this.setCollectionMigrationState(name, {
          status: 'running',
          result: progress,
        }),
      );

      this.setCollectionMigrationState(name, { status: 'done', result });
    } catch (error) {
      console.error(`Failed to run the ${name} migration: `, error);

      this.setCollectionMigrationState(name, { status: 'failed' });
    }
  }

  private setCollectionMigrationState(
    name: CollectionMigrationName,
    state: CollectionMigrationState,
  ): void {
    this.collectionMigrationStates.update((states) => ({
      ...states,
      [name]: state,
    }));
  }

  async clusterRestaurantCandidateForBite(bite: Bite): Promise<void> {
    await this.dataAccess.clusterRestaurantCandidateForBite(bite);
  }

  async backfillBiteAddress(bite: Bite): Promise<void> {
    await this.dataAccess.backfillBiteAddress(bite);
  }

  async migrateBiteImage(bite: Bite): Promise<void> {
    await this.dataAccess.migrateBiteImage(bite);
  }

  async addGeohashToBite(bite: Bite): Promise<void> {
    await this.dataAccess.addGeohashToBite(bite);
  }

  /**
   * Announces the released version to one store's installations.
   *
   * A failure is kept as state rather than rethrown: this page is the only
   * place the announcement is triggered from, and an operator who just pressed
   * the button needs to see that nothing went out, not a console error.
   */
  async sendNewVersionNotification(platform: ReleasePlatform): Promise<void> {
    this.newVersionNotificationState.set({ platform, status: 'sending' });

    try {
      const result = await this.dataAccess.sendNewVersionNotification(platform);

      this.newVersionNotificationState.set({
        platform,
        status: 'sent',
        result,
      });
    } catch (error) {
      console.error('Failed to send the new version notification: ', error);

      this.newVersionNotificationState.set({ platform, status: 'failed' });
    }
  }

  /** Reads whether the year-end recap is open, and since when. */
  async loadYearRecapOpening(): Promise<void> {
    try {
      this.yearRecapOpeningState.set(
        toYearRecapOpeningState(
          await this.dataAccess.readYearRecapStatus(),
          Date.now(),
        ),
      );
    } catch (error) {
      console.error('Failed to read the year-end recap: ', error);

      this.yearRecapOpeningState.set({ status: 'unknown' });
    }
  }

  /**
   * Opens the year-end recap for every platform (issue #2551). Like the
   * announcement, a failure is kept as state for the operator to see.
   */
  async openYearRecap(): Promise<void> {
    this.yearRecapOpeningState.set({ status: 'opening' });

    try {
      const { year, opensAtTimestamp } = await this.dataAccess.openYearRecap();

      this.yearRecapOpeningState.set({
        status: 'open',
        year,
        opensAtTimestamp,
      });
    } catch (error) {
      console.error('Failed to open the year-end recap: ', error);

      this.yearRecapOpeningState.set({ status: 'failed' });
    }
  }

  logout(): void {
    this.dataAccess.logout();
  }
}
