import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  Injector,
  input,
  OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { IonIcon, IonSpinner } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { loadBiteImageForCanvas } from 'bite-tribe-common/bite';
import {
  FOODIE_TYPE_CHARACTERS,
  loadFonts,
  loadImage,
  rasterise,
  SHARE_IMAGE_APP_FORMAT,
  SHARE_IMAGE_LOGO_SRC,
  YEAR_RECAP_CREW,
  YearRecapImageComponent,
  type CanvasImage,
  type ShareImageFormat,
  type YearRecapImageAssets,
} from 'bite-tribe/share-image-ui';
import type { YearRecapTotals } from 'model';
import type { SocialShareTarget } from 'social-share';
import {
  yearRecapImageBites,
  yearRecapImageContent,
  type ShareableYearRecapSlide,
} from './year-recap-image';

/** Where a recap image can go: an app, the share sheet or the photos. */
export type YearRecapShareChoice =
  SocialShareTarget | 'share-image' | 'save-image';

const ICONS: Record<YearRecapShareChoice, string> = {
  'instagram-story': 'logo-instagram',
  'instagram-post': 'logo-instagram',
  'facebook-story': 'logo-facebook',
  'share-image': 'share-social-outline',
  'save-image': 'download-outline',
};

const formatFor = (choice: YearRecapShareChoice): ShareImageFormat =>
  choice === 'share-image' || choice === 'save-image'
    ? 'story'
    : SHARE_IMAGE_APP_FORMAT[choice];

const LOGO = { id: 'logo', src: SHARE_IMAGE_LOGO_SRC };

/** The drawings a slide's image shows; the logo is on every one. */
const drawingsFor = (
  slide: ShareableYearRecapSlide,
): readonly { id: string; src: string }[] => {
  switch (slide.kind) {
    case 'tribe':
      return YEAR_RECAP_CREW;
    case 'foodieType':
      return [
        LOGO,
        { id: slide.foodieType, src: FOODIE_TYPE_CHARACTERS[slide.foodieType] },
      ];
    default:
      return [LOGO];
  }
};

/** Everything that loaded, by id; a file that did not is left out. */
const loadAll = async <T>(
  items: readonly T[],
  id: (item: T) => string,
  load: (item: T) => Promise<CanvasImage>,
): Promise<Map<string, CanvasImage>> => {
  const loaded = new Map<string, CanvasImage>();

  await Promise.all(
    items.map(async (item) => {
      try {
        loaded.set(id(item), await load(item));
      } catch (error) {
        console.error('A picture of the recap image did not load:', error);
      }
    }),
  );

  return loaded;
};

/**
 * The share screen of one recap slide (GitHub issue #2539): the image above
 * the places it can go to.
 *
 * Opened as a modal: Ionic assigns its props onto the instance, so the inputs
 * arrive as signals, as for the Bite's `ShareImageComposerComponent`.
 */
@Component({
  selector: 'bt-year-recap-share',
  templateUrl: './year-recap-share.component.html',
  styleUrl: './year-recap-share.component.scss',
  imports: [IonIcon, IonSpinner, TranslocoPipe, YearRecapImageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class YearRecapShareComponent implements OnInit {
  readonly slide = input.required<ShareableYearRecapSlide>();
  readonly totals = input.required<YearRecapTotals>();
  readonly choices = input.required<YearRecapShareChoice[]>();
  /** Takes the finished image. Resolves once it is out of the app's hands. */
  readonly handOver =
    input.required<
      (choice: YearRecapShareChoice, image: Blob) => Promise<void>
    >();
  readonly closed = output<void>();

  private readonly transloco = inject(TranslocoService);
  private readonly injector = inject(Injector);
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  /** Read so that the image is drawn again once its texts have arrived. */
  private readonly translation = toSignal(this.transloco.selectTranslation());

  protected readonly content = computed(() => {
    this.translation();

    return yearRecapImageContent(
      this.slide(),
      this.totals(),
      (key, params) => this.transloco.translate(key, params),
      this.lang(),
    );
  });

  protected readonly rows = computed(() =>
    this.choices().map((choice) => ({
      choice,
      icon: ICONS[choice],
      labelKey: `share-menu-${choice}`,
    })),
  );

  /** A 9:16 image, until an app that takes another shape is picked. */
  protected readonly format = signal<ShareImageFormat>('story');
  protected readonly assets = signal<YearRecapImageAssets | undefined>(
    undefined,
  );
  /** The place the image is being handed to, if any. */
  protected readonly busy = signal<YearRecapShareChoice | undefined>(undefined);

  private readonly image = viewChild(YearRecapImageComponent);

  async ngOnInit(): Promise<void> {
    const slide = this.slide();
    const [photos, crew] = await Promise.all([
      loadAll(
        yearRecapImageBites(slide),
        (bite) => bite.id,
        (bite) => loadBiteImageForCanvas(bite),
      ),
      loadAll(
        drawingsFor(slide),
        ({ id }) => id,
        async ({ src }) => rasterise(await loadImage(src)),
      ),
      // The canvas can be drawn without the font, only not as nicely.
      loadFonts().catch(() => undefined),
    ]);

    this.assets.set({ photos, crew, logo: crew.get('logo') });
  }

  /**
   * The picked place decides the image's shape, so the preview changes first
   * and the image is read from it: what leaves is what is on screen.
   */
  protected async pick(choice: YearRecapShareChoice): Promise<void> {
    const image = this.image();

    if (!image || this.busy()) {
      return;
    }

    this.busy.set(choice);

    try {
      this.format.set(formatFor(choice));
      await this.rendered();
      await this.handOver()(choice, await image.toBlob());
    } finally {
      this.busy.set(undefined);
    }
  }

  /** Once the canvas, drawn in an earlier phase of the render, is up to date. */
  private rendered(): Promise<void> {
    return new Promise((resolve) =>
      afterNextRender({ read: () => resolve() }, { injector: this.injector }),
    );
  }
}
