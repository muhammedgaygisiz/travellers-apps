import { inject, Injectable } from '@angular/core';
import { CreateBiteTrailDataAccessService } from 'bite-tribe-creator/create-bite-trail-data-access';
import { LoadingController, NavController } from '@ionic/angular/standalone';
import type { BiteTrail, BiteTrailEdit, FolderPhotoVerdict } from 'model';
import { ToastService } from 'toast';
import { TranslocoService } from '@jsverse/transloco';
import { photoRefusalReasonKey } from 'bite-tribe-common/bite';

@Injectable({ providedIn: 'root' })
export class CreateBiteTrailService {
  private readonly dataAccess = inject(CreateBiteTrailDataAccessService);
  private readonly navController = inject(NavController);
  private readonly toast = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly loadingController = inject(LoadingController);

  /** One save at a time: a second submit would create a second trail. */
  private saving = false;

  bites = this.dataAccess.bites;
  owner = this.dataAccess.owner;
  editedTrail = this.dataAccess.editedTrail;

  /** Read guarded: `value()` throws once the read has failed (#1232). */
  bitesValue = this.dataAccess.bitesValue;
  tripsValue = this.dataAccess.tripsValue;
  ownerValue = this.dataAccess.ownerValue;
  editedTrailValue = this.dataAccess.editedTrailValue;

  /** Points the edit page at a trail; `undefined` leaves edit mode. */
  editBiteTrail(biteTrailId: string | undefined): void {
    this.dataAccess.editedBiteTrailId.set(biteTrailId);
  }

  /**
   * Saves a creator's edit of a published trail (GitHub issue #2372), under
   * the same modal and with the same one-save-at-a-time guard as creation,
   * then says what became of a replacement photo.
   */
  async submitBiteTrailEdit(
    biteTrailId: string,
    edit: BiteTrailEdit,
    image: string | undefined,
  ): Promise<void> {
    if (this.saving) {
      return;
    }
    this.saving = true;

    const loading = await this.loadingController.create({
      message: this.transloco.translate('bite-trail-saving'),
      backdropDismiss: false,
    });
    await loading.present();

    try {
      const verdict = await this.dataAccess.updateBiteTrail(
        biteTrailId,
        edit,
        image,
      );
      await loading.dismiss();
      await this.reportSaved(
        !!image,
        verdict,
        'bite-trail-updated',
        'bite-trail-updated-photo-checking',
        'bite-trail-updated-photo-refused',
      );
      void this.navController.navigateBack(['/bite-trails']);
    } catch {
      await loading.dismiss();
      await this.toast.present({
        messageKey: 'something-went-wrong-please-try-again',
        outcome: 'failure',
      });
    } finally {
      this.saving = false;
    }
  }

  async submitBiteTrail(
    trailData: Omit<
      BiteTrail,
      | 'id'
      | 'createdAt'
      | 'createdAtTimestamp'
      | 'updatedAt'
      | 'updatedAtTimestamp'
    >,
  ): Promise<void> {
    if (this.saving) {
      return;
    }
    this.saving = true;

    // Modal, as on the admin app's new-restaurant page: the upload and the
    // image check can take a while (GitHub issue #2141).
    const loading = await this.loadingController.create({
      message: this.transloco.translate('bite-trail-saving'),
      backdropDismiss: false,
    });
    await loading.present();

    try {
      const photoVerdict = await this.dataAccess.createBiteTrail(trailData);
      await loading.dismiss();
      await this.reportSaved(
        !!trailData.image,
        photoVerdict,
        'bite-trail-created',
        'bite-trail-created-photo-checking',
        'bite-trail-created-photo-refused',
      );
      // An absolute path: `navigateBack([])` is the current URL to the
      // router, which left the creator on the filled form (issue #2130).
      void this.navController.navigateBack(['/bite-trails']);
    } catch {
      await loading.dismiss();
      await this.toast.present({
        messageKey: 'something-went-wrong-please-try-again',
        outcome: 'failure',
      });
    } finally {
      this.saving = false;
    }
  }

  /**
   * Says the trail was saved, and what became of its photo, which only the
   * image check publishes (GitHub issue #2141).
   */
  private reportSaved(
    hadPhoto: boolean,
    verdict: FolderPhotoVerdict | undefined,
    savedKey: string,
    checkingKey: string,
    refusedKey: string,
  ): Promise<void> {
    if (verdict?.imageStatus === 'refused') {
      return this.toast.present({
        message: `${this.transloco.translate(refusedKey)} ${this.transloco.translate(photoRefusalReasonKey(verdict.imageRefusalCategory))}`,
        outcome: 'failure',
      });
    }

    return this.toast.present({
      messageKey: hadPhoto && !verdict ? checkingKey : savedKey,
      outcome: 'success',
    });
  }
}
