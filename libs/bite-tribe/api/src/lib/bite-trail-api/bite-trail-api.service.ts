import { ErrorHandler, inject, Injectable } from '@angular/core';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import type { BiteTrail, BiteTrailEdit, FolderPhotoVerdict } from 'model';
import type { Observable } from 'rxjs';
import { BITE_TRAIL_COLLECTION } from '../utils/constants';
import { uploadBase64ToFirebaseStorage } from '../utils/upload-base64-to-firebase-storage';
import { folderPhotoVerdict$ } from '../utils/folder-photo-verdict';

@Injectable({ providedIn: 'root' })
export class BiteTrailApiService {
  private readonly errorHandler = inject(ErrorHandler);

  /**
   * Creates a trail and uploads its photo, answering the trail's id.
   *
   * The trail never carries its own photo (GitHub issue #2141): it is written
   * `pending`, the photo uploads into its folder, and the finalize trigger
   * `setBiteTrailImagePathOnUpload` publishes it once the image check passed
   * it, or marks it `refused`. An upload that fails marks the trail `failed`
   * and is thrown, so the page can say so.
   */
  async createBiteTrail(
    trailData: Omit<
      BiteTrail,
      | 'id'
      | 'createdAt'
      | 'createdAtTimestamp'
      | 'updatedAt'
      | 'updatedAtTimestamp'
    >,
  ): Promise<string> {
    const {
      image,
      imagePath: _imagePath,
      imageStatus: _imageStatus,
      imageRefusalCategory: _imageRefusalCategory,
      ...trailDataWithoutImage
    } = trailData;
    void _imagePath;
    void _imageStatus;
    void _imageRefusalCategory;
    const now = new Date().toISOString();
    const nowTimestamp = Date.now();

    const addResult = await FirebaseFirestore.addDocument({
      reference: BITE_TRAIL_COLLECTION,
      data: {
        ...trailDataWithoutImage,
        ...(image ? { imageStatus: 'pending' } : {}),
        createdAt: now,
        createdAtTimestamp: nowTimestamp,
        updatedAt: now,
        updatedAtTimestamp: nowTimestamp,
      },
    });
    const trailId = addResult.reference.id;

    if (image) {
      await this.uploadTrailImage(trailId, image);
    }

    return trailId;
  }

  /**
   * Writes a creator's edit of a published trail (GitHub issue #2372). The
   * edit goes live as it is saved: there is no draft.
   *
   * It never writes `imagePath` or the owner fields, which the rules keep from
   * an owner. With `withPhoto` the trail is marked `pending` so the page can
   * wait for the verdict on the photo {@link uploadPhoto} then sends; its
   * current `imagePath` stays published until the image check passes the new
   * one, and stays if the check refuses it.
   */
  async updateBiteTrail(
    biteTrailId: string,
    edit: BiteTrailEdit,
    { withPhoto }: { withPhoto: boolean },
  ): Promise<void> {
    const nowTimestamp = Date.now();

    await FirebaseFirestore.updateDocument({
      reference: `${BITE_TRAIL_COLLECTION}/${biteTrailId}`,
      data: {
        ...edit,
        ...(withPhoto ? { imageStatus: 'pending' } : {}),
        updatedAt: new Date(nowTimestamp).toISOString(),
        updatedAtTimestamp: nowTimestamp,
      },
    });
  }

  /** Uploads a replacement photo into the trail's folder (GitHub issue #2372). */
  uploadPhoto(biteTrailId: string, image: string): Promise<void> {
    return this.uploadTrailImage(biteTrailId, image);
  }

  /**
   * The image check's verdict on the trail's photo (GitHub issue #2141).
   *
   * `afterPending` for a replaced photo (GitHub issue #2372): a trail that
   * already carries the verdict on its previous photo must not have it read
   * as the verdict on the new one.
   */
  photoVerdict$(
    biteTrailId: string,
    { afterPending }: { afterPending: boolean } = { afterPending: false },
  ): Observable<FolderPhotoVerdict> {
    return folderPhotoVerdict$(
      `${BITE_TRAIL_COLLECTION}/${biteTrailId}`,
      { afterPending },
      (error) => this.errorHandler.handleError(error),
    );
  }

  private async uploadTrailImage(
    trailId: string,
    image: string,
  ): Promise<void> {
    try {
      await uploadBase64ToFirebaseStorage({
        base64: image,
        docId: trailId,
        collection: BITE_TRAIL_COLLECTION,
      });
    } catch (error) {
      await FirebaseFirestore.updateDocument({
        reference: `${BITE_TRAIL_COLLECTION}/${trailId}`,
        data: { imageStatus: 'failed' },
      }).catch(() => undefined);

      throw error;
    }
  }
}
