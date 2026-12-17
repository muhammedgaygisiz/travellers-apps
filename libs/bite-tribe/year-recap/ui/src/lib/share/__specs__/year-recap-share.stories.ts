import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { applicationConfig, Meta, StoryObj } from '@storybook/angular-vite';
import { provideIonicAngular } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { loadBiteImageForCanvas } from 'bite-tribe-common/bite';
import {
  FOODIE_TYPE_CHARACTERS,
  loadFonts,
  loadImage,
  SHARE_IMAGE_LOGO_SRC,
  YEAR_RECAP_CREW,
  YearRecapImageComponent,
  type CanvasImage,
  type ShareImageFormat,
  type YearRecapImageAssets,
} from 'bite-tribe/share-image-ui';
import { FOODIE_TYPES, type YearRecapSlide } from 'model';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import {
  bite,
  LONG_NAME,
  LONG_WORD,
  slides,
  totals,
} from '../../__specs__/year-recap.fixtures';
import {
  isShareableSlide,
  yearRecapImageBites,
  yearRecapImageContent,
} from '../year-recap-image';
import {
  YearRecapShareComponent,
  type YearRecapShareChoice,
} from '../year-recap-share.component';

addNecessaryIcons();

type LokiWindow = Window & {
  loki?: { registerPendingPromise?: (promise: Promise<unknown>) => void };
};

/**
 * Loads what the images show before they draw, and makes Loki wait for it,
 * because nothing of it is an `<img>` in the page.
 */
const load = (
  shown: YearRecapSlide[],
  withPhotos = true,
): Promise<YearRecapImageAssets> => {
  const loading = (async (): Promise<YearRecapImageAssets> => {
    const crew = new Map<string, CanvasImage>();
    const photos = new Map<string, CanvasImage>();

    await Promise.all([
      loadFonts(),
      ...YEAR_RECAP_CREW.map(async ({ id, src }) =>
        crew.set(id, await loadImage(src)),
      ),
      ...FOODIE_TYPES.map(async (type) =>
        crew.set(type, await loadImage(FOODIE_TYPE_CHARACTERS[type])),
      ),
      ...(withPhotos
        ? shown
            .filter(isShareableSlide)
            .flatMap(yearRecapImageBites)
            .map(async (photo) =>
              photos.set(photo.id, await loadBiteImageForCanvas(photo)),
            )
        : []),
    ]);

    return { photos, crew, logo: await loadImage(SHARE_IMAGE_LOGO_SRC) };
  })();

  (window as LokiWindow).loki?.registerPendingPromise?.(loading);

  return loading;
};

