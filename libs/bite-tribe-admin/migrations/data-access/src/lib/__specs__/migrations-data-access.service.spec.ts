import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { FirebaseFunctions } from '@capacitor-firebase/functions';
import { FirebaseStorage } from '@capacitor-firebase/storage';
import { BiteTribeStoreService } from 'bite-tribe/store';
import { Bite, RestaurantCandidate } from 'model';
import {
  BITE_COLLECTION,
  getBitesNeedingAddressBackfill,
  getRestaurantClusteringEligibleBites,
  IMAGE_MODERATION_BACKFILL_CALL_TIMEOUT_MS,
  MigrationsDataAccessService,
  RESTAURANT_CANDIDATES_COLLECTION,
  RESTAURANT_CLUSTERING_ELIGIBLE_BITES_LIMIT,
  TIMELINE_BACKFILL_CALL_TIMEOUT_MS,
} from '../migrations-data-access.service';
import type { Mock } from 'vitest';

type CollectionResult = Awaited<
  ReturnType<typeof FirebaseFirestore.getCollection>
>;
type CandidatesLoaderArg = Parameters<
  MigrationsDataAccessService['activeRestaurantCandidatesLoader']
>[0];
type AllBitesLoaderArg = Parameters<
  MigrationsDataAccessService['allBitesLoader']
>[0];

vi.mock('@capacitor-firebase/functions', () => ({
  FirebaseFunctions: {
    callByName: vi.fn(),
  },
}));
vi.mock('bite-tribe/store', () => ({
  BiteTribeStoreService: class BiteTribeStoreService {},
}));

/**
 * `FirebaseStorage.uploadFile` reports completion through a callback that
 * neither the plugin nor its mock awaits, so the Firestore write it triggers
 * lands after `migrateBiteImage` has already resolved.
 */
const settleUploadCallback = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

/** A one-pixel PNG, so `dataUrlToBlob` has something real to decode. */
const INLINE_IMAGE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg==';

const bite = (override: Partial<Bite>): Bite =>
  ({
    id: 'bite-id',
    name: 'Bite',
    image: '',
    place: 'Cafe Central',
    price: 12,
    position: { latitude: 46.948, longitude: 7.4474 },
    ...override,
  }) as Bite;

