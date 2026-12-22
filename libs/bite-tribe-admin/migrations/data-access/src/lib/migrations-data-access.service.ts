import {
  inject,
  Injectable,
  computed,
  resource,
  ResourceLoader,
} from '@angular/core';
import { BiteTribeStoreService } from 'bite-tribe/store';
import { Bite, RestaurantCandidate } from 'model';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { FirebaseStorage } from '@capacitor-firebase/storage';
import {
  dataUrlToBlob,
  getDownloadUrlFromFirebaseStorage,
  guessExtFromContentType,
  resourceValue,
} from 'utils';
import { FirebaseFunctions } from '@capacitor-firebase/functions';
import { geohashForLocation } from 'geofire-common';
import { v4 as uuidv4 } from 'uuid';

export const RESTAURANT_CANDIDATES_COLLECTION = 'restaurantCandidates';
export const BITE_COLLECTION = 'bites';
export const RESTAURANT_CLUSTERING_ELIGIBLE_BITES_LIMIT = 50;

export interface ClusterRestaurantCandidateForBiteRequest {
  biteId: string;
}

export interface ClusterRestaurantCandidateForBiteResult {
  candidateId?: string;
  /** The decided Candidate's status, when the backend refused the write. */
  candidateStatus?: string;
  verifiedRestaurantId?: string;
  evidenceCount: number;
  matchedBiteIds: string[];
  skippedCounts: {
    invalidPosition: number;
    verifiedBite: number;
    outsideRadius: number;
    nameMismatch: number;
  };
  status:
    | 'created'
    | 'updated'
    | 'verified-restaurant-match'
    | 'candidate-already-decided';
}

export interface BackfillBiteAddressRequest {
  biteId: string;
}

export interface BackfillBiteAddressResult {
  biteId: string;
  status: 'resolved' | 'failed' | 'skipped';
}

/**
 * The store a release announcement is addressed to.
 *
 * The App Store and Google Play clear a review at different times, so the two
 * are announced separately rather than in one broadcast (issue #1194).
 */
export type ReleasePlatform = 'ios' | 'android';

export interface SendNewVersionNotificationRequest {
  platform: ReleasePlatform;
}

export interface SendNewVersionNotificationResult {
  platform: ReleasePlatform;
  /** Installations the announcement was addressed to. */
  tokenCount: number;
  /** Accounts scanned for those installations. */
  userCount: number;
}

/**
 * The year-end recap as `/meta/yearRecap` stores it (issue #2551). The
 * opening is absent until an operator opens the recap.
 */
export interface YearRecapStatus {
  year: number;
  opensAtTimestamp?: number;
  closesAtTimestamp: number;
}

/** What `openYearRecap` reports back. */
export interface OpenYearRecapResult {
  year: number;
  opensAtTimestamp: number;
  closesAtTimestamp: number;
  /** True when the recap was open already and nothing was written. */
  alreadyOpen: boolean;
}

export const YEAR_RECAP_DOCUMENT = 'meta/yearRecap';

/**
 * What a collection-wide backfill reports back.
 *
 * These mirror the result interfaces the callables return. The Functions app is
 * a separate build, so its types cannot be imported here — the same reason
 * every other callable on this page declares its own request and result shape.
 *
 * Every field is a count, which is what lets the page render any of them
 * without knowing which migration produced it.
 */
export type CollectionMigrationResult = Record<string, number>;

/**
 * What the `restaurant-owner-ids` migration reports (epic #1614, issue #1752).
 *
 * Counts only, like every collection migration on this page. The callable also
 * returns the ids of the conflicting restaurants; they are dropped here because
 * the page renders counts, and they stay in the operator log entry of the run.
 */
export interface MigrateRestaurantOwnerIdsResult extends CollectionMigrationResult {
  /** Every restaurant document the migration looked at. */
  processed: number;
  /** Restaurants whose single owner was moved into the owner set. */
  migrated: number;
  /** Restaurants already in the new shape, or never held. */
  skipped: number;
  /** Restaurants left alone because their two ownership fields disagree. */
  conflicting: number;
}

