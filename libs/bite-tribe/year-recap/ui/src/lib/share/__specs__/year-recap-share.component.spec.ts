import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { loadBiteImageForCanvas } from 'bite-tribe-common/bite';
import { loadImage, YearRecapImageComponent } from 'bite-tribe/share-image-ui';
import { By } from '@angular/platform-browser';
import { slides, totals } from '../../__specs__/year-recap.fixtures';
import { isShareableSlide } from '../year-recap-image';
import {
  YearRecapShareComponent,
  type YearRecapShareChoice,
} from '../year-recap-share.component';

vi.mock('bite-tribe-common/bite', async (original) => ({
  ...(await original<object>()),
  loadBiteImageForCanvas: vi.fn(),
}));
vi.mock('bite-tribe/share-image-ui', async (original) => ({
  ...(await original<object>()),
  loadFonts: vi.fn().mockRejectedValue(new Error('no font')),
  loadImage: vi.fn(async (src: string) => ({ src, width: 10, height: 10 })),
  rasterise: vi.fn((image: unknown) => image),
}));

const IMAGE = new Blob(['image'], { type: 'image/jpeg' });
const CHOICES: YearRecapShareChoice[] = [
  'instagram-story',
  'instagram-post',
  'share-image',
  'save-image',
];

describe(YearRecapShareComponent.name, () => {
  let fixture: ComponentFixture<YearRecapShareComponent>;
  const handOver = vi.fn();
  const closed = vi.fn();

  const button = (name: string): HTMLButtonElement =>
    fixture.nativeElement.querySelector(
      `[data-testid="year-recap-share-${name}"]`,
    );
  const image = (): YearRecapImageComponent =>
    fixture.debugElement.query(By.directive(YearRecapImageComponent))
      .componentInstance;

  const create = async (kind = 'bestDish'): Promise<void> => {
    fixture = TestBed.createComponent(YearRecapShareComponent);
    fixture.componentRef.setInput(
      'slide',
      slides.filter(isShareableSlide).find((slide) => slide.kind === kind),
    );
    fixture.componentRef.setInput('totals', totals);
    fixture.componentRef.setInput('choices', CHOICES);
    fixture.componentRef.setInput('handOver', handOver);
    fixture.componentInstance.closed.subscribe(closed);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(button('save-image').disabled).toBe(false);
    });
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.mocked(loadBiteImageForCanvas).mockResolvedValue({
      width: 4,
      height: 3,
    } as HTMLImageElement);
    handOver.mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      imports: [
        YearRecapShareComponent,
        TranslocoTestingModule.forRoot({ langs: { en: {} } }),
      ],
    });
  });

  it('shows the image above the places it can go to', async () => {
    await create();

    expect(image().assets().photos.size).toBe(1);
    expect(image().format()).toBe('story');
    expect(
      [...fixture.nativeElement.querySelectorAll('.choices button')].map(
        (item: HTMLElement) => item.textContent?.trim(),
      ),
    ).toEqual(CHOICES.map((choice) => `en.share-menu-${choice}`));
  });

  it.each([
    ['instagram-story', 'story'],
    ['instagram-post', 'post'],
    ['share-image', 'story'],
    ['save-image', 'story'],
  ] as const)(
    'hands over for %s the image that is on screen, a %s',
    async (choice, format) => {
      await create();
      let shown = '';
      vi.spyOn(image(), 'toBlob').mockImplementation(async () => {
        shown = image().format();
        return IMAGE;
      });

      button(choice).click();
      await fixture.whenStable();

      expect(shown).toBe(format);
      expect(handOver).toHaveBeenCalledWith(choice, IMAGE);
    },
  );

  it('takes one hand-over at a time, and the next after a failure', async () => {
    await create();
    vi.spyOn(image(), 'toBlob').mockResolvedValue(IMAGE);
    let finish: () => void = () => undefined;
    handOver.mockReturnValueOnce(
      new Promise<void>((resolve) => (finish = resolve)),
    );

    button('save-image').click();
    // Tapped before the first tap has disabled it.
    button('share-image').click();
    await fixture.whenStable();
    expect(handOver).toHaveBeenCalledTimes(1);
    expect(button('share-image').disabled).toBe(true);
    expect(button('save-image').querySelector('ion-spinner')).not.toBeNull();

    finish();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(button('share-image').disabled).toBe(false);
    });
  });

  it('goes on without a photo that does not load', async () => {
    vi.mocked(loadBiteImageForCanvas).mockRejectedValue(new Error('offline'));

    await create();

    expect(image().assets().photos.size).toBe(0);
    expect(image().assets().logo).toBeDefined();
    expect(button('save-image').disabled).toBe(false);
  });

  it('loads the tribe for its slide', async () => {
    await create('tribe');

    expect(image().assets().crew?.size).toBe(8);
    expect(loadBiteImageForCanvas).not.toHaveBeenCalled();
  });

  it("loads the foodie type's character, and goes on without it", async () => {
    await create('foodieType');

    expect([...(image().assets().crew?.keys() ?? [])].sort()).toEqual([
      'globetrotter',
      'logo',
    ]);

    vi.mocked(loadImage).mockImplementation(async (src) => {
      if (src.includes('foodie-')) {
        throw new Error('offline');
      }

      return { src, width: 10, height: 10 } as HTMLImageElement;
    });
    await create('foodieType');

    expect([...(image().assets().crew?.keys() ?? [])]).toEqual(['logo']);
    expect(image().assets().logo).toBeDefined();
    expect(button('save-image').disabled).toBe(false);
  });

  it('closes', async () => {
    await create();
    button('close').click();

    expect(closed).toHaveBeenCalledTimes(1);
  });
});
