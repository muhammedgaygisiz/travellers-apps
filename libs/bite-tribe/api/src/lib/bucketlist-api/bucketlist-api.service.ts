import { ErrorHandler, inject, Injectable } from '@angular/core';
import { AuthService } from 'ta-firestore';
import { FieldValue, FirebaseFirestore } from '@capacitor-firebase/firestore';
import { isSameSpot } from 'utils';
import type {
  Bucketlist,
  CreateAndSaveToBucketListParams,
  CreateBucketListFromBiteTrailParams,
  RemoveBiteFromBucketlistParams,
  SaveToBucketListParams,
  Spot,
  TriedOutBucketlistBite,
} from 'model';
import { loadBucketlistsByUserId } from './utils/load-bucketlists-by-user-id';
import {
  BITE_TRAIL_COLLECTION,
  BUCKETLIST_COLLECTION,
} from '../utils/constants';

@Injectable({ providedIn: 'root' })
export class BucketlistApiService {
  private readonly authService = inject(AuthService);
  private readonly errorHandler = inject(ErrorHandler);

  loadBucketlistsByUserId(userId: string): Promise<Bucketlist[]> {
    return loadBucketlistsByUserId(userId);
  }

  async saveBiteIdToBucketList({
    bucketListId,
    biteId,
  }: SaveToBucketListParams): Promise<Bucketlist> {
    const bucketListDoc = await FirebaseFirestore.getDocument({
      reference: `${BUCKETLIST_COLLECTION}/${bucketListId}`,
    });

    const data = bucketListDoc.snapshot.data as Bucketlist;

    const uniqueBiteIds = [...new Set([...(data['biteIds'] || []), biteId])];

    await FirebaseFirestore.updateDocument({
      reference: bucketListDoc.snapshot.path,
      data: {
        biteIds: uniqueBiteIds,
        updatedAt: new Date().toISOString(),
        updatedAtTimestamp: Date.now(), // numeric timestamp for easier queries
      },
    });

    const result = await FirebaseFirestore.getDocument({
      reference: bucketListDoc.snapshot.path,
    });

    return result.snapshot.data as Bucketlist;
  }

  async createBucketListAndSaveBiteIdToBucketList(
    params: CreateAndSaveToBucketListParams,
  ): Promise<Bucketlist> {
    const user = this.authService.getUser();

    const docResult = await FirebaseFirestore.addDocument({
      reference: BUCKETLIST_COLLECTION,
      data: {
        userId: user?.uid || '',
        name: params.bucketListName,
        biteIds: params.biteId ? [params.biteId] : [],
        createdAt: new Date().toISOString(),
        createdAtTimestamp: Date.now(), // numeric timestamp for easier queries
      },
    });

    const result = await FirebaseFirestore.getDocument({
      reference: docResult.reference.path,
    });

    return result.snapshot.data as Bucketlist;
  }

  async createBucketListFromBiteTrail(
    params: CreateBucketListFromBiteTrailParams,
  ): Promise<Bucketlist> {
    const user = this.authService.getUser();

    if (!user?.uid) {
      throw new Error('User not authenticated');
    }

    const nowTimestamp = Date.now();
    const nowIsoString = new Date(nowTimestamp).toISOString();

    const docResult = await FirebaseFirestore.addDocument({
      reference: BUCKETLIST_COLLECTION,
      data: {
        userId: user.uid,
        name: params.bucketListName,
        biteIds: params.biteIds,
        biteTrailId: params.biteTrailId,
        createdAt: nowIsoString,
        createdAtTimestamp: nowTimestamp,
      },
    });

    try {
      await FirebaseFirestore.addDocument({
        reference: `${BITE_TRAIL_COLLECTION}/${params.biteTrailId}/sells`,
        data: {
          userId: user.uid,
          soldAt: nowIsoString,
          soldAtTimestamp: nowTimestamp,
        },
      });
    } catch (error) {
      try {
        await FirebaseFirestore.deleteDocument({
          reference: docResult.reference.path,
        });
      } catch (rollbackError) {
        console.error(
          'Error rolling back bucket list after sell write failure:',
          rollbackError,
        );
        this.errorHandler.handleError(rollbackError);
      }

      throw error;
    }

    const result = await FirebaseFirestore.getDocument({
      reference: docResult.reference.path,
    });

    return result.snapshot.data as Bucketlist;
  }

  async removeBiteFromBucketlist({
    bucketlistId,
    biteId,
  }: RemoveBiteFromBucketlistParams): Promise<void> {
    try {
      const bucketListDoc = await FirebaseFirestore.getDocument({
        reference: `${BUCKETLIST_COLLECTION}/${bucketlistId}`,
      });

      const newBiteIdListInBucketList = bucketListDoc?.snapshot?.data?.[
        'biteIds'
      ]?.filter((currBiteId: string) => currBiteId !== biteId);

      const remainingTriedOutBites = bucketListDoc?.snapshot?.data?.[
        'triedOutBites'
      ]?.filter((currBite: { biteId: string }) => currBite.biteId !== biteId);

      await FirebaseFirestore.updateDocument({
        reference: `${BUCKETLIST_COLLECTION}/${bucketlistId}`,
        data: {
          biteIds: newBiteIdListInBucketList,
          triedOutBites: remainingTriedOutBites,
          updatedAt: new Date().toISOString(),
          updatedAtTimestamp: Date.now(), // numeric timestamp for easier queries
        },
      });
    } catch (error) {
      console.error('Error removing bite from bucket list:', error);
      this.errorHandler.handleError(error);
    }
  }

