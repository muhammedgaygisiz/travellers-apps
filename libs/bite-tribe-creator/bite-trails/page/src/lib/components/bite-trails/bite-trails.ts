import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  IonAlert,
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonItem,
  IonLabel,
  IonList,
  IonSegment,
  IonSegmentButton,
  IonText,
} from '@ionic/angular/standalone';
import type { OverlayEventDetail } from '@ionic/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { PageComponent } from 'common/ui/page';
import { BiteTrail } from 'model';
import { photoRefusalReasonKey } from 'bite-tribe-common/bite';
import { linkOrigin, PATH } from 'utils';

const DELETE = 'delete';
const CANCEL = 'cancel';

/**
 * The Bite Creator app's home page (issue #2130): the BiteTrails the signed-in
 * account owns, and the way to create another.
 *
 * Each row carries its actions the way the consumer app's trips and bucket
 * lists do. Edit opens the trail's form, and saving goes live (issue #2372).
 * Delete is final and asks first (issue #2373): there is no draft or
 * unpublished state to fall back to.
 */
@Component({
  selector: 'bt-creator-bite-trails',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PageComponent,
    IonContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardContent,
    IonList,
    IonSegment,
    IonSegmentButton,
    IonItem,
    IonLabel,
    IonText,
    IonButton,
    IonAlert,
    TranslocoPipe,
  ],
  template: `
    <ta-page
      [chrome]="{ showFooter: false, fullWidth: true }"
      [isAuthenticated]="isAuthenticated()"
      (logoutClick)="logoutClick.emit()"
    >
      <ion-content class="ion-padding">
        <div class="section-page">
          <!-- The app's two sections, BiteTrails and the Blog (epic #2393). -->
          <ion-segment
            class="sections"
            value="bite-trails"
            data-testid="creator-sections"
            (ionChange)="onSection($event.detail.value)"
          >
            <ion-segment-button value="bite-trails">
              {{ 'creator-section-bite-trails' | transloco }}
            </ion-segment-button>
            <ion-segment-button value="blog" data-testid="creator-section-blog">
              {{ 'blog' | transloco }}
            </ion-segment-button>
          </ion-segment>
          <ion-card>
            <ion-card-header>
              <ion-card-title>{{ 'bite-trails' | transloco }}</ion-card-title>
            </ion-card-header>
            <ion-card-content class="section-page__list">
              <ion-list lines="full" data-testid="bite-trails-list">
                @for (biteTrail of biteTrails(); track biteTrail.id) {
                  <ion-item data-testid="bite-trail-item">
                    <ion-label>
                      <h2>{{ biteTrail.name }}</h2>
                      <!-- Only the image check publishes the photo (GitHub
                      issue #2141); until it has, the owner is told where it
                      stands, and a refused one why. -->
                      @switch (biteTrail.imageStatus) {
                        @case ('pending') {
                          <p data-testid="bite-trail-photo-pending">
                            {{ 'bite-trail-photo-checking' | transloco }}
                          </p>
                        }
                        @case ('failed') {
                          <p data-testid="bite-trail-photo-failed">
                            {{ 'image-upload-failed' | transloco }}
                          </p>
                        }
                        @case ('refused') {
                          <p data-testid="bite-trail-photo-refused">
                            <ion-text color="danger">
                              {{ 'photo-refused' | transloco }}.
                              {{
                                refusalReasonKey(biteTrail.imageRefusalCategory)
                                  | transloco
                              }}
                            </ion-text>
                          </p>
                        }
                      }
                      <div class="bite-trail-actions">
                        <!-- Where followers see it: the consumer app's page
                        for the trail, on QA the QA site (issue #2330). -->
                        <ion-button
                          size="small"
                          fill="outline"
                          target="_blank"
                          rel="noopener"
                          data-testid="bite-trail-view"
                          [href]="consumerUrl(biteTrail.id)"
                        >
                          {{ 'bite-trail-view' | transloco }}
                        </ion-button>
                        <ion-button
                          size="small"
                          data-testid="bite-trail-edit"
                          (click)="editBiteTrail.emit(biteTrail.id)"
                        >
                          {{ 'edit' | transloco }}
                        </ion-button>
                        <ion-button
                          size="small"
                          color="danger"
                          data-testid="bite-trail-delete"
                          (click)="openDeleteConfirmation(biteTrail.id)"
                        >
                          {{ 'delete' | transloco }}
                        </ion-button>
                      </div>
                    </ion-label>
                  </ion-item>
                } @empty {
                  <p>{{ 'no-bite-trails-found' | transloco }}</p>
                }
              </ion-list>
              <ion-button
                expand="block"
                class="ion-margin-top"
                data-testid="create-bite-trail"
                (click)="createBiteTrailClick.emit()"
              >
                {{ 'create-bite-trail' | transloco }}
              </ion-button>
            </ion-card-content>
          </ion-card>
        </div>

        <ion-alert
          data-testid="bite-trail-delete-alert"
          [isOpen]="biteTrailToDelete() !== null"
          [header]="'delete-bite-trail' | transloco"
          [message]="
            'are-you-sure-you-want-to-delete-this-bite-trail' | transloco
          "
          [buttons]="deleteButtons"
          (didDismiss)="onDeleteDismiss($event)"
        />
      </ion-content>
    </ta-page>
  `,
  styleUrl: '../section-page.scss',
})
export class BiteTrailsComponent {
  biteTrails = input<BiteTrail[]>();
  isAuthenticated = input(false);

  readonly logoutClick = output();
  readonly createBiteTrailClick = output<void>();
  readonly deleteBiteTrail = output<string>();
  readonly editBiteTrail = output<string>();
  /** Opens the Blog section (epic #2393). */
  readonly blogClick = output<void>();

  protected onSection(value: unknown): void {
    if (value === 'blog') {
      this.blogClick.emit();
    }
  }

  readonly refusalReasonKey = photoRefusalReasonKey;

  private readonly origin = linkOrigin();

  /** The trail's page in the BiteTribe app (issue #2330). */
  protected consumerUrl(biteTrailId: string): string {
    return `${this.origin}/${PATH.BITE_TRAIL}/${encodeURIComponent(biteTrailId)}`;
  }

  private readonly transloco = inject(TranslocoService);

  /** The trail the confirmation is open for, or `null` while it is closed. */
  protected readonly biteTrailToDelete = signal<string | null>(null);

  protected readonly deleteButtons = [
    { text: this.transloco.translate('cancel'), role: CANCEL },
    { text: this.transloco.translate('delete'), role: DELETE },
  ];

  protected openDeleteConfirmation(biteTrailId: string): void {
    this.biteTrailToDelete.set(biteTrailId);
  }

  protected onDeleteDismiss(event: CustomEvent<OverlayEventDetail>): void {
    const biteTrailId = this.biteTrailToDelete();

    if (event.detail.role === DELETE && biteTrailId) {
      this.deleteBiteTrail.emit(biteTrailId);
    }

    this.biteTrailToDelete.set(null);
  }
}
