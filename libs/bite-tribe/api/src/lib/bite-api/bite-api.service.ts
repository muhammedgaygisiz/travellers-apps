import { ErrorHandler, inject, Injectable, signal } from '@angular/core';
import { AuthService } from 'ta-firestore';
import { DocumentData, FirebaseFirestore } from '@capacitor-firebase/firestore';
import {
  Bite,
  BiteReportReason,
  Bucketlist,
  CreateAndUploadImageCallbackParams,
  Geopoint,
  GooglePlace,
  isBiteVisibleTo,
  PlaceDetails,
  ReportBiteResult,
  TimelineBite,
  WeekRange,
  WeeklyBites,
} from 'model';
import { Platform } from '@ionic/angular';
import { loadBitesByLocation } from './utils/load-bites-by-location';
import { searchPlaces } from './utils/search-places';
import { searchNearbyPlaces } from './utils/search-nearby-places';
import { getPlaceDetails } from './utils/get-place-details';
import { getCurrencyByPosition } from './utils/get-currency-by-position';
import { reportBite } from './utils/report-bite';
import { removeSelfFromBiteTags } from './utils/remove-self-from-bite-tags';
import { BITE_COLLECTION } from '../utils/constants';
import { loadBitesByUser } from './utils/load-bites-by-user';
import { hasBitesByUser } from './utils/has-bites-by-user';
import { loadWeeklyBites } from './utils/load-weekly-bites';
import { createBite } from './utils/create-bite';
import { saveEditedBite } from './utils/save-edited-bite';
import {
  loadBitePhotoPosition,
  saveBitePhotoPosition,
} from './utils/bite-photo-position';
import { loadBiteById } from './utils/load-bite-by-id';
import { loadBitesByBucketlist } from './utils/load-bites-by-bucketlist';
import {
  loadTimeline,
  loadTimelineBites,
  markTimelineBiteViewed,
} from './utils/load-timeline-bites';
import { deleteFileInFirebaseStorage } from './utils/delete-file-in-firebasestorage';
import { Observable, retry, timer } from 'rxjs';
import { toBite } from '../utils/to-bite';
import { AddCollectionSnapshotListenerCallbackEvent } from '@capacitor-firebase/firestore/dist/esm/definitions';
import { uploadBase64ToFirebaseStorage } from '../utils/upload-base64-to-firebase-storage';
import {
  findLocalUploadedImage,
  type LocalImageFile,
} from '../utils/local-image-file';
import { readLocalImageAsDataUrl } from '../utils/read-local-image-as-data-url';

const LATEST_BITES_RETRY_DELAYS_MS = [1_000, 5_000, 30_000, 60_000];

/**
 * How long a latest-Bites listener has to stay up before its next error counts
 * as the first in a row again. As long as the longest retry delay, so a
 * listener refused on every attempt never earns a reset.
 */
export const LATEST_BITES_HEALTHY_MS = 60_000;

/**
 * How long the latest-Bites listener waits before it is registered again after
 * its `retryCount`-th error in a row: 1 s, 5 s, 30 s, then every minute.
 */
export const latestBitesRetryDelayMs = (retryCount: number): number =>
  LATEST_BITES_RETRY_DELAYS_MS[
    Math.min(retryCount, LATEST_BITES_RETRY_DELAYS_MS.length) - 1
  ];

@Injectable({ providedIn: 'root' })
export class BiteApiService {
  private readonly authService = inject(AuthService);
  private readonly errorHandler = inject(ErrorHandler);
  private readonly platform = inject(Platform);

  isWeb = signal(!this.platform.is('hybrid'));

  /**
   * Loading of the bites using geohashs are done according
   * https://firebase.google.com/docs/firestore/solutions/geoqueries#web_4
   *
   * @param position
   */
  public async loadBitesByLocation(
    position?: GeolocationPosition,
  ): Promise<Bite[]> {
    return loadBitesByLocation(position);
  }

