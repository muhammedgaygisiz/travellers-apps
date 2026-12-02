import { EventEmitter, inject, Injectable, signal } from '@angular/core';
import { BiteDataAccessService } from 'bite-tribe/bite-data-access';
import {
  canShareBiteAsImage,
  LocalImagePickerService,
} from 'bite-tribe-common/bite';
import {
  BiteExplanationDataAccessService,
  type BiteExplanationResult,
  DetailsDataAccessService,
  isShareCancelled,
  SaveImageDeniedError,
  ShareImageUnavailableError,
  ShareTargetUnavailableError,
} from 'bite-tribe/details-data-access';
import {
  celebrationOf,
  DEFAULT_SHARE_IMAGE_STYLE,
  ShareImageComposerComponent,
  type ShareImageCelebration,
  type ShareImageFormat,
  type ShareImageLayoutId,
} from 'bite-tribe/share-image-ui';
import { TranslocoService } from '@jsverse/transloco';
import type { SocialShareTarget } from 'social-share';
import { Capacitor } from '@capacitor/core';
import {
  Bite,
  BiteReportReason,
  Bucketlist,
  creatorDietaryLabelsOf,
  type DietaryLabel,
  LikeClick,
  PublicUser,
  RemoveBiteFromBucketlistParams,
  ReviewReportReason,
} from 'model';
import {
  ActionSheetController,
  ModalController,
  NavController,
} from '@ionic/angular/standalone';
import { isContentRefused, PATH } from 'utils';
import { ToastService } from 'toast';
import { DietaryDisputeService } from 'bite-tribe/dietary-vote';
import {
  BiteExplanationComponent,
  type BiteExplanationState,
} from '../components/bite-explanation/bite-explanation.component';
import {
  AnalyticsEvent,
  type AnalyticsEventParamMap,
  type BiteExplanationRequestResult,
  AnalyticsService,
  type ShareImageAction,
  type ShareImageCelebrationParam,
  type ShareImageParams,
  type ShareTarget,
} from 'ta-firestore';

/**
 * The share menu's entries that open an app. Each leads to the image composer,
 * and on a device the composer hands the image to that app (issue #1730).
 */
type ShareMenuTarget = SocialShareTarget;

/** The menu entry decides the format (`UC-SBS` `R-5`). */
const FORMAT_FOR_TARGET: Record<ShareMenuTarget, ShareImageFormat> = {
  'instagram-story': 'story',
  'instagram-post': 'post',
  'facebook-story': 'story',
};

/**
 * The browser's entries. A browser can open no app directly, so it offers the
 * composer only to save the image or hand it to the share sheet (`R-12`).
 */
type WebShareMenuEntry = 'save-image' | 'share-image';

type ShareMenuChoice = ShareMenuTarget | WebShareMenuEntry | 'more';

interface ShareMenuEntry {
  choice: ShareMenuChoice;
  labelKey: string;
}

/**
 * Each menu entry as the share funnel's analytics names it (issue #1733): the
 * same entry, in the underscores GA4 values use.
 */
const ANALYTICS_TARGET: Record<ShareMenuChoice, ShareTarget> = {
  'instagram-story': 'instagram_story',
  'instagram-post': 'instagram_post',
  'facebook-story': 'facebook_story',
  'save-image': 'save',
  'share-image': 'share_image',
  more: 'more',
};

/** A celebrated first as the share funnel's analytics names it (issue #1837). */
const toCelebrationParam = (
  celebration: ShareImageCelebration,
): ShareImageCelebrationParam =>
  celebration.moment === 'first-country' ? 'first_country' : 'first_bite';

/** What the modal shows for each answer of `explainBite` (issue #2106). */
const toExplanationState = (
  result: BiteExplanationResult,
): BiteExplanationState => {
  switch (result.status) {
    case 'ok':
      return { kind: 'ok', explanation: result.explanation };
    case 'unknown':
      return { kind: 'unknown' };
    case 'limit':
      return { kind: 'limit' };
    default:
      return { kind: 'error' };
  }
};

