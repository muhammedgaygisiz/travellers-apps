import { TestBed } from '@angular/core/testing';
import { MigrationsDataAccessService } from 'bite-tribe-admin/migrations-data-access';
import { MigrationsService } from '../migrations.service';

const aDataAccess = (
  override: Partial<MigrationsDataAccessService> = {},
): Partial<MigrationsDataAccessService> => ({
  bites: vi.fn(),
  addressBackfillBites: vi.fn(),
  restaurantClusteringEligibleBites: vi.fn(),
  sendNewVersionNotification: vi.fn(),
  backfillReviewTimestamps: vi.fn(),
  backfillMenuItemIds: vi.fn(),
  ...override,
});

const configure = (
  dataAccess: Partial<MigrationsDataAccessService>,
): MigrationsService => {
  TestBed.configureTestingModule({
    providers: [
      MigrationsService,
      { provide: MigrationsDataAccessService, useValue: dataAccess },
    ],
  });

  return TestBed.inject(MigrationsService);
};

describe(MigrationsService.name, () => {
  beforeEach(() => {
    TestBed.resetTestingModule();
  });

  describe('the year-end recap (issue #2551)', () => {
    const OPENS = Date.parse('2026-12-29T09:00:00+01:00');
    const CLOSES = Date.parse('2027-02-01T00:00:00+01:00');

    beforeEach(() =>
      vi.spyOn(console, 'error').mockImplementation(() => undefined),
    );
    afterEach(() => vi.useRealTimers());

    const loadAt = async (
      now: string,
      stored: unknown,
    ): Promise<MigrationsService> => {
      vi.useFakeTimers({ now: Date.parse(now) });
      const service = configure(
        aDataAccess({
          readYearRecapStatus: vi.fn().mockResolvedValue(stored),
        } as Partial<MigrationsDataAccessService>),
      );

      await service.loadYearRecapOpening();

      return service;
    };

    it('shows since when an opened recap is open', async () => {
      const service = await loadAt('2026-12-30T10:00:00+01:00', {
        year: 2026,
        opensAtTimestamp: OPENS,
        closesAtTimestamp: CLOSES,
      });

      expect(service.yearRecapOpening()).toEqual({
        status: 'open',
        year: 2026,
        opensAtTimestamp: OPENS,
      });
    });

    it.each([
      ['nobody opened it', { year: 2026, closesAtTimestamp: CLOSES }],
      ['there is no document', undefined],
    ])('shows it closed while %s', async (_label, stored) => {
      const service = await loadAt('2026-12-30T10:00:00+01:00', stored);

      expect(service.yearRecapOpening()).toEqual({ status: 'closed' });
    });

    it("shows last year's recap closed once January has ended", async () => {
      const service = await loadAt('2027-02-01T00:00:00+01:00', {
        year: 2026,
        opensAtTimestamp: OPENS,
        closesAtTimestamp: CLOSES,
      });

      expect(service.yearRecapOpening()).toEqual({ status: 'closed' });
    });

    it('opens the recap and shows since when', async () => {
      let release: (() => void) | undefined;
      const openYearRecap = vi.fn(
        () =>
          new Promise((resolve) => {
            release = (): void =>
              resolve({
                year: 2026,
                opensAtTimestamp: OPENS,
                closesAtTimestamp: CLOSES,
                alreadyOpen: false,
              });
          }),
      );
      const service = configure(
        aDataAccess({ openYearRecap } as Partial<MigrationsDataAccessService>),
      );

      const pending = service.openYearRecap();

      expect(service.yearRecapOpening()).toEqual({ status: 'opening' });
      release?.();
      await pending;

      expect(service.yearRecapOpening()).toEqual({
        status: 'open',
        year: 2026,
        opensAtTimestamp: OPENS,
      });
    });

    it('does not claim to know when the recap cannot be read', async () => {
      const service = configure(
        aDataAccess({
          readYearRecapStatus: vi.fn().mockRejectedValue(new Error('offline')),
        } as Partial<MigrationsDataAccessService>),
      );

      await service.loadYearRecapOpening();

      expect(service.yearRecapOpening()).toEqual({ status: 'unknown' });
    });

    it('reports a refused opening', async () => {
      const service = configure(
        aDataAccess({
          openYearRecap: vi.fn().mockRejectedValue(new Error('refused')),
        } as Partial<MigrationsDataAccessService>),
      );

      await service.openYearRecap();

      expect(service.yearRecapOpening()).toEqual({ status: 'failed' });
    });
  });

  describe('sendNewVersionNotification', () => {
    it('should report nothing before an announcement was triggered', () => {
      const service = configure(aDataAccess());

      expect(service.newVersionNotification()).toBeNull();
    });

    it('should mark the announcement as in flight while it is sending', async () => {
      let release: (() => void) | undefined;
      const sendNewVersionNotification = vi.fn(
        () =>
          new Promise((resolve) => {
            release = (): void =>
              resolve({ platform: 'ios', tokenCount: 3, userCount: 5 });
          }),
      );
      const service = configure(
        aDataAccess({
          sendNewVersionNotification,
        } as Partial<MigrationsDataAccessService>),
      );

      const pending = service.sendNewVersionNotification('ios');

      expect(service.newVersionNotification()).toEqual({
        platform: 'ios',
        status: 'sending',
      });

      release?.();
      await pending;
    });

    it('should keep the reach of a finished announcement', async () => {
      const service = configure(
        aDataAccess({
          sendNewVersionNotification: vi.fn().mockResolvedValue({
            platform: 'android',
            tokenCount: 3,
            userCount: 5,
          }),
        } as Partial<MigrationsDataAccessService>),
      );

      await service.sendNewVersionNotification('android');

      expect(service.newVersionNotification()).toEqual({
        platform: 'android',
        status: 'sent',
        result: { platform: 'android', tokenCount: 3, userCount: 5 },
      });
    });

    it('should surface a failure as state instead of rethrowing', async () => {
      // The page is the only trigger, so a rejected call has to end up
      // somewhere the operator can see it.
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const service = configure(
        aDataAccess({
          sendNewVersionNotification: vi
            .fn()
            .mockRejectedValue(new Error('unavailable')),
        } as Partial<MigrationsDataAccessService>),
      );

      await expect(
        service.sendNewVersionNotification('ios'),
      ).resolves.toBeUndefined();

      expect(service.newVersionNotification()).toEqual({
        platform: 'ios',
        status: 'failed',
      });
    });
  });

  describe('runCollectionMigration', () => {
    it('should report nothing before any migration was started', () => {
      const service = configure(aDataAccess());

      expect(service.collectionMigrations()).toEqual({});
    });

    it('should call the callable the migration name stands for', async () => {
      const backfillReviewTimestamps = vi.fn().mockResolvedValue({
        processed: 12,
        filled: 4,
        skipped: 7,
        unresolvable: 1,
      });
      const service = configure(
        aDataAccess({
          backfillReviewTimestamps,
        } as Partial<MigrationsDataAccessService>),
      );

      await service.runCollectionMigration('review-timestamps');

      expect(backfillReviewTimestamps).toHaveBeenCalledTimes(1);
    });

    it('should mark a migration as in flight while it runs', async () => {
      let release: (() => void) | undefined;
      const service = configure(
        aDataAccess({
          backfillReviewTimestamps: vi.fn(
            () =>
              new Promise((resolve) => {
                release = (): void => resolve({ processed: 0 });
              }),
          ),
        } as Partial<MigrationsDataAccessService>),
      );

      const pending = service.runCollectionMigration('review-timestamps');

      expect(service.collectionMigrations()).toEqual({
        'review-timestamps': { status: 'running' },
      });

      release?.();
      await pending;
    });

    it('should keep the counts a finished migration reported', async () => {
      const result = {
        processed: 12,
        filled: 4,
        skipped: 7,
        unresolvable: 1,
      };
      const service = configure(
        aDataAccess({
          backfillReviewTimestamps: vi.fn().mockResolvedValue(result),
        } as Partial<MigrationsDataAccessService>),
      );

      await service.runCollectionMigration('review-timestamps');

      expect(service.collectionMigrations()).toEqual({
        'review-timestamps': { status: 'done', result },
      });
    });

    it('should surface a failure as state instead of rethrowing', async () => {
      // Same reasoning as the release announcement: this page is the only
      // trigger, so a rejected call has to end up where the operator can see it.
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const service = configure(
        aDataAccess({
          backfillReviewTimestamps: vi
            .fn()
            .mockRejectedValue(new Error('unavailable')),
        } as Partial<MigrationsDataAccessService>),
      );

      await expect(
        service.runCollectionMigration('review-timestamps'),
      ).resolves.toBeUndefined();

      expect(service.collectionMigrations()).toEqual({
        'review-timestamps': { status: 'failed' },
      });
    });

    /**
     * The second registered migration (issue #1099), covered here for the same
     * reason the first is: the runner map is the whole of what "registering a
     * migration is a name and a runner" means, and a name wired to the wrong
     * callable is invisible until an operator presses the button.
     */
    it('should call the menu id backfill for its own name', async () => {
      const result = {
        processed: 4,
        updated: 2,
        skipped: 2,
        categories: 3,
        items: 9,
      };
      const backfillMenuItemIds = vi.fn().mockResolvedValue(result);
      const backfillReviewTimestamps = vi.fn();
      const service = configure(
        aDataAccess({
          backfillMenuItemIds,
          backfillReviewTimestamps,
        } as Partial<MigrationsDataAccessService>),
      );

      await service.runCollectionMigration('menu-item-ids');

      expect(backfillMenuItemIds).toHaveBeenCalledTimes(1);
      expect(backfillReviewTimestamps).not.toHaveBeenCalled();
      expect(service.collectionMigrations()).toEqual({
        'menu-item-ids': { status: 'done', result },
      });
    });

    it('should call the restaurant owner migration for its own name', async () => {
      const result = { processed: 3, migrated: 2, skipped: 1, conflicting: 0 };
      const migrateRestaurantOwnerIds = vi.fn().mockResolvedValue(result);
      const backfillMenuItemIds = vi.fn();
      const service = configure(
        aDataAccess({
          migrateRestaurantOwnerIds,
          backfillMenuItemIds,
        } as Partial<MigrationsDataAccessService>),
      );

      await service.runCollectionMigration('restaurant-owner-ids');

      expect(migrateRestaurantOwnerIds).toHaveBeenCalledTimes(1);
      expect(backfillMenuItemIds).not.toHaveBeenCalled();
      expect(service.collectionMigrations()).toEqual({
        'restaurant-owner-ids': { status: 'done', result },
      });
    });

    it('should call the dietary disputes-only migration for its own name', async () => {
      const result = { processed: 2, migrated: 1, skipped: 1 };
      const migrateDietaryVotesToDisputesOnly = vi
        .fn()
        .mockResolvedValue(result);
      const service = configure(
        aDataAccess({
          migrateDietaryVotesToDisputesOnly,
        } as Partial<MigrationsDataAccessService>),
      );

      await service.runCollectionMigration('dietary-disputes-only');

      expect(migrateDietaryVotesToDisputesOnly).toHaveBeenCalledTimes(1);
      expect(service.collectionMigrations()).toEqual({
        'dietary-disputes-only': { status: 'done', result },
      });
    });

    it('should call the Bite image status backfill for its own name', async () => {
      const result = { inspected: 3, uploaded: 1, failed: 1, skipped: 1 };
      const backfillBiteImageStatus = vi.fn().mockResolvedValue(result);
      const service = configure(
        aDataAccess({
          backfillBiteImageStatus,
        } as Partial<MigrationsDataAccessService>),
      );

      await service.runCollectionMigration('bite-image-status');

      expect(backfillBiteImageStatus).toHaveBeenCalledTimes(1);
      expect(service.collectionMigrationState('bite-image-status')).toEqual({
        status: 'done',
        result,
      });
    });

    it('should call the follower acceptance backfill for its own name', async () => {
      const result = { processed: 10, private: 3, stamped: 7 };
      const backfillFollowerAcceptance = vi.fn().mockResolvedValue(result);
      const service = configure(
        aDataAccess({
          backfillFollowerAcceptance,
        } as Partial<MigrationsDataAccessService>),
      );

      await service.runCollectionMigration('follower-acceptance');

      expect(backfillFollowerAcceptance).toHaveBeenCalledTimes(1);
      expect(service.collectionMigrationState('follower-acceptance')).toEqual({
        status: 'done',
        result,
      });
    });

    // The stored-photo backfill's two passes are two names on one callable
    // (issue #2143), each with its own state.
    it('should run the stored-photo backfill in the pass its name stands for', async () => {
      const result = {
        checked: 4,
        passed: 3,
        refused: 1,
        unavailable: 0,
        skipped: 2,
      };
      const runImageModerationBackfill = vi.fn().mockResolvedValue(result);
      const service = configure(
        aDataAccess({
          runImageModerationBackfill,
        } as Partial<MigrationsDataAccessService>),
      );

      await service.runCollectionMigration('image-moderation-report');
      await service.runCollectionMigration('image-moderation-backfill');

      expect(runImageModerationBackfill.mock.calls).toEqual([
        ['report'],
        ['apply'],
      ]);
      expect(
        service.collectionMigrationState('image-moderation-report'),
      ).toEqual({ status: 'done', result });
      expect(
        service.collectionMigrationState('image-moderation-backfill'),
      ).toEqual({ status: 'done', result });
    });

    // The timeline back-fill spans several calls (issue #2386): the counts
    // after each page are kept as the running state, so the page shows
    // progress before the run ends.
    it('should keep the progress of the timeline back-fill while it runs', async () => {
      let reportProgress:
        ((progress: Record<string, number>) => void) | undefined;
      let finish: (() => void) | undefined;
      const final = { users: 30, follows: 6, entries: 42 };
      const backfillTimelines = vi.fn(
        (_dryRun: boolean, onProgress: typeof reportProgress) =>
          new Promise((resolve) => {
            reportProgress = onProgress;
            finish = (): void => resolve(final);
          }),
      );
      const service = configure(
        aDataAccess({
          backfillTimelines,
        } as unknown as Partial<MigrationsDataAccessService>),
      );

      const pending = service.runCollectionMigration(
        'timeline-backfill-dry-run',
      );

      reportProgress?.({ users: 25, follows: 4, entries: 30 });

      expect(
        service.collectionMigrationState('timeline-backfill-dry-run'),
      ).toEqual({
        status: 'running',
        result: { users: 25, follows: 4, entries: 30 },
      });

      finish?.();
      await pending;

      expect(backfillTimelines.mock.calls[0][0]).toBe(true);
      expect(
        service.collectionMigrationState('timeline-backfill-dry-run'),
      ).toEqual({ status: 'done', result: final });
      expect(
        service.collectionMigrationState('timeline-backfill'),
      ).toBeUndefined();
    });

    it('should run the timeline back-fill for real under its own name', async () => {
      const backfillTimelines = vi
        .fn()
        .mockResolvedValue({ users: 1, follows: 1, entries: 1 });
      const service = configure(
        aDataAccess({
          backfillTimelines,
        } as Partial<MigrationsDataAccessService>),
      );

      await service.runCollectionMigration('timeline-backfill');

      expect(backfillTimelines.mock.calls[0][0]).toBe(false);
    });

    it('should call the Bite countries rebuild for its own name', async () => {
      const result = { countries: 12 };
      const rebuildBiteCountries = vi.fn().mockResolvedValue(result);
      const service = configure(
        aDataAccess({
          rebuildBiteCountries,
        } as Partial<MigrationsDataAccessService>),
      );

      await service.runCollectionMigration('bite-countries');

      expect(rebuildBiteCountries).toHaveBeenCalledTimes(1);
      expect(service.collectionMigrationState('bite-countries')).toEqual({
        status: 'done',
        result,
      });
    });

    /**
     * Each migration holds its own state, so one long run does not block or
     * overwrite another - the contract in `UC - Run Operational Migrations`,
     * which only became checkable once a second migration existed.
     */
    it('should keep the two migrations states apart', async () => {
      const service = configure(
        aDataAccess({
          backfillReviewTimestamps: vi.fn().mockResolvedValue({ processed: 1 }),
          backfillMenuItemIds: vi.fn().mockResolvedValue({ processed: 2 }),
        } as Partial<MigrationsDataAccessService>),
      );

      await service.runCollectionMigration('review-timestamps');
      await service.runCollectionMigration('menu-item-ids');

      expect(service.collectionMigrations()).toEqual({
        'review-timestamps': { status: 'done', result: { processed: 1 } },
        'menu-item-ids': { status: 'done', result: { processed: 2 } },
      });
      expect(service.collectionMigrationState('menu-item-ids')).toEqual({
        status: 'done',
        result: { processed: 2 },
      });
    });
  });
});
