import type { CanvasImage } from '../../canvas-shapes';
import type { ShareImageFormat } from '../../share-image-content';
import { drawYearRecapImage } from '../draw-year-recap-image';
import {
  photoGrid,
  YEAR_RECAP_CREW,
  type YearRecapImageBlock,
  type YearRecapImageContent,
} from '../year-recap-image-content';

interface Drawn {
  text: string;
  x: number;
  /** In pixels of the image. */
  y: number;
  align: string;
}

/**
 * jsdom has no canvas, so this records what is drawn, and where. It follows
 * `translate` and `scale`; a character is half as wide as the font is high.
 */
const draw = (
  blocks: YearRecapImageBlock[],
  {
    format = 'story',
    photos = {},
    logo,
    crew,
    ...content
  }: {
    format?: ShareImageFormat;
    photos?: Record<string, CanvasImage>;
    logo?: CanvasImage;
    crew?: Map<string, CanvasImage>;
  } & Partial<YearRecapImageContent> = {},
): { texts: Drawn[]; images: unknown[]; mirrored: number } => {
  const texts: Drawn[] = [];
  const images: unknown[] = [];
  const stack: { x: number; y: number; scale: number }[] = [];
  let at = { x: 0, y: 0, scale: 1 };
  let mirrored = 0;
  const context: Record<string, unknown> = {
    font: '',
    textAlign: 'start',
    save: (): void => {
      stack.push({ ...at });
    },
    restore: (): void => {
      at = stack.pop() ?? at;
    },
    translate: (x: number, y: number): void => {
      at = { ...at, x: at.x + x * at.scale, y: at.y + y * at.scale };
    },
    scale: (x: number, y: number): void => {
      mirrored += x < 0 ? 1 : 0;
      at = { ...at, scale: at.scale * y };
    },
    measureText: (text: string) => ({
      width:
        (Array.from(text).length *
          Number(/([\d.]+)px/.exec(context['font'] as string)?.[1])) /
        2,
    }),
    fillText: (text: string, x: number, y: number) =>
      texts.push({
        text,
        x: at.x + x * at.scale,
        y: at.y + y * at.scale,
        align: context['textAlign'] as string,
      }),
    drawImage: (image: unknown) => images.push(image),
    createLinearGradient: () => ({ addColorStop: (): void => undefined }),
  };
  const ctx = new Proxy(context, {
    get: (target, key: string): unknown =>
      key in target ? target[key] : (): void => undefined,
  });

  drawYearRecapImage(
    ctx as unknown as CanvasRenderingContext2D,
    {
      background: 'ink',
      text: 'white',
      align: 'start',
      rtl: false,
      ...content,
      blocks,
    },
    { photos: new Map(Object.entries(photos)), logo, crew },
    format,
  );

  return { texts, images, mirrored };
};

const image = (name: string, width = 100, height = 100): CanvasImage =>
  ({ name, width, height }) as unknown as CanvasImage;

const FORMATS: ShareImageFormat[] = ['story', 'post'];
const LONG =
  'Rindfleischetikettierungsgesetz mit vielen weiteren Worten '.repeat(6);

describe('photoGrid', () => {
  it.each([
    [0, 0, 0],
    [1, 1, 1],
    [2, 2, 2],
    [3, 3, 3],
    [5, 4, 2],
    [8, 6, 3],
    [12, 9, 3],
  ])('fills a grid from %i photos', (photos, count, columns) => {
    expect(photoGrid(photos)).toEqual({ count, columns });
  });
});