/** Each answer as `bite_explanation_requested` names it (`UC-IBD` `R-7`). */
const toExplanationResultParam = (
  result: BiteExplanationResult,
): BiteExplanationRequestResult => {
  switch (result.status) {
    case 'ok':
      return result.cached ? 'cached' : 'generated';
    case 'unknown':
      return 'unknown';
    case 'limit':
      return 'limit_reached';
    default:
      return 'error';
  }
};

/** The app entries a device offers, each only while its app is installed. */
const NATIVE_APP_ENTRIES: { choice: ShareMenuTarget; labelKey: string }[] = [
  { choice: 'instagram-story', labelKey: 'share-menu-instagram-story' },
  { choice: 'instagram-post', labelKey: 'share-menu-instagram-post' },
  { choice: 'facebook-story', labelKey: 'share-menu-facebook-story' },
];

const MORE_ENTRY: ShareMenuEntry = {
  choice: 'more',
  labelKey: 'share-menu-more',
};

@Injectable({ providedIn: 'root' })
export class DetailsService {
  dataAccess = inject(DetailsDataAccessService);
  private readonly biteDataAccess = inject(BiteDataAccessService);
  private readonly localImagePicker = inject(LocalImagePickerService);
  private readonly navController = inject(NavController);
  private readonly toast = inject(ToastService);
  private readonly actionSheetController = inject(ActionSheetController);
  private readonly modalController = inject(ModalController);
  private readonly transloco = inject(TranslocoService);
  private readonly analytics = inject(AnalyticsService);
  private readonly dietaryDispute = inject(DietaryDisputeService);
  private readonly explanationDataAccess = inject(
    BiteExplanationDataAccessService,
  );

  bite = this.dataAccess.bite;

  /**
   * The Bite itself, never read off the resource directly: `value()` throws once
   * a read has failed. See GitHub issue #1232.
   */
  biteValue = this.dataAccess.biteValue;
  biteCreatorValue = this.dataAccess.biteCreatorValue;
  taggedUsers = this.dataAccess.taggedUsers;
  menuItemDietary = this.dataAccess.menuItemDietary;
  dietaryTallies = this.dataAccess.biteDietaryTallies;
  ownDietaryVotes = this.dataAccess.ownDietaryVotes;
  reviewThreads = this.dataAccess.reviewThreads;
  highlightedThreadId = this.dataAccess.highlightedThreadId;
  bucketlists = this.dataAccess.bucketlists;
  exchangeRates = this.dataAccess.exchangeRates;
  preferredCurrency = this.dataAccess.preferredCurrency;
  userId = this.dataAccess.userId;
  isAuthenticated = this.dataAccess.isAuthenticated;
  biteCreator = this.dataAccess.biteCreator;
  position = this.dataAccess.position;
  biteNotFound = this.dataAccess.biteNotFound;
  biteUnavailable = this.dataAccess.biteUnavailable;

  /** Runs the failed read again, without leaving the page. */
  retryBiteLoad(): void {
    this.dataAccess.reloadBite();
  }

  /**
   * Leaves a Bite that no longer exists. The page it was opened from — gallery,
   * feed or a shared link — is whatever the navigation stack holds, so this
   * hands back rather than routing anywhere specific.
   */
  goBack(): void {
    this.navController.back();
  }

  /**
   * Posts a review. Success needs no toast: the review appears in the list. A
   * refusal says the text broke the community guidelines (issue #1610), and
   * any other failure that the review was not posted, since either way it
   * does not appear.
   */
  async saveReview(newReview: {
    review: string;
    biteId: string;
  }): Promise<void> {
    try {
      await this.dataAccess.saveNewReview(newReview);
    } catch (error) {
      await this.reportReviewFailure(error, 'review-save-failed');
    }
  }

  /** Answers a review in its thread, reporting failure as {@link saveReview}. */
  async saveReviewReply(reply: {
    review: string;
    biteId: string;
    parentReviewId: string;
    threadId: string;
  }): Promise<void> {
    try {
      await this.dataAccess.saveReviewReply(reply);
    } catch (error) {
      await this.reportReviewFailure(error, 'review-save-failed');
    }
  }

