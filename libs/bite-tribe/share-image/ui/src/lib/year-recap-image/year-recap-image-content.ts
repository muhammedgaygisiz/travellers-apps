import type { FoodieType } from 'model';
import type {
  ShareImageBackgroundId,
  ShareImageTextColourId,
} from '../share-image-style';

/**
 * One part of a recap image, from top to bottom. All text is already
 * translated, and a photo is named by the id of its Bite.
 *
 * It is the whole list of what such an image can say. Nothing else of a Bite
 * reaches the canvas: no coordinates, no address, no price and no other
 * person's name (GitHub issue #2539).
 */
export type YearRecapImageBlock =
  | { kind: 'grid'; photoIds: string[] }
  /** One photo: framed, or as a print with a white edge and a slight tilt. */
  | { kind: 'photo' | 'print'; photoId: string }
  /** The foodie type's character on a light circle. */
  | { kind: 'badge'; character: FoodieType }
  /** The seven brand characters and the logo. */
  | { kind: 'crew' }
  | { kind: 'kicker' | 'title' | 'text' | 'strong'; text: string }
  | { kind: 'number'; value: string; unit: string; small?: boolean }
  | { kind: 'stars'; rating: number }
  | { kind: 'tags'; tags: { name: string; count: string }[] }
  | { kind: 'place'; name: string; text: string; photoId?: string };

export interface YearRecapImageContent {
  background: ShareImageBackgroundId;
  text: ShareImageTextColourId;
  align: 'start' | 'center';
  /** The language reads from right to left, so the image is mirrored. */
  rtl: boolean;
  blocks: YearRecapImageBlock[];
}

/**
 * How many photos fill a grid without a hole, for the number there are, and in
 * how many columns: nine, six, four or fewer.
 */
export const photoGrid = (
  photos: number,
): { count: number; columns: number } => {
  const count = [9, 6, 4].find((size) => photos >= size) ?? photos;

  return { count, columns: count === 4 ? 2 : Math.min(count, 3) };
};

/**
 * The character of each foodie type, for the slide and the image (GitHub issue
 * #2541). The artwork fits the circle its canvas encloses, and the cookie is
 * the same in all four, so the file is drawn as large as the light circle.
 */
export const FOODIE_TYPE_CHARACTERS: Record<FoodieType, string> = {
  globetrotter: 'assets/characters/foodie-globetrotter.svg',
  loyalRegular: 'assets/characters/foodie-loyal-regular.svg',
  explorer: 'assets/characters/foodie-explorer.svg',
  foodLover: 'assets/characters/foodie-food-lover.svg',
};

/**
 * The tribe on its slide: the seven brand characters and the logo, as the
 * slide and the image both place them.
 *
 * The cookie is drawn at another size and place in every file, and the logo's
 * fills its canvas. The numbers, in 300ths of the slide's width, make the
 * cookies equal: how wide the file is drawn, how far left of the middle of its
 * cell it starts, and how far below the cell it ends.
 */
export const YEAR_RECAP_CREW = [
  {
    id: 'viking',
    src: 'assets/characters/01-viking.svg',
    width: 64.5,
    left: 34.2,
    drop: 6,
  },
  {
    id: 'arab',
    src: 'assets/characters/02-arab.svg',
    width: 66.2,
    left: 34.9,
    drop: 6.6,
  },
  {
    id: 'ethiopian',
    src: 'assets/characters/03-ethiopian.svg',
    width: 65.5,
    left: 35.8,
    drop: 7.9,
  },
  {
    id: 'logo',
    src: 'assets/icons/logo.svg',
    width: 46,
    left: 23,
    drop: 0,
  },
  {
    id: 'chinese',
    src: 'assets/characters/05-chinese.svg',
    width: 68.3,
    left: 35.5,
    drop: 8.2,
  },
  {
    id: 'japanese',
    src: 'assets/characters/06-japanese.svg',
    width: 66.9,
    left: 35.7,
    drop: 8.5,
  },
  {
    id: 'swiss',
    src: 'assets/characters/07-swiss.svg',
    width: 67.6,
    left: 36.1,
    drop: 8.1,
  },
  {
    id: 'turk',
    src: 'assets/characters/04-turk.svg',
    width: 72.5,
    left: 36.2,
    drop: 8.7,
  },
];
