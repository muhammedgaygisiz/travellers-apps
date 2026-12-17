import {
  type YearRecapImageBlock,
  type YearRecapImageContent,
} from 'bite-tribe/share-image-ui';
import {
  isListableBite,
  type Bite,
  type FoodieType,
  type YearRecapSlide,
  type YearRecapTotals,
} from 'model';
import { YEAR_RECAP_SLIDE_STYLES } from '../slide/year-recap-slide-style';
import { countKey, isRtl, placeLine } from '../slide/year-recap-text';

/** Every slide but the table, which names other people and never leaves. */
export type ShareableYearRecapSlide = Exclude<
  YearRecapSlide,
  { kind: 'table' }
>;

export const isShareableSlide = (
  slide: YearRecapSlide,
): slide is ShareableYearRecapSlide => slide.kind !== 'table';

/** The Bites whose photos a slide's image shows: the member's own. */
export const yearRecapImageBites = (slide: ShareableYearRecapSlide): Bite[] => {
  switch (slide.kind) {
    case 'year':
      return slide.photoBites;
    case 'bestDish':
    case 'crowdFavourite':
      return isListableBite(slide.bite) ? [slide.bite] : [];
    case 'taste':
      return slide.place?.photoBite ? [slide.place.photoBite] : [];
    default:
      return [];
  }
};

/** What the type means, as the member says it about themselves. */
const IMAGE_TYPE_TEXT: Record<FoodieType, string> = {
  globetrotter: 'year-recap-image-type-globetrotter',
  loyalRegular: 'year-recap-image-type-loyalRegular',
  // These two say nothing of "you", so the slide's text fits the image.
  explorer: 'year-recap-type-explorer-text',
  foodLover: 'year-recap-type-foodLover-text',
};

/** Looks a key up in the member's language. */
export type Translate = (
  key: string,
  params?: Record<string, unknown>,
) => string;

/**
 * What the image of a slide says (GitHub issue #2539): what the slide says, in
 * the member's own voice, because it is the member who posts it. So it is "My
 * 2026 in Bites", and the thanks for being part of the tribe stay in the app.
 */
export const yearRecapImageContent = (
  slide: ShareableYearRecapSlide,
  totals: YearRecapTotals,
  translate: Translate,
  lang: string,
): YearRecapImageContent => {
  const format = new Intl.NumberFormat(lang);
  const counted = (key: string, count: number): string =>
    translate(countKey(key, count), { count: format.format(count) });
  const number = (count: number, small = false): YearRecapImageBlock => ({
    kind: 'number',
    value: format.format(count),
    unit: translate(countKey('year-recap-bites', count)),
    small,
  });
  const places = (
    countryCount: number,
    cityCount: number,
  ): YearRecapImageBlock => ({
    kind: 'text',
    text: [
      countryCount ? counted('year-recap-countries', countryCount) : '',
      cityCount ? counted('year-recap-cities', cityCount) : '',
    ]
      .filter((part) => !!part)
      .join(' · '),
  });
  const dish = (
    bite: Bite,
    photo: 'photo' | 'print',
    kicker: string,
  ): YearRecapImageBlock[] => [
    ...(isListableBite(bite) ? [{ kind: photo, photoId: bite.id }] : []),
    { kind: 'kicker', text: translate(kicker) },
    { kind: 'title', text: bite.name },
    { kind: 'text', text: placeLine(bite) },
  ];

  const blocks = (): YearRecapImageBlock[] => {
    switch (slide.kind) {
      case 'year':
        return [
          { kind: 'grid', photoIds: slide.photoBites.map(({ id }) => id) },
          {
            kind: 'kicker',
            text: translate('year-recap-image-title', { year: totals.year }),
          },
          number(slide.biteCount),
          slide.biteCount === 1
            ? {
                kind: 'text',
                text: [slide.newestBite.name, slide.newestBite.city]
                  .filter((part) => !!part)
                  .join(' · '),
              }
            : places(slide.countryCount, slide.cityCount),
        ];

      case 'bestDish':
        return [
          ...dish(slide.bite, 'photo', 'year-recap-best-dish'),
          { kind: 'stars', rating: slide.bite.rating ?? 0 },
        ];

      case 'taste':
        return [
          ...(slide.tags.length
            ? [
                {
                  kind: 'kicker' as const,
                  text: translate('year-recap-image-taste'),
                },
                {
                  kind: 'tags' as const,
                  tags: slide.tags.map(({ tag, biteCount }) => ({
                    name: `#${tag}`,
                    count: counted('year-recap-count-bites', biteCount),
                  })),
                },
              ]
            : []),
          ...(slide.place
            ? [
                {
                  kind: 'kicker' as const,
                  text: translate('year-recap-image-place'),
                },
                {
                  kind: 'place' as const,
                  name: slide.place.name,
                  text: [
                    slide.place.city,
                    counted('year-recap-count-bites', slide.place.biteCount),
                  ]
                    .filter((part) => !!part)
                    .join(' · '),
                  photoId: slide.place.photoBite?.id,
                },
              ]
            : []),
        ];

      case 'foodieType':
        return [
          { kind: 'badge', character: slide.foodieType },
          { kind: 'kicker', text: translate('year-recap-image-foodie-type') },
          {
            kind: 'title',
            text: translate(`year-recap-type-${slide.foodieType}`),
          },
          {
            kind: 'text',
            text: translate(IMAGE_TYPE_TEXT[slide.foodieType], {
              count: format.format(slide.countryCount),
            }),
          },
        ];

      case 'crowdFavourite':
        return [
          ...dish(slide.bite, 'print', 'year-recap-crowd-favourite'),
          {
            kind: 'strong',
            text: counted('year-recap-reactions', slide.reactionCount),
          },
        ];

      case 'tribe':
        return [
          { kind: 'crew' },
          {
            kind: 'kicker',
            text: translate('year-recap-tribe', { year: totals.year }),
          },
          number(totals.biteCount, true),
          places(totals.countryCount, totals.cityCount),
        ];
    }
  };

  return {
    ...YEAR_RECAP_SLIDE_STYLES[slide.kind],
    align: slide.kind === 'foodieType' ? 'center' : 'start',
    rtl: isRtl(lang),
    // A part with nothing to say leaves no gap.
    blocks: blocks().filter(
      (block) =>
        !('text' in block && !block.text) &&
        !(block.kind === 'grid' && !block.photoIds.length),
    ),
  };
};