  /**
   * Saves the user's edit of their own review or reply (issue #721). Success
   * needs no toast: the new text and its "edited" mark are on screen. A failure
   * says so, because the review would otherwise just snap back to the old text.
   */
  async updateReview(edit: {
    reviewId: string;
    biteId: string;
    review: string;
  }): Promise<void> {
    try {
      await this.dataAccess.updateReview(edit);
    } catch (error) {
      await this.reportReviewFailure(error, 'review-edit-failed');
    }
  }

  private async reportReviewFailure(
    error: unknown,
    failureKey: string,
  ): Promise<void> {
    if (!isContentRefused(error)) {
      console.error('Failed to save the review:', error);
    }

    await this.toast.present({
      messageKey: isContentRefused(error) ? 'content-refused' : failureKey,
      outcome: 'failure',
    });
  }

  /**
   * Withdraws the user's own review or reply (issue #2116). Like an edit,
   * success needs no toast - the item is gone, or replaced by its "deleted"
   * line - and a failure says so, because the item would otherwise just stay.
   */
  async deleteReview(removal: {
    reviewId: string;
    biteId: string;
  }): Promise<void> {
    try {
      await this.dataAccess.deleteReview(removal);
    } catch (error) {
      console.error('Failed to delete the review:', error);

      await this.toast.present({
        messageKey: 'review-delete-failed',
        outcome: 'failure',
      });
    }
  }

  addBiteToSelectedBucketList(list: Bucketlist): void {
    const currBite = this.biteValue();

    this.dataAccess.saveToBucketList({
      bucketListId: list.id,
      biteId: currBite?.id,
    });
  }

  /**
   * The list and its first Bite are created in one write, so a Bite that is not
   * loaded yet would silently produce an empty list. See GitHub issue #1231.
   */
  saveBiteToBucketListWithNewList(newListName: string): void {
    const biteId = this.biteValue()?.id;

    if (!biteId) {
      return;
    }

    this.dataAccess.createAndSaveToBucketList({
      bucketListName: newListName,
      biteId,
    });
  }

  removeBiteFromBucketlist($event: RemoveBiteFromBucketlistParams): void {
    this.dataAccess.removeBiteFromBucketlist($event);
  }

  likeButtonClicked(likeClick: LikeClick): void {
    this.dataAccess.submitLikeClick(likeClick);

    const timeout = setTimeout(() => {
      this.bite.reload();
      clearTimeout(timeout);
    }, 1000);
  }

  logout(): void {
    this.dataAccess.logout();
  }

  onRestaurantClick(bite: Bite): void {
    if (bite.id && bite.restaurantId) {
      void this.navController.navigateForward([
        'bite',
        bite.id,
        'restaurant',
        bite.restaurantId,
      ]);

      return;
    }

    void this.navController.navigateForward([
      'bite',
      bite.id,
      PATH.RESTAURANT,
      PATH.PLACE,
      encodeURIComponent(bite.place),
    ]);
  }

  /**
   * Opens the menu the Bite was ordered from (issue #1113).
   *
   * The restaurant's menu, not the dish: `restaurant/:restaurantId/menu`
   * resolves which menu that is and redirects, so this works for a Bite whose
   * dish has since been deleted - which is the case the issue asks to survive.
   * The Bite's own text is not read off the menu, so a rename changes what
   * the guest finds on arrival and nothing about the page they left - only
   * the restaurant's dietary labels for the dish are read live (#2195).
   */
  onMenuItemClick(bite: Bite): void {
    if (!bite.restaurantId) {
      return;
    }

    void this.navController.navigateForward([
      PATH.RESTAURANT,
      bite.restaurantId,
      PATH.MENU,
    ]);
  }

  onGoToProfileClick(publicUser: PublicUser): void {
    this.navController.navigateForward(['profile', publicUser.userId]);
  }

  onGotoEditClick(biteToEdit: Bite): void {
    this.navController.navigateForward(['bite', biteToEdit.id, 'edit']);
  }

  onGotoNewClick(originalBite: Bite): void {
    const userAgnosticBiteInfo = {
      name: originalBite.name,
      place: originalBite.place,
      price: originalBite.price,
      currency: originalBite.currency,
      restaurantId: originalBite.restaurantId,
      position: originalBite.position,
      // Which Bite this is a copy of, so the form can date the price and the
      // submit can tick it off in the poster's bucket lists (issue #2018).
      copiedFrom: {
        biteId: originalBite.id,
        createdAt: originalBite.createdAt,
      },
    } as Partial<Bite>;
    this.dataAccess.cacheBite(userAgnosticBiteInfo);
    this.navController.navigateForward(['new-bite']);
  }

