import { SHARE_IMAGE_FONT_FAMILY } from './draw-share-image';

/** The logo drawn beside the wordmark, served with the app's own assets. */
export const SHARE_IMAGE_LOGO_SRC = 'assets/icons/logo.svg';

/** The weights the images set their text in. */
const FONT_WEIGHTS = [400, 500, 600, 700];

export const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = (): void => resolve(image);
    image.onerror = (): void => reject(new Error(`Could not load ${src}`));
    image.src = src;
  });

/**
 * Draws `image` once at its own size onto a canvas, which the template then
 * scales instead of the image (issue #1805).
 *
 * Android's WebView leaves out the masked parts of an SVG - the logo's
 * feathers - when it draws the SVG scaled to some sizes, roughly a fifth to a
 * half of its own, which is where the template draws the logo. A bitmap scales
 * without that. Without a 2D context the image is returned as it is.
 */
export const rasterise = (
  image: HTMLImageElement,
): HTMLCanvasElement | HTMLImageElement => {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;

  const ctx = canvas.getContext('2d');

  if (!ctx) {
    return image;
  }

  ctx.drawImage(image, 0, 0, image.width, image.height);
  return canvas;
};

/**
 * Waits for the template's font, because the canvas draws with whatever is
 * loaded at the moment it draws and does not repaint when a font arrives.
 * A browser without the Font Loading API draws with what it has.
 */
export const loadFonts = async (): Promise<void> => {
  if (typeof document === 'undefined' || !document.fonts) {
    return;
  }

  await Promise.all(
    FONT_WEIGHTS.map((weight) =>
      document.fonts.load(`${weight} 48px ${SHARE_IMAGE_FONT_FAMILY}`),
    ),
  );
};
