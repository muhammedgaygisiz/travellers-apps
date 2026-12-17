import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { IonButton, IonSpinner, NavController } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  YearRecapDataAccessService,
  type YearRecap,
} from 'bite-tribe/year-recap-data-access';
import { YearRecapPlayerComponent } from 'bite-tribe/year-recap-ui';
import { PATH } from 'utils';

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
        [active]="onScreen()"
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

  protected readonly recap = signal<YearRecap | undefined>(undefined);
  protected readonly failed = signal(false);
  protected readonly onScreen = signal(true);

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

  protected close(): void {
    void this.navController.navigateBack([PATH.HOME]);
  }
}
