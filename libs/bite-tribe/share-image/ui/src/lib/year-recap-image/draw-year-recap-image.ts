import {
  drawCover,
  drawStars,
  roundedRectPath,
  type CanvasImage,
  type Context,
} from '../canvas-shapes';
import { SHARE_IMAGE_FONT_FAMILY, WORDMARK } from '../draw-share-image';
import { fitText, wrapText } from '../fit-text';
import {
  SHARE_IMAGE_SIZE,
  type ShareImageFormat,
} from '../share-image-content';
import {
  backgroundById,
  textColourById,
  withAlpha,
} from '../share-image-style';
import {
  photoGrid,
  YEAR_RECAP_CREW,
  type YearRecapImageBlock,
  type YearRecapImageContent,
} from './year-recap-image-content';

export interface YearRecapImageAssets {
  /** The photos by the id of their Bite; one that did not load is missing. */
  photos: ReadonlyMap<string, CanvasImage>;
  logo?: CanvasImage;
  /**
   * The characters by id: the tribe's for its image, and the foodie type's for
   * the image of the type. One that did not load is missing.
   */
  crew?: ReadonlyMap<string, CanvasImage>;
}

/** The address on every recap image, in place of the Bite image's QR code. */
export const SHARE_IMAGE_ADDRESS = 'bitetribe.app';

/** Like the slides, an image is drawn in 300ths of its width. */
const WIDTH = 300;
const MARGIN = 24;
const INNER = WIDTH - 2 * MARGIN;
const TOP = 28;
const FOOTER_BOTTOM = 20;
const FOOTER_HEIGHT = 32;
const FOOTER_GAP = 20;
const PHOTO_GAP = 6;
const CREW_COLUMNS = 4;
const CREW_HEIGHT = 62;
const CREW_GAP = { column: 8, row: 14 };
/** A post has one row of photos, because it has little height. */
const POST_PHOTOS = 5;

const BADGE_GROUND = '#FFF1D6';
const PRINT_GROUND = '#FFFFFF';
const PRINT_TILT = (-4 * Math.PI) / 180;

/** What a post draws at another size than a story. */
interface Sizes {
  title: number;
  titleLines: number;
  number: number;
  badge: number;
  photoGap: number;
  printEdge: number;
  tags: [number, number, number];
  /** The number of Bites under the tag, or beside it. */
  tagCountBelow: boolean;
  placePhoto: number;
  placeName: number;
}

const SIZES: Record<ShareImageFormat, Sizes> = {
  story: {
    title: 38,
    titleLines: 3,
    number: 92,
    badge: 200,
    photoGap: 22,
    printEdge: 34,
    tags: [38, 31, 25],
    tagCountBelow: true,
    placePhoto: 76,
    placeName: 22,
  },
  post: {
    title: 32,
    titleLines: 2,
    number: 72,
    badge: 120,
    photoGap: 16,
    printEdge: 18,
    tags: [28, 24, 20],
    tagCountBelow: false,
    placePhoto: 60,
    placeName: 20,
  },
};

interface Stage {
  ctx: Context;
  content: YearRecapImageContent;
  assets: YearRecapImageAssets;
  format: ShareImageFormat;
  sizes: Sizes;
  color: { text: string; accent: string; empty: string; panel: string };
}

/** A block with its height, ready to be drawn wherever it ends up. */
interface Part {
  before: number;
  height: number;
  /** How far it may shrink to make room; only photos do. */
  min?: number;
  draw(top: number, height: number): void;
}

const font = (weight: number, size: number): string =>
  `${weight} ${size}px ${SHARE_IMAGE_FONT_FAMILY}`;

/** The baseline of a line, where CSS puts Outfit's. */
const baseline = (top: number, lineHeight: number, size: number): number =>
  top + lineHeight / 2 + size * 0.37;

/** The left edge of a box that starts `offset` after the start of the line. */
const left = (stage: Stage, offset: number, width: number): number =>
  stage.content.rtl ? WIDTH - MARGIN - offset - width : MARGIN + offset;

/** Draws one line of text, `offset` after the start of the line. */
const line = (
  { ctx, content }: Stage,
  text: string,
  y: number,
  offset = 0,
  align: 'start' | 'center' | 'end' = 'start',
): void => {
  const start = content.rtl ? WIDTH - MARGIN - offset : MARGIN + offset;
  const end = content.rtl ? MARGIN : WIDTH - MARGIN;

  ctx.textAlign = align;
  ctx.fillText(
    text,
    align === 'center' ? WIDTH / 2 : align === 'end' ? end : start,
    y,
  );
};

