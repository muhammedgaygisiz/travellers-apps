import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Bite, BiteTrail, BlogBlock, youTubeThumbnailUrl } from 'model';
import { RichTextViewComponent } from '../rich-text/rich-text-view';

/**
 * The post as the public page will show it (issue #2394, screen 3 of epic
 * #2393), drawn from the editor's unsaved state: one readable column with the
 * title, the author, then the blocks. Nothing is published.
 *
 * The page itself is rendered by a Function (issue #2397). This keeps to its
 * agreed layout so a creator sees the shape of what they will publish.
 */
@Component({
  selector: 'bt-creator-blog-post-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RichTextViewComponent, TranslocoPipe],
  template: `
    <article class="post" data-testid="blog-post-preview">
      <p class="kicker">{{ 'blog' | transloco }}</p>
      <h1>{{ title() }}</h1>
      <div class="author">
        @if (authorPhotoUrl()) {
          <img class="avatar" [src]="authorPhotoUrl()" alt="" />
        }
        <div>
          <strong>{{ authorName() }}</strong>
          <div class="meta">
            {{
              (biteCount() === 1 ? 'blog-trip-one-bite' : 'blog-trip-bites')
                | transloco: { count: biteCount() }
            }}
          </div>
        </div>
      </div>

      @for (block of blocks(); track block.id) {
        @switch (block.type) {
          @case ('heading') {
            <h2>{{ block.text }}</h2>
          }
          @case ('text') {
            <bt-rich-text-view [doc]="block.doc" />
          }
          @case ('bite') {
            @if (bitesById().get(block.biteId); as bite) {
              <figure class="bite-card">
                @if (bite.imagePath) {
                  <img [src]="bite.imagePath" [alt]="bite.name" />
                }
                <figcaption>
                  <strong>{{ bite.name }}</strong>
                  <span>{{ bite.place }}</span>
                </figcaption>
              </figure>
            }
          }
          @case ('youtube') {
            <!-- The editor's preview shows YouTube's own thumbnail; the page
            shows the copy publishing makes (issue #2395). -->
            <div class="video" data-testid="blog-preview-video">
              <img [src]="videoThumbnail()(block.videoId)" alt="" />
              <span class="play" aria-hidden="true">▶</span>
            </div>
          }
          @case ('biteTrail') {
            @if (trailsById().get(block.biteTrailId); as trail) {
              <div class="trail-card" data-testid="blog-preview-trail">
                @if (trail.imagePath) {
                  <img [src]="trail.imagePath" [alt]="trail.name" />
                }
                <div class="trail-card__text">
                  <span class="kicker">{{ 'bite-trail' | transloco }}</span>
                  <strong>{{ trail.name }}</strong>
                  <span class="meta">{{
                    (trail.biteIds?.length === 1
                      ? 'blog-trip-one-bite'
                      : 'blog-trip-bites'
                    ) | transloco: { count: trail.biteIds?.length ?? 0 }
                  }}</span>
                </div>
                <span class="follow">{{
                  'blog-follow-trail' | transloco
                }}</span>
              </div>
            }
          }
        }
      }
    </article>
  `,
  styles: `
    .post {
      max-width: 32rem;
      margin: 0 auto;
      padding: 1rem;
      line-height: 1.7;
    }
    .kicker {
      color: var(--ion-color-medium);
      font-size: 0.8rem;
      margin: 0;
    }
    h1 {
      margin: 0.25rem 0 0.75rem;
    }
    .author {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin-bottom: 1rem;
    }
    .avatar {
      width: 2rem;
      height: 2rem;
      border-radius: 50%;
      object-fit: cover;
    }
    .meta {
      color: var(--ion-color-medium);
      font-size: 0.8rem;
    }
    .bite-card,
    .trail-card,
    .video {
      margin: 0 0 1rem;
      border: 1px solid var(--ion-color-light-shade);
      border-radius: 12px;
      overflow: hidden;
    }
    .bite-card img,
    .video img {
      display: block;
      width: 100%;
      max-height: 18rem;
      object-fit: cover;
    }
    .bite-card figcaption {
      display: flex;
      flex-direction: column;
      padding: 0.5rem 0.75rem;
    }
    .bite-card figcaption span {
      color: var(--ion-color-medium);
      font-size: 0.85rem;
    }
    .trail-card {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.75rem;
      border-color: var(--ion-color-primary);
    }
    .trail-card img {
      width: 4rem;
      height: 4rem;
      border-radius: 8px;
      object-fit: cover;
    }
    .trail-card__text {
      display: flex;
      flex: 1;
      flex-direction: column;
    }
    .follow {
      padding: 0.375rem 0.75rem;
      border-radius: 6px;
      background: var(--ion-color-primary);
      color: var(--ion-color-primary-contrast);
      font-size: 0.85rem;
    }
    .video {
      position: relative;
    }
    .play {
      position: absolute;
      inset: 50% auto auto 50%;
      transform: translate(-50%, -50%);
      padding: 0.25rem 1rem;
      border-radius: 10px;
      background: #ff0000;
      color: #fff;
      font-size: 1.5rem;
    }
  `,
})
export class BlogPostPreviewComponent {
  title = input('');
  authorName = input('');
  authorPhotoUrl = input<string | undefined>();
  blocks = input<BlogBlock[]>([]);
  bites = input<Bite[]>([]);
  biteTrails = input<BiteTrail[]>([]);

  protected readonly trailsById = computed(
    () => new Map(this.biteTrails().map((trail) => [trail.id, trail])),
  );
  /** Where a video's thumbnail is read from; Storybook passes a local image. */
  videoThumbnail = input<(videoId: string) => string>(youTubeThumbnailUrl);

  protected readonly bitesById = computed(
    () => new Map(this.bites().map((bite) => [bite.id, bite])),
  );

  protected readonly biteCount = computed(
    () =>
      this.blocks().filter(
        (block) => block.type === 'bite' && this.bitesById().has(block.biteId),
      ).length,
  );
}
