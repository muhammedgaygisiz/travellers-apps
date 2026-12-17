import type { Bite } from 'model';

/** What a slide and the image made of it say in the same way. */

/** The app's languages that read from right to left. */
const RTL_LANGUAGES = ['ar'];

export const isRtl = (lang: string): boolean => RTL_LANGUAGES.includes(lang);

/** The `-one` key for exactly one, as the tribe slot does. */
export const countKey = (key: string, count: number): string =>
  count === 1 ? `${key}-one` : key;

/** "Zum Löffel · Cologne", without a part the Bite does not have. */
export const placeLine = (bite: Pick<Bite, 'place' | 'city'>): string =>
  [bite.place, bite.city].filter((part) => !!part).join(' · ');