const drawContained = (
  ctx: Context,
  image: CanvasImage,
  x: number,
  y: number,
  width: number,
  height: number,
): void => {
  const scale = Math.min(width / image.width, height / image.height);

  ctx.drawImage(
    image,
    x + (width - image.width * scale) / 2,
    y + (height - image.height * scale) / 2,
    image.width * scale,
    image.height * scale,
  );
};

/** A photo, or the panel with the logo where it did not load. */
const drawPhoto = (
  { ctx, assets, color }: Stage,
  photoId: string,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void => {
  const photo = assets.photos.get(photoId);

  ctx.save();
  roundedRectPath(ctx, x, y, width, height, radius);
  ctx.clip();

  if (photo) {
    drawCover(ctx, photo, x, y, width, height);
  } else {
    ctx.fillStyle = color.panel;
    ctx.fillRect(x, y, width, height);

    if (assets.logo) {
      drawContained(
        ctx,
        assets.logo,
        x + width * 0.25,
        y + height * 0.25,
        width * 0.5,
        height * 0.5,
      );
    }
  }

  ctx.restore();
};

const gridPart = (stage: Stage, photoIds: string[]): Part => {
  const { count, columns } =
    stage.format === 'story'
      ? photoGrid(photoIds.length)
      : {
          count: Math.min(photoIds.length, POST_PHOTOS),
          columns: Math.min(photoIds.length, POST_PHOTOS),
        };
  const rows = Math.ceil(count / columns);
  const gaps = (rows - 1) * PHOTO_GAP;
  const width = (INNER - (columns - 1) * PHOTO_GAP) / columns;
  const cell = count === 1 ? (width * 5) / 6 : width;

  return {
    before: 0,
    height: rows * cell + gaps + stage.sizes.photoGap,
    min: rows * 40 + gaps + stage.sizes.photoGap,
    draw: (top, available): void => {
      const height = (available - stage.sizes.photoGap - gaps) / rows;

      photoIds.slice(0, count).forEach((photoId, index) => {
        const column = index % columns;
        const row = Math.floor(index / columns);

        drawPhoto(
          stage,
          photoId,
          left(stage, column * (width + PHOTO_GAP), width),
          top + row * (height + PHOTO_GAP),
          width,
          height,
          count === 1 ? 20 : 10,
        );
      });
    },
  };
};

const photoPart = (stage: Stage, photoId: string): Part => ({
  before: 0,
  height: 270 + stage.sizes.photoGap,
  min: 70 + stage.sizes.photoGap,
  draw: (top, available): void =>
    drawPhoto(
      stage,
      photoId,
      MARGIN,
      top,
      INNER,
      available - stage.sizes.photoGap,
      20,
    ),
});

const printPart = (stage: Stage, photoId: string): Part => {
  const { ctx, sizes } = stage;
  // Room for the corners the tilt lifts above and below the box.
  const tilt = 8;

  return {
    before: 0,
    height: tilt + 244 + tilt + sizes.photoGap,
    min: tilt + 90 + tilt + sizes.photoGap,
    draw: (top, available): void => {
      const height = available - 2 * tilt - sizes.photoGap;
      const width = Math.min(216, height * 1.1);

      ctx.save();
      ctx.translate(WIDTH / 2, top + tilt + height / 2);
      ctx.rotate(PRINT_TILT);
      roundedRectPath(ctx, -width / 2, -height / 2, width, height, 4);
      ctx.fillStyle = PRINT_GROUND;
      ctx.fill();
      drawPhoto(
        stage,
        photoId,
        -width / 2 + 10,
        -height / 2 + 10,
        width - 20,
        height - 10 - sizes.printEdge,
        0,
      );
      ctx.restore();
    },
  };
};

/** The character fills the circle; without it the logo stands inside. */
const badgePart = ({ ctx, assets, sizes }: Stage, character: string): Part => ({
  before: 0,
  height: sizes.badge + sizes.photoGap,
  min: 70 + sizes.photoGap,
  draw: (top, available): void => {
    const size = available - sizes.photoGap;

    ctx.beginPath();
    ctx.arc(WIDTH / 2, top + size / 2, size / 2, 0, Math.PI * 2);
    ctx.fillStyle = BADGE_GROUND;
    ctx.fill();

    const image = assets.crew?.get(character);

    if (image) {
      drawContained(ctx, image, WIDTH / 2 - size / 2, top, size, size);
    } else if (assets.logo) {
      drawContained(
        ctx,
        assets.logo,
        WIDTH / 2 - size * 0.295,
        top + size * 0.125,
        size * 0.59,
        size * 0.75,
      );
    }
  },
});

const crewPart = ({ ctx, assets }: Stage): Part => {
  const rows = Math.ceil(YEAR_RECAP_CREW.length / CREW_COLUMNS);
  const width = (INNER - (CREW_COLUMNS - 1) * CREW_GAP.column) / CREW_COLUMNS;

  return {
    before: 0,
    height: rows * CREW_HEIGHT + (rows - 1) * CREW_GAP.row + 30,
    // Never mirrored, because neither are the drawings.
    draw: (top): void =>
      YEAR_RECAP_CREW.forEach((member, index) => {
        const image = assets.crew?.get(member.id);

        if (!image) {
          return;
        }

        const column = index % CREW_COLUMNS;
        const row = Math.floor(index / CREW_COLUMNS);
        const height = (member.width * image.height) / image.width;
        const middle = MARGIN + column * (width + CREW_GAP.column) + width / 2;
        const bottom =
          top + row * (CREW_HEIGHT + CREW_GAP.row) + CREW_HEIGHT + member.drop;

        ctx.drawImage(
          image,
          middle - member.left,
          bottom - height,
          member.width,
          height,
        );
      }),
  };
};

/**
 * The same lines at about the same length, as CSS balances them, so that a
 * centred text does not end with one word on a line of its own.
 */
const balance = (
  ctx: Context,
  text: string,
  lines: string[],
  maxLines: number,
): string[] => {
  const letters = (parts: string[]): string =>
    parts.join('').replace(/\s/g, '');
  let balanced = lines;

  for (let width = INNER - 6; width > INNER / 2; width -= 6) {
    const narrower = wrapText(ctx, text, width, maxLines);

    if (
      narrower.length > lines.length ||
      letters(narrower) !== letters(lines)
    ) {
      break;
    }

    balanced = narrower;
  }

  return balanced;
};

/** Up to `maxLines` lines in one size, the last one cut with an ellipsis. */
const textPart = (
  stage: Stage,
  text: string,
  {
    weight,
    size,
    lineHeight,
    maxLines,
    before = 0,
  }: {
    weight: number;
    size: number;
    lineHeight: number;
    maxLines: number;
    before?: number;
  },
): Part => {
  const { ctx, content, color } = stage;

  ctx.font = font(weight, size);

  const wrapped = wrapText(ctx, text, INNER, maxLines);
  const lines =
    content.align === 'center' && wrapped.length > 1
      ? balance(ctx, text, wrapped, maxLines)
      : wrapped;
  const step = size * lineHeight;

  return {
    before,
    height: lines.length * step,
    draw: (top): void => {
      ctx.font = font(weight, size);
      ctx.fillStyle = color.text;
      lines.forEach((part, index) =>
        line(
          stage,
          part,
          baseline(top + index * step, step, size),
          0,
          content.align,
        ),
      );
    },
  };
};

/** "24 Bites", the unit on a line of its own where both do not fit one. */
const numberPart = (
  stage: Stage,
  value: string,
  unit: string,
  small: boolean,
): Part => {
  const { ctx, color } = stage;
  const wanted = small ? 56 : stage.sizes.number;

  ctx.font = font(700, wanted);

  const size = Math.min(
    wanted,
    (wanted * INNER) / Math.max(ctx.measureText(value).width, 1),
  );
  const unitSize = small ? 26 : (stage.sizes.number * 34) / 92;

  ctx.font = font(700, size);
  const valueWidth = ctx.measureText(value).width + 10;

  ctx.font = font(700, unitSize);
  const oneLine = valueWidth + ctx.measureText(unit).width <= INNER;

  return {
    before: 2,
    height: size + (oneLine ? 0 : unitSize * 1.2),
    draw: (top): void => {
      const y = baseline(top, size, size);

      ctx.fillStyle = color.text;
      ctx.font = font(700, size);
      line(stage, value, y);
      ctx.font = font(700, unitSize);
      line(
        stage,
        fitText(ctx, unit, INNER),
        oneLine ? y : baseline(top + size, unitSize * 1.2, unitSize),
        oneLine ? valueWidth : 0,
      );
    },
  };
};

const starsPart = (stage: Stage, rating: number): Part => {
  const size = 24;
  const gap = 4;

  return {
    before: 12,
    height: size,
    draw: (top): void => {
      const { ctx, content, color } = stage;

      ctx.save();

      if (content.rtl) {
        ctx.translate(WIDTH, 0);
        ctx.scale(-1, 1);
      }

      drawStars(ctx, rating, MARGIN, top, size, gap, {
        filled: color.accent,
        empty: color.empty,
      });
      ctx.restore();
    },
  };
};

const tagsPart = (
  stage: Stage,
  tags: { name: string; count: string }[],
): Part => {
  const { ctx, sizes, color } = stage;
  const countSize = 14;
  const countHeight = countSize * 1.35;
  const rows = tags.map((tag, index) => {
    const size = sizes.tags[Math.min(index, sizes.tags.length - 1)];
    const height = size * 1.2 + (sizes.tagCountBelow ? countHeight + 10 : 4);

    return { ...tag, size, height };
  });

  return {
    before: 10,
    height: rows.reduce((sum, row) => sum + row.height, 0) + 14,
    draw: (start): void => {
      let top = start;

      for (const { name, count, size, height } of rows) {
        const y = baseline(top, size * 1.2, size);

        ctx.font = font(400, countSize);
        const countWidth = sizes.tagCountBelow
          ? 0
          : ctx.measureText(count).width + 10;

        ctx.fillStyle = color.text;

        if (sizes.tagCountBelow) {
          line(
            stage,
            count,
            baseline(top + size * 1.2, countHeight, countSize),
          );
        } else {
          line(stage, count, y, 0, 'end');
        }

        ctx.fillStyle = color.accent;
        ctx.font = font(700, size);
        line(stage, fitText(ctx, name, INNER - countWidth), y);
        top += height;
      }
    },
  };
};

const placePart = (
  stage: Stage,
  { name, text, photoId }: { name: string; text: string; photoId?: string },
): Part => {
  const { ctx, sizes, color } = stage;
  const { placePhoto, placeName } = sizes;
  const offset = photoId === undefined ? 0 : placePhoto + 14;
  const width = INNER - offset;
  const nameStep = placeName * 1.2;
  const textStep = 15 * 1.35;

  ctx.font = font(700, placeName);
  const names = wrapText(ctx, name, width, sizes.titleLines);
  ctx.font = font(400, 15);
  const texts = wrapText(ctx, text, width, 2);
  const textHeight = names.length * nameStep + 2 + texts.length * textStep;
  const height = Math.max(photoId === undefined ? 0 : placePhoto, textHeight);

  return {
    before: 12,
    height,
    draw: (top): void => {
      if (photoId !== undefined) {
        drawPhoto(
          stage,
          photoId,
          left(stage, 0, placePhoto),
          top + (height - placePhoto) / 2,
          placePhoto,
          placePhoto,
          14,
        );
      }

      let y = top + (height - textHeight) / 2;

      ctx.fillStyle = color.text;
      ctx.font = font(700, placeName);
      for (const part of names) {
        line(stage, part, baseline(y, nameStep, placeName), offset);
        y += nameStep;
      }

      y += 2;
      ctx.font = font(400, 15);
      for (const part of texts) {
        line(stage, part, baseline(y, textStep, 15), offset);
        y += textStep;
      }
    },
  };
};

const toPart = (stage: Stage, block: YearRecapImageBlock): Part => {
  const { sizes, content } = stage;

  switch (block.kind) {
    case 'grid':
      return gridPart(stage, block.photoIds);
    case 'photo':
      return photoPart(stage, block.photoId);
    case 'print':
      return printPart(stage, block.photoId);
    case 'badge':
      return badgePart(stage, block.character);
    case 'crew':
      return crewPart(stage);
    case 'kicker':
      return textPart(stage, block.text, {
        weight: 500,
        size: 16,
        lineHeight: 1.3,
        maxLines: 2,
      });
    case 'title':
      return textPart(stage, block.text, {
        weight: 700,
        size: sizes.title,
        lineHeight: 1.12,
        maxLines: sizes.titleLines,
        before: 4,
      });
    case 'text':
      return textPart(stage, block.text, {
        weight: 400,
        size: 16,
        lineHeight: 1.35,
        maxLines: content.align === 'center' ? 4 : 2,
        before: 6,
      });
    case 'strong':
      return textPart(stage, block.text, {
        weight: 600,
        size: 20,
        lineHeight: 1.2,
        maxLines: 1,
        before: 12,
      });
    case 'number':
      return numberPart(stage, block.value, block.unit, !!block.small);
    case 'stars':
      return starsPart(stage, block.rating);
    case 'tags':
      return tagsPart(stage, block.tags);
    case 'place':
      return placePart(stage, block);
  }
};

const sum = (parts: Part[]): number =>
  parts.reduce((total, { before, height }) => total + before + height, 0);

/**
 * Gives up height where the parts do not fit: first the photos, down to their
 * smallest size.
 */
const shrinkPhotos = (parts: Part[], available: number): Part[] => {
  let missing = sum(parts) - available;

  return parts.map((part) => {
    if (missing <= 0 || part.min === undefined) {
      return part;
    }

    const height = Math.max(part.min, part.height - missing);

    missing -= part.height - height;

    return { ...part, height };
  });
};

const drawFooter = (stage: Stage, height: number): void => {
  const { ctx, assets, color } = stage;
  const top = height - FOOTER_BOTTOM - FOOTER_HEIGHT;
  const y = baseline(top, FOOTER_HEIGHT, 17);
  const logoWidth = 25;

  if (assets.logo) {
    drawContained(
      ctx,
      assets.logo,
      left(stage, 0, logoWidth),
      top,
      logoWidth,
      FOOTER_HEIGHT,
    );
  }

  ctx.fillStyle = color.text;
  ctx.font = font(600, 17);
  line(stage, WORDMARK, y, logoWidth + 7);
  ctx.font = font(400, 14);
  line(stage, SHARE_IMAGE_ADDRESS, y, 0, 'end');
};

/**
 * Draws one slide of the year-end recap onto `ctx`, which must be a canvas of
 * the format's size. The parts are centred above the footer, as on the slide;
 * photos give way to long names, and whatever is still too high is drawn
 * smaller, so nothing ever runs into the footer.
 *
 * Text is only ever drawn with `fillText`, so a dish name or a tag stays text
 * (`UC-SBS` `R-20`), and no emoji is drawn, whose look differs by platform.
 */
export const drawYearRecapImage = (
  ctx: Context,
  content: YearRecapImageContent,
  assets: YearRecapImageAssets,
  format: ShareImageFormat,
): void => {
  const size = SHARE_IMAGE_SIZE[format];
  const unit = size.width / WIDTH;
  const height = size.height / unit;
  const background = backgroundById(content.background);
  const text = textColourById(content.text).color;
  const stage: Stage = {
    ctx,
    content,
    assets,
    format,
    sizes: SIZES[format],
    color: {
      text,
      accent: background.star,
      empty: withAlpha(text, 0.24),
      panel: background.panel,
    },
  };

  ctx.save();
  ctx.clearRect(0, 0, size.width, size.height);
  ctx.scale(unit, unit);

  const ground = ctx.createLinearGradient(0, 0, 0, height);
  ground.addColorStop(0, background.stops[0]);
  ground.addColorStop(1, background.stops[1]);
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, WIDTH, height);

  ctx.textBaseline = 'alphabetic';
  ctx.direction = content.rtl ? 'rtl' : 'ltr';
  drawFooter(stage, height);

  const available = height - TOP - FOOTER_GAP - FOOTER_HEIGHT - FOOTER_BOTTOM;
  const parts = shrinkPhotos(
    content.blocks.map((block) => toPart(stage, block)),
    available,
  );
  const total = sum(parts);
  const scale = Math.min(1, available / total);
  const anchor =
    content.align === 'center'
      ? WIDTH / 2
      : content.rtl
        ? WIDTH - MARGIN
        : MARGIN;

  ctx.translate(anchor, TOP + (available - total * scale) / 2);
  ctx.scale(scale, scale);
  ctx.translate(-anchor, 0);

  let y = 0;

  for (const part of parts) {
    y += part.before;
    part.draw(y, part.height);
    y += part.height;
  }

  ctx.restore();
};