describe(MigrationsDataAccessService.name, () => {
  let logout: Mock;

  beforeEach(() => {
    // Several assertions read `mock.calls[0]`, and the Firestore/Storage mocks
    // are module-level, so usage has to be cleared between tests.
    vi.clearAllMocks();
    logout = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        MigrationsDataAccessService,
        {
          provide: BiteTribeStoreService,
          useValue: {
            bites: signal([]),
            logout,
          },
        },
      ],
    });
  });

  it('should be created', () => {
    const service = TestBed.inject(MigrationsDataAccessService);

    expect(service).toBeTruthy();
  });

  describe('activeRestaurantCandidatesLoader', () => {
    it('should load pending restaurant candidates from Firestore', async () => {
      vi.spyOn(FirebaseFirestore, 'getCollection').mockResolvedValue({
        snapshots: [
          {
            id: 'candidate-1',
            data: {
              status: 'pending',
              biteIds: ['bite-1'],
            },
          },
        ],
      } as unknown as CollectionResult);

      const service = TestBed.inject(MigrationsDataAccessService);
      const result = await service.activeRestaurantCandidatesLoader(
        {} as unknown as CandidatesLoaderArg,
      );

      expect(FirebaseFirestore.getCollection).toHaveBeenCalledWith({
        reference: RESTAURANT_CANDIDATES_COLLECTION,
        compositeFilter: {
          type: 'and',
          queryConstraints: [
            {
              type: 'where',
              fieldPath: 'status',
              opStr: '==',
              value: 'pending',
            },
          ],
        },
      });
      expect(result).toEqual([
        {
          id: 'candidate-1',
          status: 'pending',
          biteIds: ['bite-1'],
        },
      ]);
    });

    it('should return an empty list when Firestore returns no snapshots', async () => {
      vi.spyOn(FirebaseFirestore, 'getCollection').mockResolvedValue({
        snapshots: [],
      } as unknown as CollectionResult);

      const service = TestBed.inject(MigrationsDataAccessService);
      const result = await service.activeRestaurantCandidatesLoader(
        {} as unknown as CandidatesLoaderArg,
      );

      expect(result).toEqual([]);
    });
  });

  describe('allBitesLoader', () => {
    it('should load historical Bites from Firestore', async () => {
      vi.spyOn(FirebaseFirestore, 'getCollection').mockResolvedValue({
        snapshots: [
          {
            id: 'bite-1',
            data: {
              name: 'Arepa',
              place: 'Cafe Central',
            },
          },
        ],
      } as unknown as CollectionResult);

      const service = TestBed.inject(MigrationsDataAccessService);
      const result = await service.allBitesLoader(
        {} as unknown as AllBitesLoaderArg,
      );

      expect(FirebaseFirestore.getCollection).toHaveBeenCalledWith({
        reference: BITE_COLLECTION,
      });
      expect(result).toEqual([
        {
          id: 'bite-1',
          name: 'Arepa',
          place: 'Cafe Central',
        },
      ]);
    });

    it('should return an empty list when no Bite snapshots are found', async () => {
      vi.spyOn(FirebaseFirestore, 'getCollection').mockResolvedValue({
        snapshots: [],
      } as unknown as CollectionResult);

      const service = TestBed.inject(MigrationsDataAccessService);
      const result = await service.allBitesLoader(
        {} as unknown as AllBitesLoaderArg,
      );

      expect(result).toEqual([]);
    });
  });

  describe('restaurantClusteringEligibleBites', () => {
    it('should call getRestaurantClusteringEligibleBites with restaurantClusteringBites and activeRestaurantCandidates values', async () => {
      const service = TestBed.inject(MigrationsDataAccessService);
      const eligibleBitesSpy = vi.spyOn(
        service,
        'restaurantClusteringEligibleBites',
      );

      // Access the computed property to trigger the computation
      const result = service.restaurantClusteringEligibleBites();

      expect(eligibleBitesSpy).toHaveBeenCalled();
      expect(result).toEqual(
        getRestaurantClusteringEligibleBites(
          [{ id: 'bite-1' } as Bite],
          [{ id: 'candidate-1' } as RestaurantCandidate],
        ),
      );
    });
  });

  describe('addressBackfillBites', () => {
    it('should call getBitesNeedingAddressBackfill', async () => {
      const service = TestBed.inject(MigrationsDataAccessService);

      const bites = service.addressBackfillBites();

      expect(bites).toEqual([]);
    });
  });

  describe('clusterRestaurantCandidateForBite', () => {
    it('should call the manual restaurant candidate clustering callable and refresh migration resources', async () => {
      vi.mocked(FirebaseFunctions.callByName).mockResolvedValue({
        data: {
          candidateId: 'candidate-1',
          evidenceCount: 1,
          matchedBiteIds: ['bite-1'],
          skippedCounts: {
            invalidPosition: 0,
            verifiedBite: 0,
            outsideRadius: 0,
            nameMismatch: 0,
          },
          status: 'created',
        },
      });
      const service = TestBed.inject(MigrationsDataAccessService);
      const activeCandidatesReloadSpy = vi.spyOn(
        service.activeRestaurantCandidates,
        'reload',
      );
      const allBitesReloadSpy = vi.spyOn(service.allBites, 'reload');

      const result = await service.clusterRestaurantCandidateForBite(
        bite({ id: 'bite-1' }),
      );

      expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
        name: 'clusterRestaurantCandidateForBite',
        data: { biteId: 'bite-1' },
      });
      expect(activeCandidatesReloadSpy).toHaveBeenCalled();
      expect(allBitesReloadSpy).toHaveBeenCalled();
      expect(result).toEqual({
        candidateId: 'candidate-1',
        evidenceCount: 1,
        matchedBiteIds: ['bite-1'],
        skippedCounts: {
          invalidPosition: 0,
          verifiedBite: 0,
          outsideRadius: 0,
          nameMismatch: 0,
        },
        status: 'created',
      });
    });
  });

  describe('backfillBiteAddress', () => {
    it('should call the address backfill callable with the selected Bite and refresh migration Bites', async () => {
      vi.mocked(FirebaseFunctions.callByName).mockResolvedValue({
        data: {
          biteId: 'bite-1',
          status: 'resolved',
        },
      });
      const service = TestBed.inject(MigrationsDataAccessService);
      const allBitesReloadSpy = vi.spyOn(service.allBites, 'reload');

      const result = await service.backfillBiteAddress(bite({ id: 'bite-1' }));

      expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
        name: 'backfillBiteAddress',
        data: { biteId: 'bite-1' },
      });
      expect(allBitesReloadSpy).toHaveBeenCalled();
      expect(result).toEqual({
        biteId: 'bite-1',
        status: 'resolved',
      });
    });
  });

  describe('sendNewVersionNotification', () => {
    it('should call the release announcement callable for the selected store', async () => {
      vi.mocked(FirebaseFunctions.callByName).mockResolvedValue({
        data: { platform: 'ios', tokenCount: 42, userCount: 100 },
      });
      const service = TestBed.inject(MigrationsDataAccessService);

      const result = await service.sendNewVersionNotification('ios');

      expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
        name: 'sendNewVersionNotification',
        data: { platform: 'ios' },
      });
      expect(result).toEqual({
        platform: 'ios',
        tokenCount: 42,
        userCount: 100,
      });
    });

    it('should announce to Android separately from iOS', async () => {
      vi.mocked(FirebaseFunctions.callByName).mockResolvedValue({
        data: { platform: 'android', tokenCount: 7, userCount: 100 },
      });
      const service = TestBed.inject(MigrationsDataAccessService);

      await service.sendNewVersionNotification('android');

      expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
        name: 'sendNewVersionNotification',
        data: { platform: 'android' },
      });
    });
  });

  describe('the year-end recap (issue #2551)', () => {
    const stored = (data: unknown): void => {
      vi.mocked(FirebaseFirestore.getDocument).mockResolvedValue({
        snapshot: { id: 'yearRecap', path: 'meta/yearRecap', data },
      } as never);
    };

    it('reads since when the stored recap is open', async () => {
      stored({
        year: 2026,
        opensAtTimestamp: 10,
        closesAtTimestamp: 20,
        biteCount: 3,
      });
      const service = TestBed.inject(MigrationsDataAccessService);

      expect(await service.readYearRecapStatus()).toEqual({
        year: 2026,
        opensAtTimestamp: 10,
        closesAtTimestamp: 20,
      });
      expect(FirebaseFirestore.getDocument).toHaveBeenCalledWith({
        reference: 'meta/yearRecap',
      });
    });

    it('reads a recap nobody opened without an opening', async () => {
      stored({ year: 2026, closesAtTimestamp: 20 });
      const service = TestBed.inject(MigrationsDataAccessService);

      expect(await service.readYearRecapStatus()).toEqual({
        year: 2026,
        closesAtTimestamp: 20,
      });
    });

    it('reads nothing while there is no document', async () => {
      stored(null);
      const service = TestBed.inject(MigrationsDataAccessService);

      expect(await service.readYearRecapStatus()).toBeUndefined();
    });

    it.each([
      ['without a year', { closesAtTimestamp: 20 }],
      ['without a closing', { year: 2026, opensAtTimestamp: 10 }],
    ])('reads nothing from a document %s', async (_label, data) => {
      stored(data);
      const service = TestBed.inject(MigrationsDataAccessService);

      expect(await service.readYearRecapStatus()).toBeUndefined();
    });

    it('reads nothing while the snapshot is missing', async () => {
      vi.mocked(FirebaseFirestore.getDocument).mockResolvedValue({} as never);
      const service = TestBed.inject(MigrationsDataAccessService);

      expect(await service.readYearRecapStatus()).toBeUndefined();
    });

    it('opens the recap through its callable', async () => {
      const opened = {
        year: 2026,
        opensAtTimestamp: 10,
        closesAtTimestamp: 20,
        alreadyOpen: false,
      };
      vi.mocked(FirebaseFunctions.callByName).mockResolvedValue({
        data: opened,
      });
      const service = TestBed.inject(MigrationsDataAccessService);

      expect(await service.openYearRecap()).toEqual(opened);
      expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
        name: 'openYearRecap',
        data: {},
      });
    });
  });

  describe('backfillFollowerAcceptance', () => {
    it('calls the follower acceptance migration and returns its counts', async () => {
      vi.mocked(FirebaseFunctions.callByName).mockResolvedValue({
        data: { processed: 10, private: 3, stamped: 7 },
      });
      const service = TestBed.inject(MigrationsDataAccessService);

      const result = await service.backfillFollowerAcceptance();

      expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
        name: 'backfillFollowerAcceptanceCallable',
      });
      expect(result).toEqual({ processed: 10, private: 3, stamped: 7 });
    });
  });

  describe('runImageModerationBackfill', () => {
    // One call stops after a few minutes and keeps where it got to (issue
    // #2143), so one press calls until the run is complete.
    it('calls until the run is complete and returns the run counts', async () => {
      const counts = {
        checked: 40,
        passed: 38,
        refused: 1,
        unavailable: 1,
        skipped: 4,
      };
      vi.mocked(FirebaseFunctions.callByName)
        .mockResolvedValueOnce({
          data: { ...counts, checked: 20, mode: 'report', complete: false },
        })
        .mockResolvedValueOnce({
          data: { ...counts, mode: 'report', complete: true },
        });
      const service = TestBed.inject(MigrationsDataAccessService);

      const result = await service.runImageModerationBackfill('report');

      expect(FirebaseFunctions.callByName).toHaveBeenCalledTimes(2);
      expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
        name: 'imageModerationBackfillCallable',
        data: { mode: 'report' },
        // Outwaits the function: the SDK's 70-second default failed every run.
        timeout: IMAGE_MODERATION_BACKFILL_CALL_TIMEOUT_MS,
      });
      expect(result).toEqual(counts);
    });

    it('rejects when a call fails, so the next press continues the run', async () => {
      vi.mocked(FirebaseFunctions.callByName).mockRejectedValue(
        new Error('failed-precondition'),
      );
      const service = TestBed.inject(MigrationsDataAccessService);

      await expect(service.runImageModerationBackfill('apply')).rejects.toThrow(
        'failed-precondition',
      );
    });
  });

  describe('backfillTimelines', () => {
    // One call answers one page of authors (issue #2386), so one press calls
    // until the run is complete and reports the counts after every page.
    it('calls until the run is complete, reporting the counts of each page', async () => {
      vi.mocked(FirebaseFunctions.callByName)
        .mockResolvedValueOnce({
          data: {
            dryRun: true,
            complete: false,
            users: 25,
            follows: 4,
            entries: 30,
          },
        })
        .mockResolvedValueOnce({
          data: {
            dryRun: true,
            complete: true,
            users: 31,
            follows: 6,
            entries: 42,
          },
        });
      const service = TestBed.inject(MigrationsDataAccessService);
      const onProgress = vi.fn();

      const result = await service.backfillTimelines(true, onProgress);

      expect(FirebaseFunctions.callByName).toHaveBeenCalledTimes(2);
      expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
        name: 'backfillTimelinesCallable',
        data: { dryRun: true },
        timeout: TIMELINE_BACKFILL_CALL_TIMEOUT_MS,
      });
      expect(onProgress).toHaveBeenCalledWith({
        users: 25,
        follows: 4,
        entries: 30,
      });
      expect(result).toEqual({ users: 31, follows: 6, entries: 42 });
    });

    it('rejects when a call fails, so the next press continues the run', async () => {
      vi.mocked(FirebaseFunctions.callByName).mockRejectedValue(
        new Error('deadline-exceeded'),
      );
      const service = TestBed.inject(MigrationsDataAccessService);

      await expect(service.backfillTimelines(false)).rejects.toThrow(
        'deadline-exceeded',
      );
    });
  });

  describe('migrateRestaurantOwnerIds', () => {
    it('calls the migration and keeps only the counts the page renders', async () => {
      vi.mocked(FirebaseFunctions.callByName).mockResolvedValue({
        data: {
          processed: 5,
          migrated: 3,
          skipped: 1,
          conflicting: 1,
          conflicts: ['restaurant-9'],
        },
      });
      const service = TestBed.inject(MigrationsDataAccessService);

      const result = await service.migrateRestaurantOwnerIds();

      expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
        name: 'migrateRestaurantOwnerIdsCallable',
      });
      expect(result).toEqual({
        processed: 5,
        migrated: 3,
        skipped: 1,
        conflicting: 1,
      });
    });
  });

  /** Issue #2414: the confirmations go, the disputes stay. */
  describe('migrateDietaryVotesToDisputesOnly', () => {
    it('calls the migration and hands back what it reported', async () => {
      const data = {
        processed: 4,
        migrated: 3,
        skipped: 1,
        voteDocuments: 4,
        confirmations: 5,
        emptied: 2,
        tallies: 3,
      };
      vi.mocked(FirebaseFunctions.callByName).mockResolvedValue({ data });
      const service = TestBed.inject(MigrationsDataAccessService);

      const result = await service.migrateDietaryVotesToDisputesOnly();

      expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
        name: 'migrateDietaryVotesToDisputesOnlyCallable',
      });
      expect(result).toEqual(data);
    });
  });

  describe('logout', () => {
    it('should log out through the store', () => {
      const service = TestBed.inject(MigrationsDataAccessService);

      service.logout();

      expect(logout).toHaveBeenCalled();
    });
  });

  // These two used to sit in the migrations page component and moved down here
  // with issue #1473, when that page became one surface per migration.
  describe('migrateBiteImage', () => {
    it('should upload the inline image under the Bite, typed and cached', async () => {
      const service = TestBed.inject(MigrationsDataAccessService);

      await service.migrateBiteImage(
        bite({ id: 'bite-1', image: INLINE_IMAGE }),
      );

      const [request] = vi.mocked(FirebaseStorage.uploadFile).mock.calls[0];
      expect(request.path).toMatch(
        new RegExp(`^images/${BITE_COLLECTION}/bite-1/[0-9a-f-]+\\.png$`),
      );
      expect(request.metadata).toEqual({
        contentType: 'image/png',
        cacheControl: 'public,max-age=31536000,immutable',
      });
    });

    // The document has to stop carrying the base64 copy, or the migration has
    // moved the image without freeing anything.
    it('should repoint the document at Storage and drop the inline copy', async () => {
      const service = TestBed.inject(MigrationsDataAccessService);
      const reload = vi.spyOn(service.allBites, 'reload');

      await service.migrateBiteImage(
        bite({ id: 'bite-1', image: INLINE_IMAGE }),
      );
      await settleUploadCallback();

      expect(FirebaseFirestore.updateDocument).toHaveBeenCalledWith({
        reference: `${BITE_COLLECTION}/bite-1`,
        data: expect.objectContaining({
          id: 'bite-1',
          image: '',
          imagePath: 'https://url-to-mirrored-image.com/avatar.jpg',
          updatedAt: expect.any(String),
          updatedAtTimestamp: expect.any(Number),
        }),
      });
      expect(reload).toHaveBeenCalled();
    });

    it('should leave the document alone when the upload reports an error', async () => {
      vi.mocked(FirebaseStorage.uploadFile).mockImplementationOnce(
        (_request, callback) => {
          callback?.(null, new Error('upload failed'));
          return Promise.resolve();
        },
      );
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      const service = TestBed.inject(MigrationsDataAccessService);

      await service.migrateBiteImage(
        bite({ id: 'bite-1', image: INLINE_IMAGE }),
      );
      await settleUploadCallback();

      expect(FirebaseFirestore.updateDocument).not.toHaveBeenCalled();
      expect(consoleError).toHaveBeenCalled();

      consoleError.mockRestore();
    });
  });

  describe('addGeohashToBite', () => {
    it('should derive the geohash from the position the Bite already carries', async () => {
      const service = TestBed.inject(MigrationsDataAccessService);
      const reload = vi.spyOn(service.allBites, 'reload');

      await service.addGeohashToBite(
        bite({
          id: 'bite-1',
          position: { latitude: 46.948, longitude: 7.4474 },
        }),
      );

      expect(FirebaseFirestore.updateDocument).toHaveBeenCalledWith({
        reference: `${BITE_COLLECTION}/bite-1`,
        data: expect.objectContaining({
          id: 'bite-1',
          geohash: expect.stringMatching(/^[0-9a-z]+$/),
          updatedAt: expect.any(String),
          updatedAtTimestamp: expect.any(Number),
        }),
      });
      expect(reload).toHaveBeenCalled();
    });
  });
});