export interface BackfillMenuItemIdsResult extends CollectionMigrationResult {
  /** Every menu document the migration looked at. */
  processed: number;
  /** Menus that gained at least one id. */
  updated: number;
  /** Menus that already had an id on everything. */
  skipped: number;
  /** Categories that gained an id, across every menu. */
  categories: number;
  /** Items and variants that gained an id, counted together. */
  items: number;
  /** Extras that gained an id, across every menu (GitHub issue #1598). */
  extras: number;
}

export interface BackfillBiteImageStatusResult extends CollectionMigrationResult {
  /** Every Bite the migration looked at. */
  inspected: number;
  /** Bites without a status that were found to have a photo in Storage. */
  uploaded: number;
  /** Bites without a status that have no photo anywhere in Storage. */
  failed: number;
  /** Bites that already carried a status and were left alone. */
  skipped: number;
}

export interface RebuildBiteCountriesResult extends CollectionMigrationResult {
  /** The countries now listed in `meta/biteCountries` (issue #1893). */
  countries: number;
}

/** What the dispute-only migration reports (issue #2414, `RD-DC-9`). */
export interface MigrateDietaryVotesToDisputesOnlyResult extends CollectionMigrationResult {
  /** Vote documents looked at: one per account and scope. */
  voteDocuments: number;
  /** Confirmations deleted from them. */
  confirmations: number;
  /** Vote documents deleted because they held nothing but confirmations. */
  emptied: number;
  /** Count documents rewritten without their confirmations. */
  tallies: number;
}

export interface BackfillFollowerAcceptanceResult extends CollectionMigrationResult {
  /** Every user document the migration looked at (issue #2168). */
  processed: number;
  /** Of those, the private profiles whose followers it walked. */
  private: number;
  /** Followers that gained `acceptedAt`, across every private profile. */
  stamped: number;
}

/**
 * The two passes of the stored-photo backfill (issue #2143): `report`
 * changes nothing, and `apply` takes down what the report found refused.
 * The callable refuses `apply` until a report run has finished.
 */
export type ImageModerationBackfillMode = 'report' | 'apply';

export interface ImageModerationBackfillResult extends CollectionMigrationResult {
  /** Published photos the check answered for or could not answer for. */
  checked: number;
  passed: number;
  /** Refused photos: listed by a report, taken down by an apply. */
  refused: number;
  /** Photos the check could not answer for, left for a later run. */
  unavailable: number;
  /** Stored objects that are not their document's published photo. */
  skipped: number;
}

/**
 * How long the page waits for one backfill call.
 *
 * A call works for up to five minutes and its function may run for 540
 * seconds. The callable SDK gives up after 70 seconds by default, which left
 * the page reporting a failure while the run went on (issue #2143), so this
 * outwaits the function instead.
 */
export const IMAGE_MODERATION_BACKFILL_CALL_TIMEOUT_MS = 600_000;

/**
 * One call's answer: the run's counts so far, and whether it is done. Not a
 * {@link CollectionMigrationResult}, which holds counts only.
 */
interface ImageModerationBackfillCall {
  checked: number;
  passed: number;
  refused: number;
  unavailable: number;
  skipped: number;
  complete: boolean;
}

/**
 * What the timeline back-fill reports (issue #2386), in a dry run and in a
 * run alike: a dry run counts what a run would write.
 */
export interface BackfillTimelinesResult extends CollectionMigrationResult {
  /** User documents walked as authors. */
  users: number;
  /** Follow edges found on those authors, receiving or not. */
  follows: number;
  /** Timeline entries written, or that a run would write. */
  entries: number;
}

/**
 * How long the page waits for one timeline back-fill call: past the
 * function's 540 seconds, for the reason
 * {@link IMAGE_MODERATION_BACKFILL_CALL_TIMEOUT_MS} gives.
 */
export const TIMELINE_BACKFILL_CALL_TIMEOUT_MS = 600_000;

export interface RecomputeMenuItemStatsResult extends CollectionMigrationResult {
  /** Dishes that now carry an aggregate. */
  dishes: number;
}

