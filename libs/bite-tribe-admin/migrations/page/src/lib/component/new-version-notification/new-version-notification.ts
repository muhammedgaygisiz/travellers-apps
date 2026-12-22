import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { AlertController, IonButton, IonContent } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { PageComponent } from 'common/ui/page';
import {
  NewVersionNotificationState,
  ReleasePlatform,
} from '../../model/new-version-notification';
import { YearRecapOpeningState } from '../../model/year-recap-opening';

const NEW_VERSION_STATUS_KEYS: Record<
  NewVersionNotificationState['status'],
  string
> = {
  sending: 'new-version-notification-sending',
  sent: 'new-version-notification-sent',
  failed: 'new-version-notification-failed',
};

const YEAR_RECAP_STATUS_KEYS: Record<YearRecapOpeningState['status'], string> =
  {
    unknown: 'year-recap-opening-unknown',
    closed: 'year-recap-opening-is-closed',
    open: 'year-recap-opening-is-open',
    opening: 'year-recap-opening-opening',
    failed: 'year-recap-opening-failed',
  };

/**
 * Announces a released app version to one store's installations, and opens
 * the year-end recap once its build is in both stores (issue #2551).
 *
 * Its own operator surface rather than a section of one long migrations page:
 * an operator opens this the moment a store starts serving a build, and has no
 * reason to scroll past a Bite table to reach it (issue #1473).
 */
@Component({
  selector: 'lib-new-version-notification',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageComponent, IonContent, IonButton, TranslocoPipe, DatePipe],
  templateUrl: './new-version-notification.html',
  styleUrl: '../migration-page.scss',
})
export class NewVersionNotification {
  private readonly alertController = inject(AlertController);
  private readonly transloco = inject(TranslocoService);

  readonly notification = input<NewVersionNotificationState | null>(null);
  readonly yearRecap = input<YearRecapOpeningState>({ status: 'unknown' });

  readonly sendNewVersionNotification = output<ReleasePlatform>();
  readonly openYearRecap = output<void>();
  readonly logoutClick = output<void>();

  /** The Transloco key saying whether the recap is open. */
  readonly yearRecapStatusKey = computed(
    () => YEAR_RECAP_STATUS_KEYS[this.yearRecap().status],
  );

  /** Open, or on its way: pressing again would change nothing. */
  readonly canOpenYearRecap = computed(
    () => !['open', 'opening'].includes(this.yearRecap().status),
  );

  /** True while a send is in flight, so neither button can fire twice. */
  readonly isSending = computed(
    () => this.notification()?.status === 'sending',
  );

  /**
   * The Transloco key describing the last announcement, or `null` when none has
   * been triggered in this session.
   */
  readonly statusKey = computed(() => {
    const state = this.notification();

    return state ? NEW_VERSION_STATUS_KEYS[state.status] : null;
  });

  /** Interpolation for the status message: which store, and how far it got. */
  readonly statusParams = computed(() => {
    const state = this.notification();

    return {
      platform: state?.platform ?? '',
      tokenCount: state?.result?.tokenCount ?? 0,
      userCount: state?.result?.userCount ?? 0,
    };
  });

  notifyNewVersion(platform: ReleasePlatform): void {
    this.sendNewVersionNotification.emit(platform);
  }

  /**
   * Asks before opening: the card appears on every member's home page at
   * once, and nothing closes it before the end of January.
   */
  async confirmOpenYearRecap(): Promise<void> {
    const alert = await this.alertController.create({
      header: this.transloco.translate('year-recap-opening-confirm-title'),
      message: this.transloco.translate('year-recap-opening-confirm-message'),
      buttons: [
        { text: this.transloco.translate('cancel'), role: 'cancel' },
        {
          text: this.transloco.translate('year-recap-opening-open'),
          role: 'confirm',
          handler: (): void => this.openYearRecap.emit(),
        },
      ],
    });

    await alert.present();
  }
}
