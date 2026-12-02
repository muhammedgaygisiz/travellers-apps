import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonBadge,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonModal,
  IonThumbnail,
  IonTitle,
  IonToolbar,
} from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';
import { PageComponent } from 'common/ui/page';
import { addIcons } from 'ionicons';
import {
  documentTextOutline,
  arrowDown,
  arrowUp,
  close,
  eyeOutline,
  logoYoutube,
  mapOutline,
  trailSignOutline,
  restaurantOutline,
  textOutline,
} from 'ionicons/icons';
import {
  Bite,
  BiteTrail,
  BLOG_HEADING_MAX_LENGTH,
  BLOG_POST_MAX_BLOCKS,
  BLOG_POST_TITLE_MAX_LENGTH,
  BlogBlock,
  BlogPost,
  BlogPostInvalidError,
  blogPostStatusOf,
  parseBlogBlocks,
  parseBlogTitle,
  RichTextDoc,
  slugifyBlogTitle,
  youTubeThumbnailUrl,
} from 'model';
import { BlogPostEdit } from 'bite-tribe-creator/blog-data-access';
import { BiteSheetComponent } from '../bite-sheet/bite-sheet';
import { BlogPostPreviewComponent } from '../preview/blog-post-preview';
import { VideoSheetComponent } from '../video-sheet/video-sheet';
import { TrailSheetComponent } from '../trail-sheet/trail-sheet';
import {
  EMPTY_RICH_TEXT,
  RichTextEditorComponent,
} from '../rich-text/rich-text-editor';

let nextId = 0;