  public async loadBitesByUser(userUid: string): Promise<Bite[]> {
    return loadBitesByUser(userUid);
  }

  public async hasBitesByUser(userUid: string): Promise<boolean> {
    return hasBitesByUser(userUid);
  }

  public async loadWeeklyBites(
    range?: WeekRange,
  ): Promise<WeeklyBites | undefined> {
    return loadWeeklyBites(range);
  }

  public async searchPlaces(
    searchText: string,
    position?: Geopoint,
  ): Promise<GooglePlace[]> {
    return searchPlaces(searchText, position);
  }

  public async searchNearbyPlaces(position: Geopoint): Promise<GooglePlace[]> {
    return searchNearbyPlaces(position);
  }

  public async getPlaceDetails(
    placeId: string,
  ): Promise<PlaceDetails | undefined> {
    return getPlaceDetails(placeId);
  }

  public async getCurrencyByPosition(
    position?: Geopoint,
  ): Promise<string | undefined> {
    return getCurrencyByPosition(position);
  }

  public async loadBiteById(biteId: string): Promise<Bite> {
    return loadBiteById(biteId);
  }

  public async saveNewBite(
    biteWithoutImage: Omit<Bite, 'image'>,
  ): Promise<Bite> {
    const user = this.authService.getUser();

    try {
      const biteId = createBite(biteWithoutImage, user);

      return await loadBiteById(biteId);
    } catch (error) {
      console.error('Error saving new bite:', error);
      this.errorHandler.handleError(error);

      throw error;
    }
  }

  public async uploadImage(
    bite: Bite,
    callbackFn: (p: CreateAndUploadImageCallbackParams) => void,
  ): Promise<void> {
    const { image, ...biteDocWithoutImage } = bite;
    void biteDocWithoutImage;

    uploadBase64ToFirebaseStorage({
      base64: image,
      docId: bite.id,
      collection: BITE_COLLECTION,
      callbackFn,
    });
  }

  /**
   * Records how the Bite's image upload ended.
   *
   * `setBiteImagePathOnUpload` only ever runs when an object finalizes, so a
   * failed upload leaves the document on `'pending'` forever and every viewer
   * keeps seeing the "uploading" overlay. The client owns the failure, so it
   * writes the terminal state itself. See GitHub issue #1168.
   */
  public async setImageStatus(
    biteId: string,
    imageStatus: Bite['imageStatus'],
  ): Promise<void> {
    try {
      await FirebaseFirestore.updateDocument({
        reference: `${BITE_COLLECTION}/${biteId}`,
        data: { imageStatus },
      });
    } catch (error) {
      // Best effort: the upload already failed, and failing to record that must
      // not surface a second error to the user.
      console.error(`Error setting image status for bite ${biteId}:`, error);
      this.errorHandler.handleError(error);
    }
  }

  /**
   * The local copy this device kept of a Bite's photo, if it is still there.
   *
   * Only the device that posted the Bite has one, and only until the user
   * clears their files, so an empty result is normal rather than an error.
   */
  public async findLocalImage(
    biteId: string,
  ): Promise<LocalImageFile | undefined> {
    return findLocalUploadedImage(BITE_COLLECTION, biteId);
  }

  /**
   * Re-uploads a Bite's photo from a file on this device.
   *
   * Same transfer as {@link uploadImage}, but starting from a stored file
   * instead of the base64 the create form held in memory. See GitHub issue
   * #1168.
   */
  public async uploadImageFromLocalFile(
    biteId: string,
    fileUri: string,
    callbackFn: (p: CreateAndUploadImageCallbackParams) => void,
  ): Promise<void> {
    const base64 = await readLocalImageAsDataUrl(fileUri);

    uploadBase64ToFirebaseStorage({
      base64,
      docId: biteId,
      collection: BITE_COLLECTION,
      callbackFn,
    });
  }