  /**
   * Files the report and tells the reporter it was received (GitHub issue
   * #1608).
   *
   * A second report from the same account is answered as received too, in its
   * own words: the Bite is already in front of an operator, which is all a
   * second tap could ask for. A failure says so, because a reporter told their
   * report went through when it did not will not file it again.
   */
  /** "Remove me" on the tagged-users row (GitHub issue #1920). */
  async removeSelfFromBiteTags(biteId: string): Promise<void> {
    try {
      await this.dataAccess.removeSelfFromBiteTags(biteId);

      await this.toast.present({
        messageKey: 'ate-with-removed',
        outcome: 'success',
      });
    } catch (error) {
      console.error('Failed to remove the user from the Bite:', error);

      await this.toast.present({
        messageKey: 'ate-with-remove-failed',
        outcome: 'failure',
      });
    }
  }

  /**
   * Explains the Bite's dish in the viewer's app language (issue #2106,
   * `UC-IBD` `R-1` to `R-7`).
   *
   * The modal opens at once with a loading state, and the answer is handed in
   * when it arrives. A failed call offers Retry, which asks again in the same
   * modal. The language is the active Transloco language - the device or
   * account language since #2104; the backend falls back to English for any
   * other. Every answer is counted once, as `bite_explanation_requested`.
   */
  async explainBite(bite: Bite): Promise<void> {
    const language = this.transloco.getActiveLang() || 'en';
    const state = signal<BiteExplanationState>({ kind: 'loading' });
    const retry = new EventEmitter<void>();
    const closed = new EventEmitter<void>();
    const modal = await this.modalController.create({
      component: BiteExplanationComponent,
      // Ionic assigns componentProps onto the instance, so inputs are handed
      // over as signals and outputs as emitters - see the share composer.
      componentProps: {
        dishName: signal(bite.name),
        state,
        retry,
        closed,
      },
    });

    const ask = async (): Promise<void> => {
      state.set({ kind: 'loading' });

      const result = await this.explanationDataAccess.explainBite(
        bite.id,
        language,
      );

      this.analytics.logEvent(AnalyticsEvent.BiteExplanationRequested, {
        result: toExplanationResultParam(result),
        language,
      });
      state.set(toExplanationState(result));
    };

    retry.subscribe(() => void ask());
    closed.subscribe(() => void modal.dismiss());

    await modal.present();
    await ask();
  }

  /**
   * Opens the sheet to dispute the creator's labels (GitHub issue #2414),
   * with the label the viewer tapped ticked, sends one dispute per label the
   * viewer ticked, and says what came of it, including why an ineligible
   * account was refused.
   */
  async disputeDietaryLabels(preselected?: DietaryLabel): Promise<void> {
    const { labels } = creatorDietaryLabelsOf(this.biteValue());

    if (!labels.length) {
      return;
    }

    const own = this.ownDietaryVotes();

    await this.dietaryDispute.run(
      {
        labels,
        ownDisputes: (Object.keys(own) as DietaryLabel[]).filter(
          (label) => own[label] === 'dispute',
        ),
        tallies: this.dietaryTallies(),
        preselected,
      },
      (dispute) =>
        this.dataAccess.voteDietaryLabel({ vote: 'dispute', ...dispute }),
    );
  }

  async reportBite(report: {
    biteId: string;
    reason: BiteReportReason;
  }): Promise<void> {
    try {
      const { reported } = await this.dataAccess.reportBite(
        report.biteId,
        report.reason,
      );

      await this.toast.present({
        messageKey: reported ? 'report-bite-sent' : 'report-bite-already-sent',
        outcome: 'success',
      });
    } catch (error) {
      console.error('Failed to report the Bite:', error);

      await this.toast.present({
        messageKey: 'report-bite-failed',
        outcome: 'failure',
      });
    }
  }