/** The images of several slides in one format, side by side. */
@Component({
  selector: 'bt-year-recap-images-demo',
  imports: [YearRecapImageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (assets(); as loaded) {
      @for (content of contents(); track $index) {
        <bt-year-recap-image
          [content]="content"
          [assets]="loaded"
          [format]="format()"
        />
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
      gap: 16px;
      padding: 16px;
    }
  `,
})
class YearRecapImagesDemoComponent implements OnInit {
  readonly slides = input.required<YearRecapSlide[]>();
  readonly format = input<ShareImageFormat>('story');
  readonly withPhotos = input(true);
  readonly mirrored = input(false);

  private readonly transloco = inject(TranslocoService);
  private readonly translation = toSignal(this.transloco.selectTranslation());

  protected readonly assets = signal<YearRecapImageAssets | undefined>(
    undefined,
  );
  protected readonly contents = computed(() => {
    this.translation();

    return this.slides()
      .filter(isShareableSlide)
      .map((slide) => ({
        ...yearRecapImageContent(
          slide,
          totals,
          (key, params) => this.transloco.translate(key, params),
          'en',
        ),
        rtl: this.mirrored(),
      }));
  });

  async ngOnInit(): Promise<void> {
    this.assets.set(await load(this.slides(), this.withPhotos()));
  }
}

/** The images made of the year-end recap's slides, and the screen before. */
const meta: Meta<YearRecapImagesDemoComponent> = {
  title: 'Pages/Year Recap/Share',
  component: YearRecapImagesDemoComponent,
  decorators: [
    applicationConfig({ providers: [provideIonicAngular(getIonicConfig())] }),
  ],
  args: { slides, format: 'story', withPhotos: true, mirrored: false },
};

export default meta;

type Story = StoryObj<YearRecapImagesDemoComponent>;

/** Every slide that can be shared, at 9:16. */
export const Stories: Story = {};

/** The same at 4:5, with a layout of its own. */
export const Posts: Story = { args: { format: 'post' } };

const LONG_SLIDES: YearRecapSlide[] = [
  {
    kind: 'bestDish',
    bite: bite('long', { name: LONG_NAME, place: LONG_NAME, rating: 4 }),
  },
  {
    kind: 'taste',
    tags: [
      { tag: LONG_WORD, biteCount: 9 },
      { tag: LONG_WORD + '2', biteCount: 6 },
      { tag: LONG_WORD + '3', biteCount: 4 },
    ],
    place: {
      name: LONG_NAME,
      city: LONG_WORD,
      biteCount: 5,
      photoBite: bite('spot'),
    },
  },
  {
    kind: 'crowdFavourite',
    bite: bite('longCrowd', { name: LONG_NAME, place: LONG_NAME, thumbup: 1 }),
    reactionCount: 1,
  },
];

/** The longest names never reach the footer. */
export const LongNames: Story = { args: { slides: LONG_SLIDES } };
export const LongNamesPost: Story = {
  args: { slides: LONG_SLIDES, format: 'post' },
};

/** A photo that did not load leaves a panel with the logo. */
export const PhotosMissing: Story = { args: { withPhotos: false } };

/** As in a language that reads from right to left. */
export const Mirrored: Story = { args: { mirrored: true } };

/** Few Bites: one, two and four photos. */
export const FewPhotos: Story = {
  args: {
    slides: [1, 2, 4].map((count) => ({
      kind: 'year' as const,
      biteCount: count,
      countryCount: 1,
      cityCount: 1,
      newestBite: bite('0', { name: 'Zopf', city: 'Bern' }),
      photoBites: Array.from({ length: count }, (_, index) => bite(`${index}`)),
    })),
  },
};
export const FewPhotosPost: Story = {
  args: { ...FewPhotos.args, format: 'post' },
};

const FOODIE_TYPE_SLIDES: YearRecapSlide[] = FOODIE_TYPES.map((type) => ({
  kind: 'foodieType',
  foodieType: type,
  countryCount: 3,
  cityCount: 7,
}));

/** Each foodie type with its own character. */
export const FoodieTypes: Story = { args: { slides: FOODIE_TYPE_SLIDES } };
export const FoodieTypesPost: Story = {
  args: { slides: FOODIE_TYPE_SLIDES, format: 'post' },
};

const screen = (choices: YearRecapShareChoice[]): Story => ({
  render: () => ({
    moduleMetadata: { imports: [YearRecapShareComponent] },
    props: {
      slide: slides[1],
      totals,
      choices,
      handOver: async () => undefined,
    },
    template: `
      <div style="height: 100vh">
        <bt-year-recap-share
          [slide]="slide"
          [totals]="totals"
          [choices]="choices"
          [handOver]="handOver"
        />
      </div>
    `,
  }),
  // The screen loads its own pictures; warming the cache makes Loki wait.
  loaders: [(): Promise<unknown> => load([slides[1]])],
});

/** A phone with both apps installed. */
export const ScreenOnAPhone: Story = screen([
  'instagram-story',
  'instagram-post',
  'facebook-story',
  'share-image',
  'save-image',
]);

/** A browser that cannot share files can only save the image. */
export const ScreenInABrowser: Story = screen(['save-image']);
