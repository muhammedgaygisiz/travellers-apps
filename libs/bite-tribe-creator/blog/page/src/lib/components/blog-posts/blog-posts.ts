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
  IonBadge,
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonSegment,
  IonSegmentButton,
  IonThumbnail,
} from '@ionic/angular/standalone';
import type { OverlayEventDetail } from '@ionic/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { PageComponent } from 'common/ui/page';
import { addIcons } from 'ionicons';
import { add } from 'ionicons/icons';
import { BlogPostRow, CreatorSection } from '../../blog-types';

const DELETE = 'delete';
const CANCEL = 'cancel';

/** The label and its colour for each state a post can be in. */
const STATUS: Record<BlogPostRow['status'], { key: string; color: string }> = {
  draft: { key: 'blog-post-status-draft', color: 'medium' },
  published: { key: 'blog-post-status-published', color: 'success' },
  changed: { key: 'blog-post-status-changed', color: 'warning' },
  takenDown: { key: 'blog-post-status-takenDown', color: 'danger' },
};

/**
 * The creator's blog posts (epic #2393, issue #2394; screen 1 of the epic).
 *
 * A Blog section beside BiteTrails. Each row shows the first Bite's photo, the
 * title, the trip and where the post stands, with Edit, View (live posts only)
 * and Delete. Delete asks first: it takes the draft and its public page.
 */
@Component({
  selector: 'bt-creator-blog-posts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PageComponent,
    IonContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardContent,
    IonSegment,
    IonSegmentButton,
    IonList,
    IonItem,
    IonLabel,
    IonThumbnail,
    IonBadge,
    IonButton,
    IonIcon,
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
          <ion-segment
            class="sections"
            value="blog"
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
              <ion-card-title>{{
                'blog-your-posts' | transloco
              }}</ion-card-title>
            </ion-card-header>
            <ion-card-content>
              <ion-list lines="full" data-testid="blog-posts-list">
                @for (post of posts(); track post.id) {
                  <ion-item class="post-row" data-testid="blog-post-item">
                    <ion-thumbnail slot="start">
                      @if (post.imageUrl) {
                        <img [src]="post.imageUrl" alt="" />
                      }
                    </ion-thumbnail>
                    <ion-label>
                      <h2>{{ post.title }}</h2>
                      <p class="post-row__trip">{{ post.tripTitle }}</p>
                      <ion-badge
                        data-testid="blog-post-status"
                        [color]="status[post.status].color"
                        >{{ status[post.status].key | transloco }}</ion-badge
                      >
                      <div class="post-actions">
                        <ion-button
                          size="small"
                          data-testid="blog-post-edit"
                          (click)="editPost.emit(post.id)"
                        >
                          {{ 'edit' | transloco }}
                        </ion-button>
                        @if (post.live && post.slug) {
                          <ion-button
                            size="small"
                            fill="outline"
                            target="_blank"
                            rel="noopener"
                            data-testid="blog-post-view"
                            [href]="pageUrl()(post.slug)"
                          >
                            {{ 'blog-post-view' | transloco }}
                          </ion-button>
                        }
                        <ion-button
                          size="small"
                          color="danger"
                          fill="outline"
                          data-testid="blog-post-delete"
                          (click)="postToDelete.set(post.id)"
                        >
                          {{ 'delete' | transloco }}
                        </ion-button>
                      </div>
                    </ion-label>
                  </ion-item>
                } @empty {
                  <p class="empty" data-testid="blog-posts-empty">
                    {{ 'blog-no-posts' | transloco }}
                  </p>
                }
              </ion-list>
              <ion-button
                expand="block"
                class="ion-margin-top"
                data-testid="blog-new-post"
                (click)="newPost.emit()"
              >
                <ion-icon slot="start" name="add" aria-hidden="true" />
                {{ 'blog-new-post' | transloco }}
              </ion-button>
            </ion-card-content>
          </ion-card>
        </div>

        <ion-alert
          data-testid="blog-post-delete-alert"
          [isOpen]="postToDelete() !== null"
          [header]="'blog-post-delete' | transloco"
          [message]="'blog-post-delete-message' | transloco"
          [buttons]="deleteButtons"
          (didDismiss)="onDeleteDismiss($event)"
        />
      </ion-content>
    </ta-page>
  `,
  styleUrl: '../section-page.scss',
})
export class BlogPostsComponent {
  posts = input<BlogPostRow[]>([]);
  isAuthenticated = input(false);
  /** Where a slug's page is, on QA the QA site (see `linkOrigin`). */
  pageUrl = input<(slug: string) => string>(
    (slug) => `/blog/${encodeURIComponent(slug)}`,
  );

  readonly newPost = output<void>();
  readonly editPost = output<string>();
  readonly deletePost = output<string>();
  readonly sectionChange = output<CreatorSection>();
  readonly logoutClick = output<void>();

  protected readonly status = STATUS;
  protected readonly postToDelete = signal<string | null>(null);

  private readonly transloco = inject(TranslocoService);

  protected readonly deleteButtons = [
    { text: this.transloco.translate('cancel'), role: CANCEL },
    { text: this.transloco.translate('delete'), role: DELETE },
  ];

  constructor() {
    addIcons({ add });
  }

  protected onSection(value: unknown): void {
    if (value === 'bite-trails') {
      this.sectionChange.emit(value);
    }
  }

  protected onDeleteDismiss(event: CustomEvent<OverlayEventDetail>): void {
    const postId = this.postToDelete();

    if (event.detail.role === DELETE && postId) {
      this.deletePost.emit(postId);
    }

    this.postToDelete.set(null);
  }
}