  public async saveEditedBite(bite: Bite): Promise<Bite> {
    try {
      await saveEditedBite(this.isWeb(), bite);

      return await loadBiteById(bite.id);
    } catch (error) {
      console.error('Error saving edited bite:', error);
      this.errorHandler.handleError(error);

      throw error;
    }
  }

  /**
   * Writes or removes the signed-in author's private photo position for a Bite
   * (GitHub issue #1290). Not awaited by callers for the reason `createBite`
   * gives: a Firestore write promise does not resolve while offline.
   */
  public async saveBitePhotoPosition(
    biteId: string,
    photoPosition: Geopoint | null,
  ): Promise<void> {
    const userId = this.authService.getUser()?.uid;

    if (!userId) {
      return;
    }

    try {
      await saveBitePhotoPosition(biteId, userId, photoPosition);
    } catch (error) {
      this.errorHandler.handleError(error);
    }
  }

  /**
   * The photo position the signed-in account stored for one of its Bites. A
   * failed read is reported and answered with nothing: the edit form then
   * offers the photo source as unavailable, the state it was in before.
   */
  public async loadBitePhotoPosition(
    biteId: string,
  ): Promise<Geopoint | undefined> {
    const userId = this.authService.getUser()?.uid;

    if (!userId) {
      return undefined;
    }

    try {
      return await loadBitePhotoPosition(biteId, userId);
    } catch (error) {
      this.errorHandler.handleError(error);

      return undefined;
    }
  }

  public async reportBite(
    biteId: string,
    reason: BiteReportReason,
  ): Promise<ReportBiteResult> {
    return reportBite(biteId, reason);
  }

  public async removeSelfFromBiteTags(biteId: string): Promise<void> {
    return removeSelfFromBiteTags(biteId);
  }

  public async deleteBite(bite: Bite): Promise<Bite> {
    if (!bite.id) {
      return Promise.reject(new Error('Bite ID is required for deletion.'));
    }

    const imagePathInFirestore = bite.imagePath;
    try {
      if (imagePathInFirestore) {
        await deleteFileInFirebaseStorage(imagePathInFirestore);
      } else {
        const log = `No imagePath found for bite with id ${bite.id}`;
        console.error(log);
        this.errorHandler.handleError(log);
      }
    } catch (error) {
      console.error('Error deleting image:', error);
      this.errorHandler.handleError(error);
    }

    try {
      await FirebaseFirestore.deleteDocument({
        reference: `${BITE_COLLECTION}/${bite.id}`,
      });
    } catch (error) {
      console.error('Error deleting bite:', error);
      this.errorHandler.handleError(error);
      return Promise.reject(error);
    }

    return Promise.resolve(bite);
  }

  async loadBitesByBucketlist(bucketlist: Bucketlist): Promise<Bite[]> {
    try {
      return await loadBitesByBucketlist(
        bucketlist,
        this.authService.getUser()?.uid,
      );
    } catch (e) {
      console.error(`Failed loading bites for bucketlist ${bucketlist.id}:`, e);
      this.errorHandler.handleError(e);
      return [];
    }
  }

  /**
   * The signed-in member's timeline Bites (GitHub issue #2387). Unlike the
   * bucket list read, a failure is thrown: an empty answer would tell the
   * member they follow nobody.
   */
  async loadTimelineBites(): Promise<Bite[]> {
    const uid = this.authService.getUser()?.uid;

    if (!uid) {
      return [];
    }

    return loadTimelineBites(uid);
  }

  /**
   * The signed-in member's timeline with when they opened each Bite (GitHub
   * issue #2470). A failure is thrown, as for {@link loadTimelineBites}.
   */
  async loadTimeline(): Promise<TimelineBite[]> {
    const uid = this.authService.getUser()?.uid;

    if (!uid) {
      return [];
    }

    return loadTimeline(uid);
  }

  /** Marks a timeline Bite opened by the signed-in member (issue #2470). */
  async markTimelineBiteViewed(
    biteId: string,
    viewedAt: string,
  ): Promise<void> {
    const uid = this.authService.getUser()?.uid;

    if (!uid) {
      return;
    }

    await markTimelineBiteViewed(uid, biteId, viewedAt);
  }

