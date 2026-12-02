import { inject, Injectable } from '@angular/core';
import { NavController } from '@ionic/angular/standalone';
import { BiteTrailsDataAccessService } from 'bite-tribe-creator/bite-trails-data-access';
import { ToastService } from 'toast';

@Injectable({ providedIn: 'root' })
export class BiteTrailsService {
  private readonly dataAccess = inject(BiteTrailsDataAccessService);
  private readonly navController = inject(NavController);
  private readonly toast = inject(ToastService);

  biteTrailsValue = this.dataAccess.biteTrailsValue;
  isAuthenticated = this.dataAccess.isAuthenticated;

  /**
   * Reads the trails again. Coming back from the create page has to show the
   * trail just made, and a photo the image check has decided on since.
   */
  refresh(): void {
    this.dataAccess.biteTrails.reload();
  }

  createBiteTrailClicked(): void {
    void this.navController.navigateForward(['create-bite-trail']);
  }

  /** The Blog section (epic #2393), a root page like this one. */
  blogClicked(): void {
    void this.navController.navigateRoot(['blog']);
  }

  /** Opens a trail's form in edit mode (issue #2372). */
  editBiteTrailClicked(biteTrailId: string): void {
    void this.navController.navigateForward(['edit-bite-trail', biteTrailId]);
  }

  /**
   * Deletes a trail the creator confirmed deleting (issue #2373), and re-reads
   * the list so it is gone from it.
   */
  async deleteBiteTrail(biteTrailId: string): Promise<void> {
    try {
      await this.dataAccess.deleteBiteTrail(biteTrailId);
    } catch {
      await this.toast.present({
        messageKey: 'something-went-wrong-please-try-again',
        outcome: 'failure',
      });

      return;
    }

    this.refresh();
    await this.toast.present({
      messageKey: 'bite-trail-deleted',
      outcome: 'success',
    });
  }

  logout(): void {
    this.dataAccess.logout();
  }
}