  /**
   * Adds a place to try (issue #2500). A place already on the list is not
   * added twice: by its place id, its restaurant, or its name close by, as
   * `isSameSpot` tells (issue #2502). Errors reach the caller, so the user
   * is told it worked only once Firestore has it.
   *
   * The spot is added with `arrayUnion` rather than by writing the read list
   * back, so two adds in flight, or from two devices, cannot drop each other.
   */
  async addSpotToBucketlist(bucketlistId: string, spot: Spot): Promise<void> {
    const reference = `${BUCKETLIST_COLLECTION}/${bucketlistId}`;
    const bucketListDoc = await FirebaseFirestore.getDocument({ reference });
    const spots = (bucketListDoc.snapshot.data?.['spots'] as Spot[]) ?? [];

    if (spots.some((known) => isSameSpot(known, spot))) {
      return;
    }

    await FirebaseFirestore.updateDocument({
      reference,
      data: {
        spots: FieldValue.arrayUnion(spot),
        updatedAt: new Date().toISOString(),
        updatedAtTimestamp: Date.now(),
      },
    });
  }

  /**
   * Removes a place to try by its Google `placeId` (issue #2500), with
   * `arrayRemove` of the stored entries, so a spot added meanwhile stays.
   */
  async removeSpotFromBucketlist(
    bucketlistId: string,
    placeId: string,
  ): Promise<void> {
    const reference = `${BUCKETLIST_COLLECTION}/${bucketlistId}`;
    const bucketListDoc = await FirebaseFirestore.getDocument({ reference });
    const spots = (bucketListDoc.snapshot.data?.['spots'] as Spot[]) ?? [];
    const removed = spots.filter((spot) => spot.placeId === placeId);

    if (!removed.length) {
      return;
    }

    await FirebaseFirestore.updateDocument({
      reference,
      data: {
        spots: FieldValue.arrayRemove(...removed),
        updatedAt: new Date().toISOString(),
        updatedAtTimestamp: Date.now(),
      },
    });
  }

  async createBucketList(bucketlistName: string): Promise<void> {
    try {
      const user = this.authService.getUser();

      await FirebaseFirestore.addDocument({
        reference: BUCKETLIST_COLLECTION,
        data: {
          userId: user?.uid || '',
          name: bucketlistName,
          createdAt: new Date().toISOString(),
          createdAtTimestamp: Date.now(), // numeric timestamp for easier queries
        },
      });
    } catch (error) {
      console.error('Error creating bucket list:', error);
      this.errorHandler.handleError(error);
    }
  }

  async deleteBucketlist(bucketlistId: string): Promise<void> {
    try {
      await FirebaseFirestore.deleteDocument({
        reference: `${BUCKETLIST_COLLECTION}/${bucketlistId}`,
      });
    } catch (error) {
      console.error('Error deleting bucket list:', error);
      this.errorHandler.handleError(error);
    }
  }

  async updateBucketlistName(
    bucketlistId: string,
    name: string,
  ): Promise<void> {
    try {
      await FirebaseFirestore.updateDocument({
        reference: `${BUCKETLIST_COLLECTION}/${bucketlistId}`,
        data: {
          name,
          updatedAt: new Date().toISOString(),
          updatedAtTimestamp: Date.now(),
        },
      });
    } catch (error) {
      console.error('Error updating bucket list name:', error);
      this.errorHandler.handleError(error);
    }
  }

  async updateBucketlistTriedOutStatus(params: {
    bucketlistId: string;
    biteId: string;
    checked: boolean;
  }): Promise<void> {
    const { bucketlistId, biteId, checked } = params;
    try {
      const bucketListDoc = await FirebaseFirestore.getDocument({
        reference: `${BUCKETLIST_COLLECTION}/${bucketlistId}`,
      });

      const existingTriedOutBites =
        (bucketListDoc.snapshot.data?.[
          'triedOutBites'
        ] as TriedOutBucketlistBite[]) || [];

      const now = new Date();
      const nowTimestamp = Date.now();
      const triedOutBites = checked
        ? [
            ...existingTriedOutBites.filter(
              (triedOutBite) => triedOutBite.biteId !== biteId,
            ),
            {
              biteId,
              date: now.toISOString(),
              timestamp: nowTimestamp,
            },
          ]
        : existingTriedOutBites.filter(
            (triedOutBite) => triedOutBite.biteId !== biteId,
          );

      await FirebaseFirestore.updateDocument({
        reference: `${BUCKETLIST_COLLECTION}/${bucketlistId}`,
        data: {
          triedOutBites,
          updatedAt: now.toISOString(),
          updatedAtTimestamp: nowTimestamp,
        },
      });
    } catch (error) {
      this.errorHandler.handleError(error);
    }
  }
}