  /**
   * Files a report on a review or reply and says it was received (GitHub
   * issue #2117), on the terms {@link reportBite} sets: an already-filed
   * report gets its own words, and a failure says so.
   */
  async reportReview(report: {
    reviewId: string;
    reason: ReviewReportReason;
  }): Promise<void> {
    try {
      const { reported } = await this.dataAccess.reportReview(
        report.reviewId,
        report.reason,
      );

      await this.toast.present({
        messageKey: reported
          ? 'report-review-sent'
          : 'report-review-already-sent',
        outcome: 'success',
      });
    } catch (error) {
      console.error('Failed to report the review:', error);

      await this.toast.present({
        messageKey: 'report-review-failed',
        outcome: 'failure',
      });
    }
  }

  /**
   * The share button (`UC-SBS` `R-1` to `R-3`).
   *
   * On the viewer's own Bite it opens BiteTribe's share menu: the three app
   * entries lead to the image composer, and **More…** is the link share,
   * unchanged. Every other Bite keeps the link share alone, with no menu,
   * until the terms of use of issue #1772 let anyone else's photo be shared.
   *
   * Each step of the menu and the composer is an event of the share funnel
   * (`UC-SBS` `R-29`, issue #1733). The link share on somebody else's Bite opens
   * no menu and is not part of it.
   */
  async onShareBiteClick(bite: Bite): Promise<void> {
    if (!canShareBiteAsImage(bite, this.userId())) {
      await this.dataAccess.shareBite(bite);
      return;
    }

    const choice = await this.presentShareMenu(bite);

    if (!choice) {
      return;
    }

    const target = ANALYTICS_TARGET[choice];
    this.analytics.logEvent(AnalyticsEvent.ShareTargetChosen, {
      bite_id: bite.id,
      target,
    });

    if (choice === 'more') {
      await this.dataAccess.shareBite(bite);
    } else if (choice === 'save-image' || choice === 'share-image') {
      await this.openShareImageComposer(bite, 'story', target);
    } else {
      await this.openShareImageComposer(
        bite,
        FORMAT_FOR_TARGET[choice],
        target,
        choice,
      );
    }
  }

  /**
   * The menu's entries for this platform. A device offers the apps that are
   * installed; a browser offers Save image, Share image… only where it can
   * share files, and More… (`UC-SBS` `R-1`, `R-12`).
   */
  private async shareMenuEntries(): Promise<ShareMenuEntry[]> {
    if (Capacitor.isNativePlatform()) {
      const installed = await Promise.all(
        NATIVE_APP_ENTRIES.map(({ choice }) =>
          this.dataAccess.canShareImageTo(choice),
        ),
      );

      return [
        ...NATIVE_APP_ENTRIES.filter((_, index) => installed[index]),
        MORE_ENTRY,
      ];
    }

    return [
      { choice: 'save-image', labelKey: 'share-menu-save-image' },
      ...(this.dataAccess.canShareImageFiles()
        ? [
            {
              choice: 'share-image' as const,
              labelKey: 'share-menu-share-image',
            },
          ]
        : []),
      MORE_ENTRY,
    ];
  }

  private async presentShareMenu(
    bite: Bite,
  ): Promise<ShareMenuChoice | undefined> {
    const t = (key: string): string => this.transloco.translate(key);
    const sheet = await this.actionSheetController.create({
      header: t('share-menu-title'),
      buttons: [
        ...(await this.shareMenuEntries()).map(({ choice, labelKey }) => ({
          text: t(labelKey),
          data: choice,
          htmlAttributes: { 'data-testid': `share-menu-${choice}` },
        })),
        { text: t('cancel'), role: 'cancel' },
      ],
    });

    await sheet.present();
    this.analytics.logEvent(AnalyticsEvent.ShareMenuOpened, {
      bite_id: bite.id,
    });

    const { data } = await sheet.onDidDismiss<ShareMenuChoice>();

    return data;
  }

