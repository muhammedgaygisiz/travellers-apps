import {
  backgroundById,
  textColourById,
  type ShareImageBackgroundId,
  type ShareImageTextColourId,
} from 'bite-tribe/share-image-ui';
import type { YearRecapSlide } from 'model';

/**
 * Each slide's ground and text, from the share image's own colours, so a slide
 * and the image made of it look the same.
 */
export const YEAR_RECAP_SLIDE_STYLES: Record<
  YearRecapSlide['kind'],
  { background: ShareImageBackgroundId; text: ShareImageTextColourId }
> = {
  year: { background: 'sunset', text: 'ink' },
  bestDish: { background: 'night', text: 'white' },
  taste: { background: 'paper', text: 'cocoa' },
  foodieType: { background: 'ocean', text: 'cream' },
  crowdFavourite: { background: 'dusk', text: 'cream' },
  table: { background: 'sunset', text: 'ink' },
  tribe: { background: 'night', text: 'white' },
};

export const yearRecapSlideColours = (
  kind: YearRecapSlide['kind'],
): { background: string; color: string } => {
  const style = YEAR_RECAP_SLIDE_STYLES[kind];
  const [from, to] = backgroundById(style.background).stops;

  return {
    background: `linear-gradient(${from}, ${to})`,
    color: textColourById(style.text).color,
  };
};
