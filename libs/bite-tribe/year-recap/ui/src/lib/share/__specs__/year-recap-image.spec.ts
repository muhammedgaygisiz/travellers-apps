import type { Bite, YearRecapSlide } from 'model';
import { bite, slides, totals } from '../../__specs__/year-recap.fixtures';
import {
  isShareableSlide,
  yearRecapImageBites,
  yearRecapImageContent,
  type ShareableYearRecapSlide,
} from '../year-recap-image';

const translate = (key: string, params?: Record<string, unknown>): string =>
  params ? `${key}(${Object.values(params)})` : key;

const content = (
  slide: ShareableYearRecapSlide,
  lang = 'en',
): ReturnType<typeof yearRecapImageContent> =>
  yearRecapImageContent(slide, totals, translate, lang);

const shareable = slides.filter(isShareableSlide);
const of = <K extends ShareableYearRecapSlide['kind']>(
  kind: K,
): Extract<YearRecapSlide, { kind: K }> =>
  shareable.find((slide) => slide.kind === kind) as Extract<
    YearRecapSlide,
    { kind: K }
  >;

/** A Bite with everything on it that must never reach an image. */
const secretive = {
  ...bite('secret', { name: 'Zopf', place: 'Usta', city: 'Bern', rating: 5 }),
  address: 'SECRET street 1',
  latitude: 46.948111,
  longitude: 7.447222,
  price: 4711,
  description: 'SECRET words',
  taggedUserIds: ['SECRET-person'],
  userId: 'SECRET-user',
} as unknown as Bite;

describe('the image of a recap slide', () => {
  it('exists for every slide but the table', () => {
    expect(shareable.map(({ kind }) => kind)).toEqual([
      'year',
      'bestDish',
      'taste',
      'foodieType',
      'crowdFavourite',
      'tribe',
    ]);

    for (const slide of shareable) {
      expect(content(slide).blocks.length).toBeGreaterThan(0);
    }
  });

  it('speaks as the member', () => {
    const texts = JSON.stringify(shareable.map((slide) => content(slide)));

    expect(texts).toContain('year-recap-image-title(2026)');
    expect(texts).toContain('year-recap-image-type-globetrotter(3)');
    expect(texts).not.toContain('year-recap-title');
    expect(texts).not.toContain('year-recap-thanks');
  });

  it('says nothing of a Bite but its name, place, city and rating', () => {
    const texts = JSON.stringify([
      content({ kind: 'bestDish', bite: secretive }),
      content({
        kind: 'crowdFavourite',
        bite: secretive,
        reactionCount: 1,
      }),
      content({ ...of('year'), photoBites: [secretive] }),
    ]);

    expect(texts).not.toMatch(/SECRET|4711|46\.9|7\.4/);
    expect(texts).toContain('Zopf');
  });

  it('gives the reactions as one number, without an emoji', () => {
    const last = (reactionCount: number): unknown =>
      content({ ...of('crowdFavourite'), reactionCount }).blocks.at(-1);

    expect(last(18)).toEqual({
      kind: 'strong',
      text: 'year-recap-reactions(18)',
    });
    expect(last(1)).toEqual({
      kind: 'strong',
      text: 'year-recap-reactions-one(1)',
    });
  });

  it('names the only Bite of a year instead of its places', () => {
    const { blocks } = content({
      kind: 'year',
      biteCount: 1,
      countryCount: 1,
      cityCount: 1,
      newestBite: bite('a', { name: 'Zopf', city: 'Bern' }),
      photoBites: [],
    });

    expect(blocks.at(-1)).toEqual({ kind: 'text', text: 'Zopf · Bern' });
  });

  it('keeps only the half of the taste slide there is', () => {
    const taste = of('taste');
    const kinds = (slide: ShareableYearRecapSlide): string[] =>
      content(slide).blocks.map(({ kind }) => kind);

    expect(kinds({ ...taste, place: undefined })).toEqual(['kicker', 'tags']);
    expect(kinds({ ...taste, tags: [] })).toEqual(['kicker', 'place']);
    expect(yearRecapImageBites({ ...taste, place: undefined })).toEqual([]);
  });

  it('shows the photo of the place, if it has one', () => {
    const taste = of('taste');
    const place = taste.place as NonNullable<typeof taste.place>;
    const photo = bite('spot');
    const withPhoto = { ...taste, place: { ...place, photoBite: photo } };
    const without = { ...taste, place: { ...place, photoBite: undefined } };

    expect(yearRecapImageBites(withPhoto)).toEqual([photo]);
    expect(content(withPhoto).blocks.at(-1)).toMatchObject({
      photoId: 'spot',
    });
    expect(yearRecapImageBites(without)).toEqual([]);
    expect(content(without).blocks.at(-1)).toMatchObject({
      photoId: undefined,
    });
  });

  it('leaves out countries and cities it does not know', () => {
    const { blocks } = content({
      ...of('year'),
      countryCount: 0,
      cityCount: 0,
    });

    expect(blocks.at(-1)?.kind).toBe('number');
  });

  it('says of the two other types what the slide says', () => {
    for (const foodieType of [
      'explorer',
      'foodLover',
      'loyalRegular',
    ] as const) {
      const { blocks } = content({ ...of('foodieType'), foodieType });

      expect(JSON.stringify(blocks)).toContain(`-type-${foodieType}`);
      expect(blocks[0]).toEqual({ kind: 'badge', character: foodieType });
    }
  });

  it('shows only photos that passed the check', () => {
    const waiting = bite('waiting', { imageStatus: 'pending' });
    const slide = { kind: 'bestDish' as const, bite: waiting };

    expect(yearRecapImageBites(slide)).toEqual([]);
    expect(content(slide).blocks[0].kind).toBe('kicker');
    expect(yearRecapImageBites(of('year'))).toBe(of('year').photoBites);
    expect(yearRecapImageBites(of('tribe'))).toEqual([]);
  });

  it('writes numbers and reads in the direction of the language', () => {
    expect(JSON.stringify(content(of('tribe'), 'de'))).toContain('1.940');
    expect(content(of('tribe'), 'de').rtl).toBe(false);
    expect(content(of('tribe'), 'ar').rtl).toBe(true);
  });
});