  /**
   * `app` is the app the menu entry named. On a device the composer's Share
   * action hands the image to that app directly; everywhere else, and for
   * Save image and Share image…, it opens the share sheet.
   */
  private async openShareImageComposer(
    bite: Bite,
    format: ShareImageFormat,
    target: ShareTarget,
    app?: ShareMenuTarget,
  ): Promise<void> {
    // What every later step of the funnel says about this image. The layout
    // follows the user's picks, so a hand-off names the one that went out.
    const funnel: ShareImageParams = {
      bite_id: bite.id,
      target,
      format,
      template: DEFAULT_SHARE_IMAGE_STYLE.layout,
    };
    const closed = new EventEmitter<void>();
    const layoutChosen = new EventEmitter<ShareImageLayoutId>();
    const celebrationSwitched = new EventEmitter<boolean>();
    // Arrives once the sharer's own Bites are read, after the composer opened;
    // until then the composer offers no celebration switch.
    const celebration = signal<ShareImageCelebration | undefined>(undefined);
    const modal = await this.modalController.create({
      component: ShareImageComposerComponent,
      // Taller than Ionic's default on large screens; see `_globals.scss`.
      cssClass: 'share-image-composer-modal',
      componentProps: {
        // Ionic assigns componentProps onto the instance, so inputs are handed
        // over as signals - see `LocalImagePickerService`.
        bite: signal(bite),
        format: signal(format),
        creatorName: signal(this.sharerDisplayName()),
        celebration,
        saveImage: signal((image: Blob) =>
          this.saveBiteImage(bite, image, funnel),
        ),
        // Absent where the platform cannot share a file, which hides the action.
        shareImage: signal(this.shareAction(bite, funnel, app)),
        closed,
        layoutChosen,
        celebrationSwitched,
      },
    });

    // The key is left out, not set to undefined, while no line goes out.
    const recordCelebration = (on: boolean): void => {
      const moment = celebration();

      if (on && moment) {
        funnel.celebration = toCelebrationParam(moment);
      } else {
        delete funnel.celebration;
      }
    };

    void this.celebrationOf(bite).then((moment) => {
      celebration.set(moment);
      // The switch starts on, so the line goes out unless it is switched off.
      recordCelebration(true);
    });

    celebrationSwitched.subscribe(recordCelebration);

    closed.subscribe(() => {
      void modal.dismiss();
    });

    layoutChosen.subscribe((template) => {
      funnel.template = template;
      this.analytics.logEvent(AnalyticsEvent.ShareTemplateChosen, {
        ...funnel,
      });
    });

    await modal.present();
    this.analytics.logEvent(AnalyticsEvent.ShareComposerOpened, {
      bite_id: bite.id,
      target,
      format,
    });
  }

  /**
   * Which first the Bite was, from the sharer's own Bites (issue #1837). A
   * read that fails offers no celebration rather than a wrong one.
   */
  private async celebrationOf(
    bite: Bite,
  ): Promise<ShareImageCelebration | undefined> {
    try {
      return celebrationOf(bite, await this.dataAccess.ownBites());
    } catch (error) {
      console.error('Failed to read the sharer’s own Bites:', error);
      return undefined;
    }
  }

  /**
   * The name the sharer may put on their image: their BiteTribe display name,
   * read from their profile document, and only while that profile is public
   * (`UC-SBS` `R-8`, `R-9`). Only the sharer's own Bites reach the composer,
   * so the Bite's creator is the sharer.
   */
  private sharerDisplayName(): string | undefined {
    const creator = this.biteCreatorValue();

    return creator?.public ? creator.displayName || undefined : undefined;
  }

  /**
   * What the composer's Share action does: open the menu entry's app on a
   * device, or the share sheet. Nothing where the platform can share no file.
   */
  private shareAction(
    bite: Bite,
    funnel: ShareImageParams,
    app: ShareMenuTarget | undefined,
  ): ((image: Blob) => Promise<void>) | undefined {
    if (app && Capacitor.isNativePlatform()) {
      return (image) => this.handOffToApp(app, bite, image, funnel);
    }

    return this.dataAccess.canShareImageFiles()
      ? (image): Promise<void> => this.shareBiteImage(bite, image, funnel)
      : undefined;
  }

