import { inject, Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import type { SocialShareTarget } from 'social-share';
import type {
  AnalyticsEvent,
  AnalyticsEventParamMap,
  ShareImageAction,
} from 'ta-firestore';
import { ToastService } from 'toast';
import { ShareImageDataAccessService } from './share-image-data-access.service';
import {
  isShareCancelled,
  SaveImageDeniedError,
  ShareImageUnavailableError,
  ShareTargetUnavailableError,
} from './share-image-errors';

/** The apps an image can be handed to, in the order they are offered. */
const APPS: SocialShareTarget[] = [
  'instagram-story',
  'instagram-post',
  'facebook-story',
];

/** How one attempt to hand an image over ended. */
export interface ShareImageOutcome {
  action: ShareImageAction;
  /** Why the image did not leave, or absent when it did. */
  failure?: AnalyticsEventParamMap[typeof AnalyticsEvent.ShareHandoffFailed]['reason'];
}

/** Told every outcome, so that each caller can count it as its own event. */
export type ShareImageReport = (outcome: ShareImageOutcome) => void;

/**
 * What happens to a finished share image, and what the member is told about it
 * (`UC-SBS` `R-12`). The same for a Bite's image and a year recap's.
 */
@Injectable({ providedIn: 'root' })
export class ShareImageHandOffService {
  private readonly dataAccess = inject(ShareImageDataAccessService);
  private readonly toast = inject(ToastService);

  /** The apps this device has installed; none in a browser. */
  async installedApps(): Promise<SocialShareTarget[]> {
    const installed = await Promise.all(
      APPS.map((app) => this.dataAccess.canShareTo(app)),
    );

    return APPS.filter((_, index) => installed[index]);
  }

  /** Whether a share sheet can take the image here. */
  canShareFiles(): boolean {
    return this.dataAccess.canShareFiles();
  }

  /**
   * Opens the target app with the composed image (issue #1730). A hand-off that
   * fails falls back to the share sheet with the same image, so the user still
   * has somewhere to send it; the failure is reported first, and the share
   * sheet then reports its own outcome.
   */
  async openApp(
    app: SocialShareTarget,
    image: Blob,
    fileName: string,
    report: ShareImageReport,
  ): Promise<void> {
    try {
      await this.dataAccess.shareTo(app, image, fileName);
      report({ action: 'open_app' });

      return;
    } catch (error) {
      if (error instanceof SaveImageDeniedError) {
        report({ action: 'open_app', failure: 'permission_denied' });
      } else if (error instanceof ShareTargetUnavailableError) {
        report({ action: 'open_app', failure: 'unavailable' });
      } else {
        console.error(`Failed to hand the image to ${app}:`, error);
        report({ action: 'open_app', failure: 'failed' });
      }
    }

    await this.share(image, fileName, report);
  }

  /** Saves the composed image and says how that went. */
  async save(
    image: Blob,
    fileName: string,
    report: ShareImageReport,
  ): Promise<void> {
    try {
      await this.dataAccess.save(image, fileName);
      report({ action: 'save' });
      await this.toast.present({
        messageKey: Capacitor.isNativePlatform()
          ? 'share-image-saved'
          : 'share-image-downloaded',
        outcome: 'success',
      });
    } catch (error) {
      if (error instanceof SaveImageDeniedError) {
        report({ action: 'save', failure: 'permission_denied' });
        await this.toast.present({
          messageKey: 'share-image-save-denied',
          outcome: 'failure',
        });
        return;
      }

      console.error('Failed to save the share image:', error);
      report({ action: 'save', failure: 'failed' });

      await this.toast.present({
        messageKey: 'share-image-save-failed',
        outcome: 'failure',
      });
    }
  }

  /**
   * Opens the share sheet with the composed image and says when that failed.
   * The caller's screen stays open either way, so a cancelled or failed share
   * can simply be tried again.
   */
  async share(
    image: Blob,
    fileName: string,
    report: ShareImageReport,
  ): Promise<void> {
    try {
      await this.dataAccess.share(image, fileName);
      report({ action: 'share' });
    } catch (error) {
      if (isShareCancelled(error)) {
        report({ action: 'share', failure: 'cancelled' });
        return;
      }

      if (error instanceof ShareImageUnavailableError) {
        report({ action: 'share', failure: 'unavailable' });
        await this.toast.present({
          messageKey: 'share-image-unavailable',
          outcome: 'failure',
        });
        return;
      }

      console.error('Failed to share the image:', error);
      report({ action: 'share', failure: 'failed' });

      await this.toast.present({
        messageKey: 'share-image-failed',
        outcome: 'failure',
      });
    }
  }
}
