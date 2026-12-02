import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonTitle,
  IonToolbar,
} from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { close, logoYoutube } from 'ionicons/icons';
import { parseYouTubeVideoId, youTubeThumbnailUrl } from 'model';

/**
 * "Add a video" (issue #2395): the creator pastes a YouTube link, sees the
 * video's thumbnail, and adds it. The block keeps the video id only. A link
 * that names no YouTube video is refused with a message.
 *
 * The thumbnail here comes from YouTube itself, for the creator only. The
 * page shows our own copy, made at publish, so a reader's browser contacts
 * YouTube only when the reader plays the video.
 */
@Component({
  selector: 'bt-creator-video-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Ionic lays a modal's header and scrolling content out on an `ion-page`.
  host: { class: 'ion-page' },
  imports: [
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonIcon,
    IonContent,
    IonInput,
    TranslocoPipe,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>{{ 'blog-add-video' | transloco }}</ion-title>
        <ion-buttons slot="end">
          <ion-button
            data-testid="blog-video-sheet-close"
            [attr.aria-label]="'close' | transloco"
            (click)="closeSheet.emit()"
          >
            <ion-icon slot="icon-only" name="close" aria-hidden="true" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      <ion-input
        fill="outline"
        type="url"
        inputmode="url"
        labelPlacement="stacked"
        data-testid="blog-video-link"
        [label]="'blog-video-link' | transloco"
        [placeholder]="'blog-video-link-placeholder' | transloco"
        [value]="link()"
        (ionInput)="onInput($event.detail.value ?? '')"
      />
      @if (videoId(); as id) {
        <div class="preview" data-testid="blog-video-preview">
          <img [src]="thumbnail()(id)" alt="" />
          <ion-icon name="logo-youtube" aria-hidden="true" />
        </div>
      } @else if (touched() && link().trim()) {
        <p class="error" data-testid="blog-video-error">
          {{ 'blog-video-not-youtube' | transloco }}
        </p>
      }
      <ion-button
        expand="block"
        class="ion-margin-top"
        data-testid="blog-video-add"
        [disabled]="!videoId()"
        (click)="add()"
      >
        {{ 'bite-sequence-add' | transloco }}
      </ion-button>
    </ion-content>
  `,
  styles: `
    .preview {
      position: relative;
      margin-top: 1rem;
      border-radius: 12px;
      overflow: hidden;
    }
    .preview img {
      display: block;
      width: 100%;
    }
    .preview ion-icon {
      position: absolute;
      inset: 50% auto auto 50%;
      transform: translate(-50%, -50%);
      font-size: 3.5rem;
      color: #ff0000;
    }
    .error {
      color: var(--ion-color-danger);
      font-size: 0.9rem;
    }
  `,
})
export class VideoSheetComponent {
  /** Where a video's thumbnail is read from; Storybook passes a local image. */
  thumbnail = input<(videoId: string) => string>(youTubeThumbnailUrl);

  readonly addVideo = output<string>();
  readonly closeSheet = output<void>();

  protected readonly link = signal('');
  protected readonly touched = signal(false);
  protected readonly videoId = computed(() => parseYouTubeVideoId(this.link()));

  constructor() {
    addIcons({ close, logoYoutube });
  }

  protected onInput(value: string): void {
    this.link.set(value);
    this.touched.set(true);
  }

  protected add(): void {
    const videoId = this.videoId();

    if (videoId) {
      this.addVideo.emit(videoId);
      this.link.set('');
      this.touched.set(false);
    }
  }
}