/** A block id unique within the post, at most 40 characters. */
export const newBlockId = (): string =>
  `${Date.now().toString(36)}-${(nextId++).toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;

const hasText = (doc: RichTextDoc): boolean =>
  JSON.stringify(doc).includes('"type":"text"');

/**
 * Drops what the creator left empty - a heading with no words, a text block
 * with no text - and checks the rest with the model's checks, the same ones
 * `publishBlogPost` runs. Throws a {@link BlogPostInvalidError} on the first
 * thing the model refuses.
 */
export const cleanEdit = (
  title: string,
  blocks: BlogBlock[],
): BlogPostEdit => ({
  title: parseBlogTitle(title),
  blocks: parseBlogBlocks(
    blocks.filter((block) =>
      block.type === 'heading'
        ? block.text.trim().length > 0
        : block.type === 'text'
          ? hasText(block.doc)
          : true,
    ),
  ),
});

/**
 * The blog post editor (epic #2393, issue #2394; screen 2 of the epic).
 *
 * The title, then the blocks as bordered rows, each moved up or down and
 * removed on its row, the way the Bite list of a BiteTrail works. A new block
 * goes at the end. Save keeps the draft; Publish saves and puts it live.
 * Preview shows the post as the page will, without publishing.
 */
@Component({
  selector: 'bt-creator-blog-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PageComponent,
    IonContent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonIcon,
    IonInput,
    IonThumbnail,
    IonBadge,
    IonModal,
    FormsModule,
    TranslocoPipe,
    RichTextEditorComponent,
    BiteSheetComponent,
    BlogPostPreviewComponent,
    VideoSheetComponent,
    TrailSheetComponent,
  ],
  templateUrl: './blog-editor.component.html',
  styleUrl: './blog-editor.scss',
})
export class BlogEditorComponent {
  post = input.required<BlogPost>();
  tripTitle = input('');
  tripBites = input<Bite[]>([]);
  /** The creator's own BiteTrails, for the Trail block (issue #2396). */
  biteTrails = input<BiteTrail[]>([]);
  authorName = input('');
  authorPhotoUrl = input<string | undefined>();
  busy = input(false);
  /** Where a video's thumbnail is read from; Storybook passes a local image. */
  videoThumbnail = input<(videoId: string) => string>(youTubeThumbnailUrl);

  readonly save = output<BlogPostEdit>();
  readonly publish = output<BlogPostEdit>();
  readonly unpublish = output<void>();

  protected readonly titleMaxLength = BLOG_POST_TITLE_MAX_LENGTH;
  protected readonly headingMaxLength = BLOG_HEADING_MAX_LENGTH;
  protected readonly emptyText = EMPTY_RICH_TEXT;

  protected readonly title = linkedSignal(() => this.post().title);
  protected readonly blocks = linkedSignal<BlogBlock[]>(
    () => this.post().blocks ?? [],
  );

  protected readonly biteSheetOpen = signal(false);
  protected readonly videoSheetOpen = signal(false);
  protected readonly trailSheetOpen = signal(false);
  protected readonly previewOpen = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly bitesById = computed(
    () => new Map(this.tripBites().map((bite) => [bite.id, bite])),
  );

  protected readonly trailsById = computed(
    () => new Map(this.biteTrails().map((trail) => [trail.id, trail])),
  );

  protected readonly tripBiteIds = computed(() =>
    this.tripBites().map((bite) => bite.id),
  );

  protected readonly linkedTrailIds = computed(() =>
    this.blocks().flatMap((block) =>
      block.type === 'biteTrail' ? [block.biteTrailId] : [],
    ),
  );

  protected readonly chosenBiteIds = computed(() =>
    this.blocks().flatMap((block) =>
      block.type === 'bite' ? [block.biteId] : [],
    ),
  );

  protected readonly full = computed(
    () => this.blocks().length >= BLOG_POST_MAX_BLOCKS,
  );

  /** The live address, or the one the title would make at first publish. */
  protected readonly address = computed(
    () => `/blog/${this.post().slug ?? slugifyBlogTitle(this.title())}`,
  );

  protected readonly live = computed(
    () => this.post().publishedAtTimestamp !== undefined,
  );

  /** Edits not saved yet, compared with what was loaded or last saved. */
  protected readonly dirty = computed(
    () =>
      this.title() !== this.post().title ||
      JSON.stringify(this.blocks()) !==
        JSON.stringify(this.post().blocks ?? []),
  );

  protected readonly status = computed(() =>
    this.dirty() && this.live() ? 'changed' : blogPostStatusOf(this.post()),
  );

  constructor() {
    addIcons({
      documentTextOutline,
      arrowDown,
      arrowUp,
      close,
      eyeOutline,
      logoYoutube,
      mapOutline,
      trailSignOutline,
      restaurantOutline,
      textOutline,
    });
  }

  protected addHeading(): void {
    this.append({ id: newBlockId(), type: 'heading', text: '' });
  }

  protected addText(): void {
    this.append({ id: newBlockId(), type: 'text', doc: EMPTY_RICH_TEXT });
  }

  protected addBite(bite: Bite): void {
    if (this.chosenBiteIds().includes(bite.id)) {
      return;
    }

    this.append({ id: newBlockId(), type: 'bite', biteId: bite.id });
  }

  /** Adds the pasted video (issue #2395) and closes its sheet. */
  protected addVideo(videoId: string): void {
    this.append({ id: newBlockId(), type: 'youtube', videoId });
    this.videoSheetOpen.set(false);
  }

  /**
   * Links one of the creator's BiteTrails (issue #2396). It goes at the end,
   * where the post leads on to the trail, and can be moved like any block.
   */
  protected addTrail(biteTrailId: string): void {
    if (!this.linkedTrailIds().includes(biteTrailId)) {
      this.append({ id: newBlockId(), type: 'biteTrail', biteTrailId });
    }
    this.trailSheetOpen.set(false);
  }

  protected move(index: number, offset: -1 | 1): void {
    const target = index + offset;
    const blocks = [...this.blocks()];

    if (target < 0 || target >= blocks.length) {
      return;
    }

    [blocks[index], blocks[target]] = [blocks[target], blocks[index]];
    this.blocks.set(blocks);
  }

  protected remove(index: number): void {
    this.blocks.update((blocks) => blocks.filter((_, i) => i !== index));
  }

  protected setHeading(index: number, text: string): void {
    this.replace(index, (block) =>
      block.type === 'heading' ? { ...block, text } : block,
    );
  }

  protected setText(index: number, doc: RichTextDoc): void {
    this.replace(index, (block) =>
      block.type === 'text' ? { ...block, doc } : block,
    );
  }

  protected onSave(): void {
    const edit = this.checkedEdit();

    if (edit) {
      this.save.emit(edit);
    }
  }

  protected onPublish(): void {
    const edit = this.checkedEdit();

    if (edit) {
      this.publish.emit(edit);
    }
  }

  private checkedEdit(): BlogPostEdit | undefined {
    try {
      const edit = cleanEdit(this.title(), this.blocks());

      this.error.set(null);
      this.title.set(edit.title);
      this.blocks.set(edit.blocks);

      return edit;
    } catch (error) {
      if (error instanceof BlogPostInvalidError) {
        this.error.set(error.message);

        return undefined;
      }

      throw error;
    }
  }

  private append(block: BlogBlock): void {
    if (!this.full()) {
      this.blocks.update((blocks) => [...blocks, block]);
    }
  }

  private replace(
    index: number,
    change: (block: BlogBlock) => BlogBlock,
  ): void {
    this.blocks.update((blocks) =>
      blocks.map((block, i) => (i === index ? change(block) : block)),
    );
  }
}
