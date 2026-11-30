import { DIETARY_CHOICES, type DietaryChoice } from './dietary-choice';

/**
 * The ad and promoted-content categories a dietary choice can rule out
 * (GitHub issue #2201, epic #2193, `RD-DC-2`).
 *
 * The categories are flat: a narrower one is not implied by a wider one, so
 * `pork` is not read as part of `meat`, nor `shellfish` as part of
 * `fish-and-seafood`. A choice that rules out the wider one lists the narrower
 * one too, which keeps an ad tagged only `pork` away from a vegetarian.
 */
export const AD_CATEGORIES = [
  'meat',
  'pork',
  'fish-and-seafood',
  'shellfish',
  'dairy',
  'eggs',
  'gluten',
  'nuts',
  'alcohol',
  'gambling',
  'leather-and-fur',
] as const;

export type AdCategory = (typeof AD_CATEGORIES)[number];

export const isAdCategory = (value: unknown): value is AdCategory =>
  (AD_CATEGORIES as readonly unknown[]).includes(value);

/**
 * The fixed mapping from each dietary choice to the categories it excludes,
 * `UC - Find Dishes That Fit A Dietary Choice` `R-11`. Every choice has an
 * entry, so a choice added to the vocabulary does not compile until it says
 * what it excludes.
 *
 * Avoiding pork excludes alcohol and gambling as well, and halal does the
 * same: the choice is as often religious as not, and the religion that
 * avoids pork usually avoids both (`RD-DC-2`).
 */
export const DIETARY_AD_EXCLUSIONS: Readonly<
  Record<DietaryChoice, readonly AdCategory[]>
> = {
  vegan: [
    'meat',
    'pork',
    'fish-and-seafood',
    'shellfish',
    'dairy',
    'eggs',
    'leather-and-fur',
  ],
  vegetarian: ['meat', 'pork', 'fish-and-seafood', 'shellfish'],
  pescatarian: ['meat', 'pork'],
  'alcohol-free': ['alcohol'],
  'gluten-free': ['gluten'],
  'lactose-free': ['dairy'],
  'nut-free': ['nuts'],
  halal: ['pork', 'alcohol', 'gambling'],
  kosher: ['pork', 'shellfish'],
  'avoids-pork': ['pork', 'alcohol', 'gambling'],
  'avoids-alcohol': ['alcohol'],
};

/**
 * Every category the member's choices exclude, without repeats, in
 * `AD_CATEGORIES` order.
 *
 * The result is derived from religion and health choices, so it must never
 * travel with a request as an attribute of the member (`RD-DC-3`, `R-9`).
 * Whether it is applied on BiteTribe's side or sent as a category block that
 * does not identify the member is open under `Dietary Choice Questions`.
 */
export const excludedAdCategories = (
  choices: readonly DietaryChoice[],
): AdCategory[] => {
  const excluded = new Set<AdCategory>(
    choices
      .filter((choice) => DIETARY_CHOICES.includes(choice))
      .flatMap((choice) => DIETARY_AD_EXCLUSIONS[choice]),
  );

  return AD_CATEGORIES.filter((category) => excluded.has(category));
};

/**
 * Whether an ad or a piece of promoted content tagged with these categories
 * conflicts with the member's choices, for an exclusion applied on
 * BiteTribe's side.
 */
export const conflictsWithDietaryChoices = (
  categories: readonly AdCategory[],
  choices: readonly DietaryChoice[],
): boolean => {
  const excluded = excludedAdCategories(choices);

  return categories.some((category) => excluded.includes(category));
};