  /**
   * Opens the target app with the composed image (issue #1730). A hand-off that
   * fails falls back to the share sheet with the same image, so the user still
   * has somewhere to send it; the failure is recorded first, and the share
   * sheet then records its own outcome.
   */
  private async handOffToApp(
    app: ShareMenuTarget,
    bite: Bite,
    image: Blob,
    funnel: ShareImageParams,
  ): Promise<void> {
    try {
      await this.dataAccess.shareBiteImageTo(app, bite, image);
      this.analytics.logEvent(AnalyticsEvent.ShareHandoffSucceeded, {
        ...funnel,
        action: 'open_app',
      });

      return;
    } catch (error) {
      if (error instanceof SaveImageDeniedError) {
        this.logHandoffFailed(funnel, 'open_app', 'permission_denied');
      } else if (error instanceof ShareTargetUnavailableError) {
        this.logHandoffFailed(funnel, 'open_app', 'unavailable');
      } else {
        console.error(`Failed to hand the Bite image to ${app}:`, error);
        this.logHandoffFailed(funnel, 'open_app', 'failed');
      }
    }

    await this.shareBiteImage(bite, image, funnel);
  }

  /** Saves the composed image and says how that went. */
  private async saveBiteImage(
    bite: Bite,
    image: Blob,
    funnel: ShareImageParams,
  ): Promise<void> {
    try {
      await this.dataAccess.saveBiteImage(bite, image);
      this.analytics.logEvent(AnalyticsEvent.ShareHandoffSucceeded, {
        ...funnel,
        action: 'save',
      });
      await this.toast.present({
        messageKey: Capacitor.isNativePlatform()
          ? 'share-image-saved'
          : 'share-image-downloaded',
        outcome: 'success',
      });
    } catch (error) {
      if (error instanceof SaveImageDeniedError) {
        this.logHandoffFailed(funnel, 'save', 'permission_denied');
        await this.toast.present({
          messageKey: 'share-image-save-denied',
          outcome: 'failure',
        });
        return;
      }

      console.error('Failed to save the Bite image:', error);
      this.logHandoffFailed(funnel, 'save', 'failed');

      await this.toast.present({
        messageKey: 'share-image-save-failed',
        outcome: 'failure',
      });
    }
  }

  /**
   * Shares the composed image and reports a failure. The composer stays open
   * either way, so a cancelled or failed share can simply be tried again.
   */
  private async shareBiteImage(
    bite: Bite,
    image: Blob,
    funnel: ShareImageParams,
  ): Promise<void> {
    try {
      await this.dataAccess.shareBiteImage(bite, image);
      this.analytics.logEvent(AnalyticsEvent.ShareHandoffSucceeded, {
        ...funnel,
        action: 'share',
      });
    } catch (error) {
      if (isShareCancelled(error)) {
        this.logHandoffFailed(funnel, 'share', 'cancelled');
        return;
      }

      if (error instanceof ShareImageUnavailableError) {
        this.logHandoffFailed(funnel, 'share', 'unavailable');
        await this.toast.present({
          messageKey: 'share-image-unavailable',
          outcome: 'failure',
        });
        return;
      }

      console.error('Failed to share the Bite image:', error);
      this.logHandoffFailed(funnel, 'share', 'failed');

      await this.toast.present({
        messageKey: 'share-image-failed',
        outcome: 'failure',
      });
    }
  }

  private logHandoffFailed(
    funnel: ShareImageParams,
    action: ShareImageAction,
    reason: AnalyticsEventParamMap[typeof AnalyticsEvent.ShareHandoffFailed]['reason'],
  ): void {
    this.analytics.logEvent(AnalyticsEvent.ShareHandoffFailed, {
      ...funnel,
      action,
      reason,
    });
  }

  /**
   * Re-sends a Bite photo whose upload never made it, in one of two flows
   * depending on whether this device still holds the Bite's own copy: a recent
   * Bite posted from here is re-sent straight away, while an older one — or one
   * posted from another device — asks the user to pick from the photos saved
   * locally, the same set the gallery shows. Picking nothing cancels. A photo
   * the image check refused always asks for a different one (issue #2139).
   *
   * Presenting the picker is a workflow decision, so it lives here rather than
   * in the card that raised the request. See GitHub issue #1168.
   */
  async retryBiteImageUpload(bite: Bite): Promise<void> {
    const localCopy = await this.biteDataAccess.findLocalImageForBite(bite);
    const fileUri = localCopy?.uri ?? (await this.localImagePicker.pick())?.uri;

    if (fileUri) {
      await this.biteDataAccess.retryImageUpload(bite, fileUri);
    }
  }
}
