import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnDestroy,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IonContent, IonText } from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';
import { PageComponent } from 'common/ui/page';
import { CreateBiteTrailService } from './create-bite-trail.service';
import {
  BiteTrailEditSubmission,
  CreateBiteTrailComponent,
} from '../components/page/create-bite-trail.component';

/**
 * Edits a published BiteTrail (GitHub issue #2372), on the create form in
 * edit mode. A trail that is not the signed-in account's own, or no longer
 * exists, gets no form: only a line saying so.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (service.editedTrailValue(); as biteTrail) {
      <create-bite-trail-page
        class="ion-page"
        [bites]="service.bitesValue()"
        [owner]="service.ownerValue()"
        [biteTrail]="biteTrail"
        (submitEdit)="save(biteTrail.id, $event)"
      />
    } @else if (!service.editedTrail.isLoading()) {
      <ta-page
        class="ion-page"
        [chrome]="{
          enableBackButton: true,
          showHeaderMenu: false,
          showFooter: false,
        }"
      >
        <ion-content class="ion-padding">
          <ion-text data-testid="bite-trail-not-found">
            <p>{{ 'bite-trail-not-found' | transloco }}</p>
          </ion-text>
        </ion-content>
      </ta-page>
    }
  `,
  imports: [
    CreateBiteTrailComponent,
    PageComponent,
    IonContent,
    IonText,
    TranslocoPipe,
  ],
})
export class EditBiteTrailContainer implements OnDestroy {
  service = inject(CreateBiteTrailService);

  constructor() {
    this.service.editBiteTrail(
      inject(ActivatedRoute).snapshot.paramMap.get('biteTrailId') ?? undefined,
    );
  }

  save(biteTrailId: string, { edit, image }: BiteTrailEditSubmission): void {
    void this.service.submitBiteTrailEdit(biteTrailId, edit, image);
  }

  ngOnDestroy(): void {
    this.service.editBiteTrail(undefined);
  }
}
