import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonButton, IonContent } from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';

/**
 * The signed-out landing page of the Bite Creator app (issue #2130).
 *
 * It exists because `authGuard` sends an unauthenticated visitor to
 * `PATH.START`. It mirrors the business and admin start pages - same logo,
 * same grid - and, like the admin one, offers no Sign Up: the creator role is
 * granted to an account made in the BiteTribe app, so the app drops the
 * registration route (issue #2330).
 */
@Component({
  selector: 'lib-creator-start',
  templateUrl: './creator-start.html',
  styleUrl: './creator-start.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonContent, IonButton, RouterLink, TranslocoPipe],
})
export class CreatorStart {
  /** The literal path `AUTH_ROUTES` registers; there is no `PATH` entry. */
  readonly loginPath = '/login';
}