export interface BackfillReviewTimestampsResult extends CollectionMigrationResult {
  /** Every review document the migration looked at. */
  processed: number;
  /** Documents that gained a `createdAtTimestamp`. */
  filled: number;
  /** Documents that already had a usable one. */
  skipped: number;
  /** Documents with no `createdAt` the value could be derived from. */
  unresolvable: number;
}

const hasVerifiedRestaurant = (bite: Bite): boolean =>
  !!bite.restaurantId?.trim();

const hasValidPlace = (bite: Bite): boolean => !!bite.place?.trim();

const hasValidPosition = (bite: Bite): boolean => {
  const { latitude, longitude } = bite.position ?? {};

  return Number.isFinite(latitude) && Number.isFinite(longitude);
};

export const getBitesNeedingAddressBackfill = (bites: Bite[]): Bite[] =>
  bites.filter((bite) => bite.addressStatus !== 'resolved');

const getActiveRestaurantCandidateBiteIds = (
  candidates: RestaurantCandidate[],
): Set<string> =>
  candidates.reduce((result, candidate) => {
    if (candidate.status !== 'pending') {
      return result;
    }

    candidate.biteIds?.forEach((biteId) => result.add(biteId));
    return result;
  }, new Set<string>());

export const getRestaurantClusteringEligibleBites = (
  bites: Bite[],
  restaurantCandidates: RestaurantCandidate[],
): Bite[] => {
  const activeCandidateBiteIds =
    getActiveRestaurantCandidateBiteIds(restaurantCandidates);

  return bites
    .filter((bite) => !hasVerifiedRestaurant(bite))
    .filter((bite) => !activeCandidateBiteIds.has(bite.id))
    .filter(hasValidPlace)
    .filter(hasValidPosition)
    .slice(0, RESTAURANT_CLUSTERING_ELIGIBLE_BITES_LIMIT);
};

@Injectable({
  providedIn: 'root',
})
export class MigrationsDataAccessService {
  private readonly storeService = inject(BiteTribeStoreService);

