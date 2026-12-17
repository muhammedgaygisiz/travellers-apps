import { TestBed } from '@angular/core/testing';
import { drawShareImage } from '../draw-share-image';
import type { ShareImageContent } from '../share-image-content';
import { ShareImagePreviewComponent } from '../share-image-preview/share-image-preview.component';
import { drawYearRecapImage } from '../year-recap-image/draw-year-recap-image';
import { YearRecapImageComponent } from '../year-recap-image/year-recap-image.component';

vi.mock('../draw-share-image', async (original) => ({
  ...(await original<object>()),
  drawShareImage: vi.fn(),
}));
vi.mock('../year-recap-image/draw-year-recap-image', () => ({
  drawYearRecapImage: vi.fn(),
}));

const CONTENT = { dishName: 'Zopf' } as unknown as ShareImageContent;

describe('a share image on its canvas', () => {
  const ctx = {} as CanvasRenderingContext2D;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      ctx as never,
    );
  });

  afterEach(() => vi.restoreAllMocks());

  it('draws a Bite, and again in the size of another format', async () => {
    const fixture = TestBed.createComponent(ShareImagePreviewComponent);
    fixture.componentRef.setInput('content', CONTENT);
    await fixture.whenStable();
    const canvas: HTMLCanvasElement =
      fixture.nativeElement.querySelector('canvas');

    expect(vi.mocked(drawShareImage).mock.lastCall?.slice(0, 4)).toEqual([
      ctx,
      CONTENT,
      { photo: undefined, logo: undefined },
      'story',
    ]);
    expect([canvas.width, canvas.height]).toEqual([1080, 1920]);

    fixture.componentRef.setInput('format', 'post');
    await fixture.whenStable();

    expect(vi.mocked(drawShareImage).mock.lastCall?.[3]).toBe('post');
    expect([canvas.width, canvas.height]).toEqual([1080, 1350]);
  });

  it('draws a slide of the year recap', async () => {
    const content = { blocks: [] };
    const assets = { photos: new Map() };
    const fixture = TestBed.createComponent(YearRecapImageComponent);
    fixture.componentRef.setInput('content', content);
    fixture.componentRef.setInput('assets', assets);
    await fixture.whenStable();

    expect(drawYearRecapImage).toHaveBeenCalledWith(
      ctx,
      content,
      assets,
      'story',
    );
  });

  it('gives the canvas as a JPEG, or says that it could not', async () => {
    const toBlob = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob');
    const fixture = TestBed.createComponent(ShareImagePreviewComponent);
    fixture.componentRef.setInput('content', CONTENT);
    await fixture.whenStable();
    const blob = new Blob(['image']);

    toBlob.mockImplementationOnce((done) => done(blob));
    expect(await fixture.componentInstance.toBlob()).toBe(blob);
    expect(toBlob.mock.lastCall?.slice(1)).toEqual(['image/jpeg', 0.92]);

    toBlob.mockImplementationOnce((done) => done(null));
    await expect(fixture.componentInstance.toBlob()).rejects.toThrow(
      'could not be encoded',
    );
  });
});
