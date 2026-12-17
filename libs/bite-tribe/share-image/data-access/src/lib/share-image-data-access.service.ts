import { Injectable } from '@angular/core';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { toBase64 } from 'bite-tribe/api';
import {
  SOCIAL_SHARE_PERMISSION_DENIED,
  SOCIAL_SHARE_UNAVAILABLE,
  SocialShare,
  type SocialShareFile,
  type SocialShareTarget,
} from 'social-share';
import {
  SaveImageDeniedError,
  ShareImageUnavailableError,
  ShareTargetUnavailableError,
} from './share-image-errors';

/**
 * The local plugin of the native wrappers that saves a share image to the
 * photo library: add-only on iOS, `MediaStore` on Android (issue #1732). It is
 * registered by the wrappers themselves, not installed from npm.
 */
interface SaveImagePlugin {
  saveToPhotos(options: { path: string }): Promise<void>;
}

const SaveImage = registerPlugin<SaveImagePlugin>('SaveImage');

/** The native hand-off behind each app target (issue #1730). */
const HAND_OFF: Record<
  SocialShareTarget,
  (file: SocialShareFile) => Promise<void>
> = {
  'instagram-story': (file) => SocialShare.shareToInstagramStory(file),
  'instagram-post': (file) => SocialShare.shareToInstagramFeed(file),
  'facebook-story': (file) => SocialShare.shareToFacebookStory(file),
};

/** Hands a blob to the browser as a file download. */
const downloadImage = (image: Blob, fileName: string): void => {
  const url = URL.createObjectURL(image);
  const link = document.createElement('a');

  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoked after the click has been handled, so the download has started.
  setTimeout(() => URL.revokeObjectURL(url), 0);
};

/**
 * Hands a composed share image over: to an app, to the share sheet or to the
 * photo library. Used for a Bite's image and for a year recap's (GitHub issue
 * #2539), so `fileName` is all it knows about what the image shows.
 */
@Injectable({ providedIn: 'root' })
export class ShareImageDataAccessService {
  /**
   * Hands a composed share image to the device share sheet as a file
   * (`UC-SBS`). Only the re-encoded canvas output reaches this - never the
   * original upload, which may carry EXIF GPS data (`R-21`).
   *
   * A native build writes the image to the cache directory first, because the
   * Share plugin shares files by URI. A browser shares it through the Web
   * Share API, and throws {@link ShareImageUnavailableError} where that cannot
   * take files.
   */
  async share(image: Blob, fileName: string): Promise<void> {
    if (Capacitor.isNativePlatform()) {
      await Share.share({ files: [await this.writeFile(image, fileName)] });

      return;
    }

    const file = new File([image], fileName, {
      type: image.type,
    });

    if (!navigator.canShare?.({ files: [file] })) {
      throw new ShareImageUnavailableError();
    }

    await navigator.share({ files: [file] });
  }

  /**
   * Whether this platform can hand an image file to a share sheet, which
   * decides whether Share image… is offered at all (`UC-SBS` `R-12`). A device
   * always can; a browser only where the Web Share API takes files.
   */
  canShareFiles(): boolean {
    if (Capacitor.isNativePlatform()) {
      return true;
    }

    const probe = new File([], 'probe.jpg', { type: 'image/jpeg' });

    return !!navigator.canShare?.({ files: [probe] });
  }

  /**
   * Saves a composed share image (`UC-SBS` `R-12`, `R-27`): to the photo
   * library on a device, add-only on iOS, and as a download in a browser. Only
   * the re-encoded canvas output is saved (`R-21`).
   *
   * Throws {@link SaveImageDeniedError} when the user has refused to let the app
   * add the image.
   */
  async save(image: Blob, fileName: string): Promise<void> {
    if (!Capacitor.isNativePlatform()) {
      downloadImage(image, fileName);
      return;
    }

    try {
      await SaveImage.saveToPhotos({
        path: await this.writeFile(image, fileName),
      });
    } catch (error) {
      if ((error as { code?: string })?.code === 'permission-denied') {
        throw new SaveImageDeniedError();
      }

      throw error;
    }
  }

  /**
   * Whether a share image can be handed to `target`'s app, which decides
   * whether the menu offers it (`UC-SBS` `R-12`). A browser can open no app,
   * and a check that fails reads as not installed, so the menu never offers an
   * app it cannot reach.
   */
  async canShareTo(target: SocialShareTarget): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) {
      return false;
    }

    try {
      const { available } = await SocialShare.canShareTo({ target });

      return available;
    } catch (error) {
      console.warn(`Could not check the ${target} share target:`, error);

      return false;
    }
  }

  /**
   * Hands a composed share image straight to `target`'s app (`UC-SBS`
   * `R-25` to `R-27`, issue #1730): the Stories editor with the image as its
   * background, or Instagram's feed composer. Only the re-encoded canvas output
   * is handed over (`R-21`).
   *
   * Throws {@link ShareTargetUnavailableError} when the app is missing or would
   * not open, and {@link SaveImageDeniedError} when the iOS Instagram Post
   * hand-off was refused add access to the photo library.
   */
  async shareTo(
    target: SocialShareTarget,
    image: Blob,
    fileName: string,
  ): Promise<void> {
    const path = await this.writeFile(image, fileName);

    try {
      await HAND_OFF[target]({ path });
    } catch (error) {
      const code = (error as { code?: string })?.code;

      if (code === SOCIAL_SHARE_PERMISSION_DENIED) {
        throw new SaveImageDeniedError();
      }

      if (code === SOCIAL_SHARE_UNAVAILABLE) {
        throw new ShareTargetUnavailableError();
      }

      throw error;
    }
  }

  /**
   * Writes the image to the cache directory, where the Share plugin, the save
   * plugin and the social share plugin read it from by URI.
   */
  private async writeFile(image: Blob, fileName: string): Promise<string> {
    const { uri } = await Filesystem.writeFile({
      path: `share-image/${fileName}`,
      data: await toBase64(image),
      directory: Directory.Cache,
      recursive: true,
    });

    return uri;
  }
}