  /**
   * The newest Bites the signed-in user may see, again on every change, for as
   * long as it is subscribed.
   *
   * Whoever subscribes owns the native listener: the subscription ending removes
   * it, as `TableAssistanceQueueService.requests$` does.
   *
   * The Firestore SDK ends a snapshot listener for good once it delivers an
   * error. A network loss is not one (the SDK reconnects by itself), but a
   * refused read or an expired session is. That error used to be dropped, so
   * the feed stopped receiving new Bites until the app was killed (issue
   * #2076). It is now reported, and the listener is registered again after
   * {@link latestBitesRetryDelayMs}.
   *
   * The delay starts over only once a listener has stayed up for
   * {@link LATEST_BITES_HEALTHY_MS}, not on its first snapshot: a new listener
   * answers from the local cache before the server refuses it, so a reset on
   * that snapshot kept a refused listener retrying, and reporting, every
   * second.
   *
   * This listener reads Firestore directly and the home feed merges it with
   * `loadBitesByLocation`, so it needs the same rule the callable applies: a
   * Bite whose photo has not arrived reaches its poster and nobody else
   * (GitHub issue #1717). Being a live snapshot, it re-fires when the finalize
   * trigger writes `uploaded`, and the Bite then appears with no client action.
   *
   * Filtered after the query's `limit`, so the feed can receive fewer than the
   * number asked for. An equality on `imageStatus` in the query could never
   * admit the viewer's own hidden Bites, and this list only tops up a feed the
   * callable already fills.
   */
  latestBites$(number: number): Observable<Bite[]> {
    let failuresInARow = 0;
    let registeredAt = 0;

    const listener$ = new Observable<Bite[]>((subscriber) => {
      registeredAt = Date.now();
      let callbackId: string | undefined;
      let unsubscribed = false;

      FirebaseFirestore.addCollectionSnapshotListener(
        {
          reference: BITE_COLLECTION,
          queryConstraints: [
            {
              type: 'orderBy',
              fieldPath: 'createdAtTimestamp',
              directionStr: 'desc',
            },
            { type: 'limit', limit: number },
          ],
        },
        (biteDocs, error) => {
          if (error) {
            subscriber.error(error);

            return;
          }

          subscriber.next(this.toLatestBites(biteDocs));
        },
      ).then(
        (id) => {
          callbackId = id;

          // The subscription can end before the registration resolves, so the
          // teardown below may already have run with no id to act on.
          if (unsubscribed) {
            void this.removeSnapshotListener(id);
          }
        },
        (error: unknown) => subscriber.error(error),
      );

      return (): void => {
        unsubscribed = true;

        if (callbackId) {
          void this.removeSnapshotListener(callbackId);
        }
      };
    });

    return listener$.pipe(
      retry({
        delay: (error: unknown) => {
          this.errorHandler.handleError(error);

          failuresInARow =
            Date.now() - registeredAt >= LATEST_BITES_HEALTHY_MS
              ? 1
              : failuresInARow + 1;

          return timer(latestBitesRetryDelayMs(failuresInARow));
        },
      }),
    );
  }

  toLatestBites(
    biteDocs: AddCollectionSnapshotListenerCallbackEvent<DocumentData> | null,
  ): Bite[] {
    const viewerUid = this.authService.getUser()?.uid;

    return (
      biteDocs?.snapshots
        ?.map((snapshot) => toBite(snapshot))
        .filter((bite) => isBiteVisibleTo(bite, viewerUid)) ?? []
    );
  }

  private async removeSnapshotListener(callbackId: string): Promise<void> {
    try {
      await FirebaseFirestore.removeSnapshotListener({ callbackId });
    } catch (error) {
      // A listener that cannot be removed is a leak worth reporting, and must
      // not take down the flow that was merely finished with it.
      this.errorHandler.handleError(error);
    }
  }
}
