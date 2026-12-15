import {
  computed,
  ErrorHandler,
  inject,
  Injectable,
  resource,
} from '@angular/core';
import type {
  Bite,
  BiteTrailRating,
  RemoveBiteFromBucketlistParams,
} from 'model';
import { BiteTribeApiService } from 'bite-tribe/api';
import { BiteTribeStoreService } from 'bite-tribe/store';
import { resourceValue, triedSpotsOf } from 'utils';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { isBiteTrailRating } from './utils/is-bite-trail-rating';

const BITE_TRAIL_COLLECTION = 'biteTrails';
const RATINGS_COLLECTION = 'ratings';

@Injectable({ providedIn: 'root' })
export class BucketlistsDataAccessService {
  private readonly storeService = inject(BiteTribeStoreService);
  private readonly errorHandler = inject(ErrorHandler);
  private readonly api = inject(BiteTribeApiService);

  bucketlists = this.storeService.sortedBucketlists;

  userId = this.storeService.userId;

  /**
   * The owner's Bites, which tell which spots were tried (issue #2500). Read
   * only while a list has spots; the store's own feed of a user's Bites also
   * holds other members' profiles, so it cannot stand in for these.
   */
  private readonly ownBitesResource = resource<Bite[], string | undefined>({
    params: () =>
      (this.bucketlists() ?? []).some((list) => list.spots?.length)
        ? this.userId()
        : undefined,
    loader: ({ params }) => this.api.bitesByUser(params as string),
    defaultValue: [],
  });

  private readonly ownBites = resourceValue(this.ownBitesResource, []);

  /** How many spots of each list, by its id, the owner tried. */
  readonly triedSpots = computed<Record<string, number>>(() => {
    const ownBites = this.ownBites();

    return Object.fromEntries(
      (this.bucketlists() ?? [])
        .filter((list) => list.spots?.length)
        .map((list) => [list.id, triedSpotsOf(list.spots, ownBites)]),
    );
  });

  /** Reads the owner's Bites again, so a Bite posted meanwhile counts. */
  refreshTriedSpots(): void {
    this.ownBitesResource.reload();
  }

  selectedBucketlist = this.storeService.selectedBucketlist;

  bitesBySelectedBucketlist = this.storeService.bitesBySelectedBucketlist;

  createAndSaveToBucketList(bucketListName: string): void {
    this.storeService.createBucketList(bucketListName);
  }

  deleteBucketlist(bucketlistId: string): void {
    this.storeService.deleteBucketlist(bucketlistId);
  }

  updateBucketlistName(bucketlistId: string, name: string): void {
    this.storeService.updateBucketlistName(bucketlistId, name);
  }

  removeBiteFromBucketlist(params: RemoveBiteFromBucketlistParams): void {
    this.storeService.removeBiteFromBucketlist(params);
  }

  async getOwnBiteTrailRating(
    biteTrailId: string,
  ): Promise<BiteTrailRating | undefined> {
    try {
      const userId = this.userId();

      if (!userId || !biteTrailId) {
        return undefined;
      }

      const document = await FirebaseFirestore.getDocument({
        reference: `${BITE_TRAIL_COLLECTION}/${biteTrailId}/${RATINGS_COLLECTION}/${userId}`,
      });

      if (!isBiteTrailRating(document.snapshot.data)) {
        return undefined;
      }

      return document.snapshot.data;
    } catch (error) {
      this.errorHandler.handleError(error);
      return undefined;
    }
  }

  async createOwnBiteTrailRating(params: {
    biteTrailId: string;
    rating: number;
    review: string;
  }): Promise<boolean> {
    try {
      const userId = this.userId();
      const { biteTrailId, rating, review } = params;

      if (!userId || !biteTrailId) {
        return false;
      }

      const reference = `${BITE_TRAIL_COLLECTION}/${biteTrailId}/${RATINGS_COLLECTION}/${userId}`;

      const existingDocument = await FirebaseFirestore.getDocument({
        reference,
      });

      if (existingDocument.snapshot.data) {
        return false;
      }

      await FirebaseFirestore.setDocument({
        reference,
        data: {
          biteTrailId,
          authorId: userId,
          rating,
          review,
          createdAt: new Date().toISOString(),
          createdAtTimestamp: Date.now(),
        },
      });

      return true;
    } catch (error) {
      this.errorHandler.handleError(error);
      return false;
    }
  }
}
