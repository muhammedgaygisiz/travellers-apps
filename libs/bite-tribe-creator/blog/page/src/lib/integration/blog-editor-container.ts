import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IonContent, IonSpinner } from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';
import { PageComponent } from 'common/ui/page';
import { BlogEditorComponent } from '../components/editor/blog-editor';
import { BlogService } from './blog.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BlogEditorComponent,
    PageComponent,
    IonContent,
    IonSpinner,
    TranslocoPipe,
  ],
  template: `
    @if (service.post(); as post) {
      <bt-creator-blog-editor
        class="ion-page"
        [post]="post"
        [tripTitle]="service.trip()?.title ?? ''"
        [tripBites]="service.tripBites()"
        [biteTrails]="service.biteTrails()"
        [authorName]="service.author()?.displayName ?? ''"
        [authorPhotoUrl]="service.author()?.photoUrl"
        [busy]="service.busy()"
        (save)="service.save($event)"
        (publish)="service.publish($event)"
        (unpublish)="service.unpublish()"
      />
    } @else {
      <ta-page
        class="ion-page"
        [chrome]="{
          enableBackButton: true,
          showHeaderMenu: false,
          showFooter: false,
        }"
      >
        <ion-content class="ion-padding ion-text-center">
          @if (service.postMissing()) {
            <p data-testid="blog-post-missing">
              {{ 'blog-post-not-found' | transloco }}
            </p>
          } @else {
            <ion-spinner name="crescent" />
          }
        </ion-content>
      </ta-page>
    }
  `,
})
export class BlogEditorContainer {
  service = inject(BlogService);

  private readonly route = inject(ActivatedRoute);

  /** Read on every entry: Ionic reuses the page for another post. */
  ionViewWillEnter(): void {
    const postId = this.route.snapshot.paramMap.get('postId');

    if (postId) {
      void this.service.openEditor(postId);
    }
  }
}
