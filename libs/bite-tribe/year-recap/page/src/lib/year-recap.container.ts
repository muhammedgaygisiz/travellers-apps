import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  inject,
  signal,
} from '@angular/core';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import {
  IonButton,
  IonSpinner,
  ModalController,
  NavController,
} from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  ShareImageHandOffService,
  type ShareImageReport,
} from 'bite-tribe/share-image-data-access';
import {
  YearRecapDataAccessService,
  type YearRecap,
} from 'bite-tribe/year-recap-data-access';
import {
  YearRecapPlayerComponent,
  YearRecapShareComponent,
  type ShareableYearRecapSlide,
  type YearRecapShareChoice,
} from 'bite-tribe/year-recap-ui';
import type { YearRecapSharedParams } from 'ta-firestore';
import { PATH } from 'utils';

/** A slide as `year_recap_shared` names it. */
const ANALYTICS_SLIDE: Record<
  ShareableYearRecapSlide['kind'],
  YearRecapSharedParams['slide']
> = {
  year: 'year',
  bestDish: 'best_dish',
  taste: 'taste',
  foodieType: 'foodie_type',
  crowdFavourite: 'crowd_favourite',
  tribe: 'tribe',
};

/** Where the image went, in the names the Bite's share funnel uses. */
const ANALYTICS_TARGET: Record<
  YearRecapShareChoice,
  YearRecapSharedParams['target']
> = {
  'instagram-story': 'instagram_story',
  'instagram-post': 'instagram_post',
  'facebook-story': 'facebook_story',
  'share-image': 'share_image',
  'save-image': 'save',
};

/**
 * The year-end recap's page (GitHub issue #2538). Opened while no recap is
 * open, as from an old link, it goes to the home page.
 */
@Component({
  selector: 'bt-year-recap-container',
  template: `
    @if (recap(); as open) {
      <bt-year-recap-player
        [slides]="open.slides"
        [totals]="open.totals"
        [people]="open.people"
        [active]="onScreen() && !sharing()"
        (shared)="share($event, open)"
        (finished)="dataAccess.trackFinished()"
        (closed)="close()"
      />
    } @else {
      <div class="waiting">
        @if (failed()) {
          <p role="alert">{{ 'year-recap-failed' | transloco }}</p>
          <ion-button data-testid="year-recap-retry" (click)="load()">
            {{ 'try-again' | transloco }}
          </ion-button>
          <ion-button fill="clear" color="light" (click)="close()">
            {{ 'year-recap-close' | transloco }}
          </ion-button>
        } @else {
          <ion-spinner [attr.aria-label]="'loading' | transloco" />
        }
      </div>
    }
  `,
  styles: `
    .waiting {
      display: flex;
      flex: 1;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 24px;
      background: #1a1c22;
      color: #fff;
      font-family: var(--ion-font-family);
      text-align: center;
    }
  `,
  host: { class: 'ion-page' },
  imports: [IonButton, IonSpinner, TranslocoPipe, YearRecapPlayerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class YearRecapContainer {
  protected readonly dataAccess = inject(YearRecapDataAccessService);
  private readonly navController = inject(NavController);
  private readonly modalController = inject(ModalController);
  private readonly transloco = inject(TranslocoService);
  private readonly shareImage = inject(ShareImageHandOffService);

  protected readonly recap = signal<YearRecap | undefined>(undefined);
  protected readonly failed = signal(false);
  protected readonly onScreen = signal(true);
  /** The share screen is open, or about to be; the slides wait. */
  protected readonly sharing = signal(false);

  constructor() {
    void this.load();
  }

  ionViewDidEnter(): void {
    this.onScreen.set(true);
    void FirebaseAnalytics.setCurrentScreen({ screenName: 'Year recap' });
  }

  ionViewWillLeave(): void {
    this.onScreen.set(false);
  }

  protected async load(): Promise<void> {
    this.failed.set(false);

    try {
      const recap = await this.dataAccess.loadRecap();

      if (!recap) {
        this.close();
        return;
      }

      this.recap.set(recap);
      this.dataAccess.trackOpened(recap.slides.length);
    } catch (error) {
      console.error('Could not load the year recap:', error);
      this.failed.set(true);
    }
  }

  /** Opens the share screen of one slide (GitHub issue #2539). */
  protected async share(
    slide: ShareableYearRecapSlide,
    { totals }: YearRecap,
  ): Promise<void> {
    if (this.sharing()) {
      return;
    }

    this.sharing.set(true);

    try {
      const closed = new EventEmitter<void>();
      const modal = await this.modalController.create({
        component: YearRecapShareComponent,
        // As tall as the Bite's composer on large screens; `_globals.scss`.
        cssClass: 'share-image-composer-modal',
        htmlAttributes: {
          'aria-label': this.transloco.translate('share-image-title'),
        },
        componentProps: {
          slide: signal(slide),
          totals: signal(totals),
          choices: signal(await this.shareChoices()),
          handOver: signal((choice: YearRecapShareChoice, image: Blob) =>
            this.handOver(slide, totals.year, choice, image),
          ),
          closed,
        },
      });

      closed.subscribe(() => void modal.dismiss());
      await modal.present();
      await modal.onDidDismiss();
    } finally {
      this.sharing.set(false);
    }
  }

  /** The same places as for a Bite (`UC-SBS` `R-12`). */
  private async shareChoices(): Promise<YearRecapShareChoice[]> {
    return [
      ...(await this.shareImage.installedApps()),
      ...(this.shareImage.canShareFiles() ? (['share-image'] as const) : []),
      'save-image',
    ];
  }

  private handOver(
    slide: ShareableYearRecapSlide,
    year: number,
    choice: YearRecapShareChoice,
    image: Blob,
  ): Promise<void> {
    const name = ANALYTICS_SLIDE[slide.kind];
    const fileName = `bitetribe-${year}-${name.replace('_', '-')}.jpg`;
    const report: ShareImageReport = ({ action, failure }) => {
      if (!failure) {
        // An app that did not open leaves the image to the share sheet.
        this.dataAccess.trackShared(
          name,
          action === 'share' ? 'share_image' : ANALYTICS_TARGET[choice],
        );
      }
    };

    switch (choice) {
      case 'save-image':
        return this.shareImage.save(image, fileName, report);
      case 'share-image':
        return this.shareImage.share(image, fileName, report);
      default:
        return this.shareImage.openApp(choice, image, fileName, report);
    }
  }

  protected close(): void {
    void this.navController.navigateBack([PATH.HOME]);
  }
}