describe('drawYearRecapImage', () => {
  it.each(FORMATS)('ends a %s with the wordmark and the address', (format) => {
    const logo = image('logo');
    const { texts, images } = draw([{ kind: 'title', text: 'Künefe' }], {
      format,
      logo,
    });

    expect(texts.map(({ text }) => text)).toEqual([
      'BiteTribe',
      'bitetribe.app',
      'Künefe',
    ]);
    expect(images).toEqual([logo]);
  });

  it.each(FORMATS)(
    'keeps the longest names above the footer (%s)',
    (format) => {
      const { texts } = draw(
        [
          { kind: 'photo', photoId: 'a' },
          { kind: 'kicker', text: LONG },
          { kind: 'title', text: LONG },
          { kind: 'text', text: LONG },
          {
            kind: 'tags',
            tags: [1, 2, 3].map(() => ({ name: LONG, count: '9 Bites' })),
          },
          { kind: 'place', name: LONG, text: LONG, photoId: 'a' },
          { kind: 'strong', text: LONG },
          { kind: 'stars', rating: 4 },
        ],
        { format },
      );
      const [wordmark, , ...rest] = texts;

      for (const { text, y } of rest) {
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(wordmark.y - 60);
        expect(text.length).toBeLessThan(60);
      }
    },
  );

  it('draws the photos it has, and the logo for one that did not load', () => {
    const [a, logo] = [image('a'), image('logo')];
    const { images } = draw([{ kind: 'grid', photoIds: ['a', 'b'] }], {
      photos: { a },
      logo,
    });

    // The footer's logo, the photo, and the panel of the missing one.
    expect(images).toEqual([logo, a, logo]);
  });

  it('is complete without a single picture', () => {
    const { texts, images } = draw([
      { kind: 'print', photoId: 'a' },
      { kind: 'badge', character: 'explorer' },
      { kind: 'crew' },
      { kind: 'strong', text: '18 reactions' },
    ]);

    expect(images).toEqual([]);
    expect(texts.at(-1)?.text).toBe('18 reactions');
  });

  it.each([
    ['story', 9],
    ['post', 5],
  ] as const)('shows at most as many photos as fit a %s', (format, count) => {
    const ids = Array.from({ length: 12 }, (_, index) => `${index}`);
    const photos = Object.fromEntries(ids.map((id) => [id, image(id)]));

    expect(
      draw([{ kind: 'grid', photoIds: ids }], { format, photos }).images,
    ).toEqual(ids.slice(0, count).map((id) => photos[id]));
  });

  it('draws the whole tribe, and the print with its picture', () => {
    const crew = new Map(
      YEAR_RECAP_CREW.map(({ id }) => [id, image(id)] as const),
    );
    const [a, logo] = [image('a'), image('logo')];

    expect(draw([{ kind: 'crew' }], { crew }).images).toEqual([
      ...crew.values(),
    ]);
    expect(
      draw([{ kind: 'print', photoId: 'a' }], { photos: { a }, logo }).images,
    ).toEqual([logo, a]);
  });

  it.each(FORMATS)(
    "draws the foodie type's character, or the logo without it (%s)",
    (format) => {
      const [logo, explorer] = [image('logo'), image('explorer')];
      const badge: YearRecapImageBlock[] = [
        { kind: 'badge', character: 'explorer' },
      ];
      const images = (crew: [string, CanvasImage][]): unknown[] =>
        draw(badge, { format, logo, crew: new Map(crew) }).images;

      // The footer's logo comes first.
      expect(images([['explorer', explorer]])).toEqual([logo, explorer]);
      expect(images([])).toEqual([logo, logo]);
    },
  );

  it('puts the unit beside the number, or under one that fills the line', () => {
    const y = (value: string): number[] =>
      draw([{ kind: 'number', value, unit: 'Bites' }])
        .texts.slice(2)
        .map((text) => text.y);

    const [number, unit] = y('24');
    expect(unit).toBeCloseTo(number);

    const [longNumber, longUnit] = y('1,234,567');
    expect(longUnit).toBeGreaterThan(longNumber);
  });

  it('puts the number of Bites under a tag, and beside it on a post', () => {
    const y = (format: ShareImageFormat): number[] =>
      draw([{ kind: 'tags', tags: [{ name: '#cheese', count: '6 Bites' }] }], {
        format,
      })
        .texts.slice(2)
        .map((text) => text.y);

    const [below, name] = y('story');
    expect(below).toBeGreaterThan(name);

    const [beside, postName] = y('post');
    expect(beside).toBeCloseTo(postName);
  });

  it('draws one photo alone, and the number of a small block smaller', () => {
    const a = image('a');
    const unitStart = (small: boolean): number => {
      const { texts, images } = draw(
        [
          { kind: 'grid', photoIds: ['a'] },
          { kind: 'number', value: '19', unit: 'Bites', small },
        ],
        { photos: { a } },
      );

      expect(images).toEqual([a]);
      return texts[3].x;
    };

    // The unit starts further left, because the number takes less room.
    expect(unitStart(true)).toBeLessThan(unitStart(false));
  });

  it('starts the name of a place without a photo at the margin', () => {
    const x = (photoId?: string): number =>
      draw([{ kind: 'place', name: 'Usta', text: 'Bern', photoId }]).texts[2].x;

    expect(x()).toBeLessThan(x('a'));
  });

  it('mirrors the image for a language read from right to left', () => {
    const blocks: YearRecapImageBlock[] = [
      { kind: 'title', text: 'كنافة' },
      { kind: 'stars', rating: 5 },
      { kind: 'place', name: 'Usta', text: 'Bern', photoId: 'a' },
    ];
    const rtl = draw(blocks, { rtl: true });
    const ltr = draw(blocks);

    expect(rtl.mirrored).toBe(1);
    expect(ltr.mirrored).toBe(0);
    expect(rtl.texts[2].x).toBeGreaterThan(ltr.texts[2].x);
  });

  it('centres the text of a centred image', () => {
    const { texts } = draw([{ kind: 'title', text: 'Globetrotter' }], {
      align: 'center',
    });

    expect(texts[2]).toMatchObject({ align: 'center', x: 540 });
  });

  it('leaves no single word on the last line of a centred text', () => {
    const text = 'I know what I love, and I go back for it.';
    const lines = (align: 'start' | 'center'): string[] =>
      draw([{ kind: 'text', text }], { align })
        .texts.slice(2)
        .map((drawn) => drawn.text);

    expect(lines('start')).toHaveLength(2);
    expect(lines('start')[1].length).toBeLessThan(14);
    expect(lines('center')).toHaveLength(2);
    expect(lines('center').join(' ')).toBe(text);
    expect(lines('center')[1].length).toBeGreaterThan(14);
  });
});
