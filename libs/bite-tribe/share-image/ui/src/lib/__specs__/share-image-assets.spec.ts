import { loadFonts, loadImage } from '../share-image-assets';

describe('the files of a share image', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(document, 'fonts');
  });

  it.each([
    ['load', undefined],
    ['error', 'Could not load logo.svg'],
  ])('settles an image on its %s event', async (type, message) => {
    const image = document.createElement('img');
    vi.stubGlobal(
      'Image',
      vi.fn(function () {
        return image;
      }),
    );

    const loading = loadImage('logo.svg');
    image.dispatchEvent(new Event(type));

    if (message) {
      await expect(loading).rejects.toThrow(message);
    } else {
      expect(await loading).toBe(image);
    }
  });

  it('waits for every weight of the font', async () => {
    const load = vi.fn().mockResolvedValue([]);
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { load },
    });

    await loadFonts();

    expect(load.mock.calls.map(([font]) => font.split(' ')[0])).toEqual([
      '400',
      '500',
      '600',
      '700',
    ]);
  });

  it('draws with what there is where fonts cannot be awaited', async () => {
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: undefined,
    });

    await expect(loadFonts()).resolves.toBeUndefined();
  });
});