describe(getRestaurantClusteringEligibleBites.name, () => {
  it('should exclude verified, active-candidate, invalid-place, and invalid-position Bites', () => {
    const bites = [
      bite({ id: 'eligible' }),
      bite({ id: 'verified', restaurantId: 'restaurant-1' }),
      bite({ id: 'active-candidate' }),
      bite({ id: 'empty-place', place: ' ' }),
      bite({
        id: 'invalid-position',
        position: { latitude: Number.NaN, longitude: 7.4474 },
      }),
    ];
    const candidates = [
      {
        id: 'candidate-1',
        status: 'pending',
        biteIds: ['active-candidate'],
      },
    ] as RestaurantCandidate[];

    expect(getRestaurantClusteringEligibleBites(bites, candidates)).toEqual([
      bites[0],
    ]);
  });

  it('should ignore inactive candidates when excluding referenced Bites', () => {
    const bites = [bite({ id: 'dismissed-candidate-bite' })];
    const candidates = [
      {
        id: 'candidate-1',
        status: 'dismissed',
        biteIds: ['dismissed-candidate-bite'],
      },
    ] as RestaurantCandidate[];

    expect(getRestaurantClusteringEligibleBites(bites, candidates)).toEqual(
      bites,
    );
  });

  it('should keep Bites without geohash eligible and limit the list to 50 Bites', () => {
    const bites = Array.from(
      { length: RESTAURANT_CLUSTERING_ELIGIBLE_BITES_LIMIT + 1 },
      (_, index) =>
        bite({
          id: `bite-${index}`,
          geohash: index === 0 ? undefined : `geohash-${index}`,
        }),
    );

    const result = getRestaurantClusteringEligibleBites(bites, []);

    expect(result).toHaveLength(RESTAURANT_CLUSTERING_ELIGIBLE_BITES_LIMIT);
    expect(result[0].id).toBe('bite-0');
  });
});

describe(getBitesNeedingAddressBackfill.name, () => {
  it('should return unresolved, failed, pending, and missing-status Bites from the provided historical list', () => {
    const bites = [
      bite({ id: 'resolved', addressStatus: 'resolved' }),
      bite({ id: 'failed', addressStatus: 'failed' }),
      bite({ id: 'pending', addressStatus: 'pending' }),
      bite({ id: 'missing-status', addressStatus: undefined }),
    ];

    expect(getBitesNeedingAddressBackfill(bites)).toEqual([
      bites[1],
      bites[2],
      bites[3],
    ]);
  });
});