  activeRestaurantCandidatesLoader: ResourceLoader<
    RestaurantCandidate[] | undefined,
    unknown
  > = async () => {
    const docs = await FirebaseFirestore.getCollection({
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

    if (!docs?.snapshots?.length) {
      return [];
    }

    return docs.snapshots.map(
      (doc) =>
        ({
          id: doc.id,
          ...doc.data,
        }) as RestaurantCandidate,
    );
  };

  activeRestaurantCandidates = resource({
    loader: this.activeRestaurantCandidatesLoader.bind(this),
  });

  allBitesLoader: ResourceLoader<Bite[] | undefined, unknown> = async () => {
    const docs = await FirebaseFirestore.getCollection({
      reference: BITE_COLLECTION,
    });

    if (!docs?.snapshots?.length) {
      return [];
    }

    return docs.snapshots.map(
      (doc) =>
        ({
          id: doc.id,
          ...doc.data,
        }) as Bite,
    );
  };

  allBites = resource({
    loader: this.allBitesLoader.bind(this),
  });

  // Guarded reads: `value()` throws once a read has failed, and these computeds
  // feed the migration surfaces directly. See GitHub issue #1232.
  /**
   * Every Bite in the collection.
   *
   * Read here rather than off the store: the store's Bite slice is filled by
   * the consumer app's home feed, which no operator app ever dispatches, so
   * reading it left the image and geohash surfaces permanently empty
   * (issue #1473).
   */
  readonly bites = resourceValue(this.allBites, [] as Bite[]);

  private readonly activeCandidatesValue = resourceValue(
    this.activeRestaurantCandidates,
    [] as RestaurantCandidate[],
  );

  restaurantClusteringEligibleBites = computed(() =>
    getRestaurantClusteringEligibleBites(
      this.bites(),
      this.activeCandidatesValue(),
    ),
  );

  addressBackfillBites = computed(() =>
    getBitesNeedingAddressBackfill(this.bites()),
  );

  async clusterRestaurantCandidateForBite(
    bite: Bite,
  ): Promise<ClusterRestaurantCandidateForBiteResult> {
    const result = await FirebaseFunctions.callByName<
      ClusterRestaurantCandidateForBiteRequest,
      ClusterRestaurantCandidateForBiteResult
    >({
      name: 'clusterRestaurantCandidateForBite',
      data: { biteId: bite.id },
    });

    this.activeRestaurantCandidates.reload();
    this.allBites.reload();

    return result.data;
  }

  async backfillBiteAddress(bite: Bite): Promise<BackfillBiteAddressResult> {
    const result = await FirebaseFunctions.callByName<
      BackfillBiteAddressRequest,
      BackfillBiteAddressResult
    >({
      name: 'backfillBiteAddress',
      data: { biteId: bite.id },
    });

    this.allBites.reload();

    return result.data;
  }

  /**
   * Gives every review the numeric `createdAtTimestamp` the threaded review
   * compartment sorts by, derived from the ISO `createdAt` the document already
   * carries (issue #1283).
   *
   * No resource is reloaded: this page shows Bites, and the migration touches
   * the `reviews` collection, which nothing here reads.
   */
  async backfillReviewTimestamps(): Promise<BackfillReviewTimestampsResult> {
    const result = await FirebaseFunctions.callByName<
      void,
      BackfillReviewTimestampsResult
    >({ name: 'backfillReviewTimestampsCallable' });

    return result.data;
  }

  /**
   * Gives every stored category, menu item and variant the stable id an order
   * line references (issue #1099).
   *
   * No resource is reloaded: this app shows Bites and users, and the migration
   * touches the `menus` collection, which nothing here reads.
   */
  async backfillMenuItemIds(): Promise<BackfillMenuItemIdsResult> {
    const result = await FirebaseFunctions.callByName<
      void,
      BackfillMenuItemIdsResult
    >({ name: 'backfillMenuItemIdsCallable' });

    return result.data;
  }

  /**
   * Moves restaurant ownership from `ownerUserId` into `ownerUserIds`
   * (epic #1614, issue #1752).
   *
   * No resource is reloaded: the restaurant-ownership page reads the
   * restaurants afresh, and through either field.
   */
  async migrateRestaurantOwnerIds(): Promise<MigrateRestaurantOwnerIdsResult> {
    const result = await FirebaseFunctions.callByName<
      void,
      MigrateRestaurantOwnerIdsResult & { conflicts?: string[] }
    >({ name: 'migrateRestaurantOwnerIdsCallable' });
    const { processed, migrated, skipped, conflicting } = result.data;

    return { processed, migrated, skipped, conflicting };
  }

  /**
   * Gives every Bite written before the upload states existed the
   * `imageStatus` the listing rule reads (issue #1717): `uploaded` where
   * Storage holds its photo, `failed` where it holds none.
   *
   * Has to run before that rule is live, or every such Bite disappears from
   * everybody but its poster. No resource is reloaded: nothing on this page
   * reads `imageStatus`.
   */
  async backfillBiteImageStatus(): Promise<BackfillBiteImageStatusResult> {
    const result = await FirebaseFunctions.callByName<
      void,
      BackfillBiteImageStatusResult
    >({ name: 'backfillBiteImageStatusCallable' });

    return result.data;
  }

  /**
   * Rebuilds `meta/biteCountries`, the countries the About page's globe lights
   * up, from every Bite's country (issue #1893). Replaces the list, so it both
   * fills it the first time and repairs any drift the triggers left.
   */
  async rebuildBiteCountries(): Promise<RebuildBiteCountriesResult> {
    const result = await FirebaseFunctions.callByName<
      void,
      RebuildBiteCountriesResult
    >({ name: 'rebuildBiteCountriesCallable' });

    return result.data;
  }

  /**
   * Stamps `acceptedAt` on every follower of every private profile (issue
   * #2168), so the followers a profile had before follow requests existed
   * count as accepted. An edge that already carries it is left alone.
   *
   * No resource is reloaded: nothing in this app reads follow edges.
   */
  /**
   * Deletes the confirmations diners cast before nobody confirmed a label
   * (issue #2414) and rewrites the counts without them. A second run writes
   * nothing.
   */
  async migrateDietaryVotesToDisputesOnly(): Promise<MigrateDietaryVotesToDisputesOnlyResult> {
    const result = await FirebaseFunctions.callByName<
      void,
      MigrateDietaryVotesToDisputesOnlyResult
    >({ name: 'migrateDietaryVotesToDisputesOnlyCallable' });

    return result.data;
  }

  async backfillFollowerAcceptance(): Promise<BackfillFollowerAcceptanceResult> {
    const result = await FirebaseFunctions.callByName<
      void,
      BackfillFollowerAcceptanceResult
    >({ name: 'backfillFollowerAcceptanceCallable' });

    return result.data;
  }

  /**
   * Checks every photo stored before the image check existed (issue #2143),
   * in one of its two passes.
   *
   * One call works for a few minutes and keeps where it got to, so this calls
   * again until the run is complete and returns the run's counts. A run that
   * stops halfway - a closed tab, a failed call - is continued by the next
   * press rather than started over. Each photo's verdict is kept, so the
   * apply pass, and any run after it, asks the model about nothing judged.
   *
   * No resource is reloaded: nothing in this app shows the photos.
   */
  async runImageModerationBackfill(
    mode: ImageModerationBackfillMode,
  ): Promise<ImageModerationBackfillResult> {
    for (;;) {
      const result = await FirebaseFunctions.callByName<
        { mode: ImageModerationBackfillMode },
        ImageModerationBackfillCall
      >({
        name: 'imageModerationBackfillCallable',
        data: { mode },
        timeout: IMAGE_MODERATION_BACKFILL_CALL_TIMEOUT_MS,
      });
      const { complete, checked, passed, refused, unavailable, skipped } =
        result.data;

      if (complete) {
        return { checked, passed, refused, unavailable, skipped };
      }
    }
  }

  /**
   * Fills the timeline of every follow made before the timeline existed
   * (issue #2386), or in a dry run counts what that would write.
   *
   * One call works through one page of authors and keeps where it got to, so
   * this calls again until the run is complete, tells `onProgress` the run's
   * counts after every call, and returns the final ones. A run that stops
   * halfway is continued by the next press rather than started over.
   *
   * No resource is reloaded: nothing in this app shows timelines.
   */
  async backfillTimelines(
    dryRun: boolean,
    onProgress: (progress: BackfillTimelinesResult) => void = () => undefined,
  ): Promise<BackfillTimelinesResult> {
    for (;;) {
      const result = await FirebaseFunctions.callByName<
        { dryRun: boolean },
        BackfillTimelinesResult & { dryRun: boolean; complete: boolean }
      >({
        name: 'backfillTimelinesCallable',
        data: { dryRun },
        timeout: TIMELINE_BACKFILL_CALL_TIMEOUT_MS,
      });
      const { users, follows, entries, complete } = result.data;
      const counts = { users, follows, entries };

      if (complete) {
        return counts;
      }

      onProgress(counts);
    }
  }

  /**
   * Recounts every dish's Bite count and rating from the Bites themselves
   * (issue #1113).
   *
   * The aggregates are kept by Firestore triggers with `increment`, which is
   * atomic and cheap but cannot repair: a missed event or a Bite written
   * around the trigger leaves a number that is wrong and stays wrong. This is
   * the resync, and the reason it is a button rather than a schedule — a
   * nightly recount would pay the full cost every night to fix something that
   * should not drift.
   *
   * No resource is reloaded: this app shows Bites and users, and the migration
   * writes under `restaurants`, which nothing here reads.
   */
  async recomputeMenuItemStats(): Promise<RecomputeMenuItemStatsResult> {
    const result = await FirebaseFunctions.callByName<
      void,
      RecomputeMenuItemStatsResult
    >({ name: 'recomputeMenuItemStatsAsOperator' });

    return result.data;
  }

  /**
   * Tells the installations of one store that a new app version is live.
   *
   * Nothing local changes, so no resource is reloaded here: the call is a
   * broadcast, and its only result worth showing is how far it reached.
   */
  async sendNewVersionNotification(
    platform: ReleasePlatform,
  ): Promise<SendNewVersionNotificationResult> {
    const result = await FirebaseFunctions.callByName<
      SendNewVersionNotificationRequest,
      SendNewVersionNotificationResult
    >({
      name: 'sendNewVersionNotification',
      data: { platform },
    });

    return result.data;
  }

  /** The stored recap, or undefined while there is no document. */
  async readYearRecapStatus(): Promise<YearRecapStatus | undefined> {
    const { snapshot } = await FirebaseFirestore.getDocument({
      reference: YEAR_RECAP_DOCUMENT,
    });
    const data = snapshot?.data as Partial<YearRecapStatus> | null | undefined;

    return data &&
      Number.isFinite(data.year) &&
      Number.isFinite(data.closesAtTimestamp)
      ? {
          year: data.year as number,
          closesAtTimestamp: data.closesAtTimestamp as number,
          ...(Number.isFinite(data.opensAtTimestamp)
            ? { opensAtTimestamp: data.opensAtTimestamp }
            : {}),
        }
      : undefined;
  }

  /**
   * Opens the year-end recap for web, iOS and Android at once. A second call
   * changes nothing and reports since when it is open.
   */
  async openYearRecap(): Promise<OpenYearRecapResult> {
    const result = await FirebaseFunctions.callByName<
      Record<string, never>,
      OpenYearRecapResult
    >({
      name: 'openYearRecap',
      data: {},
    });

    return result.data;
  }

  logout(): void {
    this.storeService.logout();
  }

  /**
   * Moves a Bite's inline base64 image into Storage and repoints the document
   * at the uploaded object.
   *
   * Lived in the page component until issue #1473 split that page into one
   * surface per migration; a Storage upload and a Firestore write are
   * data-access work, and duplicating them into a page component per surface
   * would have made that plain.
   */
  async migrateBiteImage(bite: Bite): Promise<void> {
    const { blob, contentType } = await dataUrlToBlob(bite.image);
    const ext = guessExtFromContentType(contentType);
    const objectPath = `images/${BITE_COLLECTION}/${bite.id}/${uuidv4()}.${ext}`;

    await FirebaseStorage.uploadFile(
      {
        path: objectPath,
        blob,
        metadata: {
          contentType: blob.type || 'application/octet-stream',
          cacheControl: 'public,max-age=31536000,immutable',
        },
      },
      async (event, error) => {
        if (error) {
          console.error('Failed to upload the migrated Bite image: ', error);
          return;
        }

        if (event?.completed) {
          await this.pointBiteAtUploadedImage(bite, objectPath);
        }
      },
    );
  }

  private async pointBiteAtUploadedImage(
    bite: Bite,
    objectPath: string,
  ): Promise<void> {
    const imagePath = await getDownloadUrlFromFirebaseStorage(objectPath);

    await FirebaseFirestore.updateDocument({
      reference: `${BITE_COLLECTION}/${bite.id}`,
      data: {
        ...bite,
        // The base64 copy is dropped: the document now points at Storage.
        image: '',
        imagePath,
        updatedAt: new Date().toISOString(),
        updatedAtTimestamp: Date.now(),
      },
    });

    this.allBites.reload();
  }

  /**
   * Derives the geohash the proximity queries index on from the position the
   * Bite already carries.
   */
  async addGeohashToBite(bite: Bite): Promise<void> {
    const { latitude, longitude } = bite.position;

    await FirebaseFirestore.updateDocument({
      reference: `${BITE_COLLECTION}/${bite.id}`,
      data: {
        ...bite,
        geohash: geohashForLocation([latitude, longitude]),
        updatedAt: new Date().toISOString(),
        updatedAtTimestamp: Date.now(),
      },
    });

    this.allBites.reload();
  }
}
