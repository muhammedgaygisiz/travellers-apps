/** An image the renderer can draw and measure. */
export interface DrawableImage {
  readonly width: number;
  readonly height: number;
}

export type CanvasImage = CanvasImageSource & DrawableImage;

export type Context = CanvasRenderingContext2D;

export const roundedRectPath = (
  ctx: Context,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void => {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
};

/** Draws `image` into the box, scaled to cover it and cropped to the centre. */
export const drawCover = (
  ctx: Context,
  image: CanvasImage,
  x: number,
  y: number,
  width: number,
  height: number,
): void => {
  const scale = Math.max(width / image.width, height / image.height);
  const sourceWidth = width / scale;
  const sourceHeight = height / scale;

  ctx.drawImage(
    image,
    (image.width - sourceWidth) / 2,
    (image.height - sourceHeight) / 2,
    sourceWidth,
    sourceHeight,
    x,
    y,
    width,
    height,
  );
};

const STAR_COUNT = 5;

const starPath = (ctx: Context, x: number, y: number, size: number): void => {
  const centerX = x + size / 2;
  const centerY = y + size / 2;
  const outer = size / 2;
  const inner = outer * 0.45;

  ctx.beginPath();

  for (let point = 0; point < 10; point += 1) {
    const radius = point % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (point * Math.PI) / 5;
    const pointX = centerX + radius * Math.cos(angle);
    const pointY = centerY + radius * Math.sin(angle);

    if (point === 0) {
      ctx.moveTo(pointX, pointY);
    } else {
      ctx.lineTo(pointX, pointY);
    }
  }

  ctx.closePath();
};

/** Five stars, filled up to `rating`, so a half-star rating shows as one. */
export const drawStars = (
  ctx: Context,
  rating: number,
  x: number,
  y: number,
  size: number,
  gap: number,
  color: { filled: string; empty: string },
): void => {
  for (let star = 0; star < STAR_COUNT; star += 1) {
    const starX = x + star * (size + gap);
    const filled = Math.min(Math.max(rating - star, 0), 1);

    starPath(ctx, starX, y, size);
    ctx.fillStyle = color.empty;
    ctx.fill();

    if (filled > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(starX, y, size * filled, size);
      ctx.clip();
      starPath(ctx, starX, y, size);
      ctx.fillStyle = color.filled;
      ctx.fill();
      ctx.restore();
    }
  }
};
