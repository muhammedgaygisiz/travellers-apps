import {
  AD_CATEGORIES,
  conflictsWithDietaryChoices,
  DIETARY_AD_EXCLUSIONS,
  excludedAdCategories,
  isAdCategory,
} from '../dietary-ad-exclusion';
import { DIETARY_CHOICES, type DietaryChoice } from '../dietary-choice';

/** See GitHub issue #2201 and `RD-DC-2`. */
describe('dietary ad exclusions', () => {
  it('maps every dietary choice, and only known categories', () => {
    expect(Object.keys(DIETARY_AD_EXCLUSIONS).sort()).toEqual(
      [...DIETARY_CHOICES].sort(),
    );

    for (const categories of Object.values(DIETARY_AD_EXCLUSIONS)) {
      expect(categories.length).toBeGreaterThan(0);
      expect(categories.every(isAdCategory)).toBe(true);
    }
  });

  it.each<[DietaryChoice, string[]]>([
    [
      'vegan',
      [
        'meat',
        'pork',
        'fish-and-seafood',
        'shellfish',
        'dairy',
        'eggs',
        'leather-and-fur',
      ],
    ],
    ['vegetarian', ['meat', 'pork', 'fish-and-seafood', 'shellfish']],
    ['pescatarian', ['meat', 'pork']],
    ['avoids-pork', ['pork', 'alcohol', 'gambling']],
    ['halal', ['pork', 'alcohol', 'gambling']],
    ['kosher', ['pork', 'shellfish']],
    ['alcohol-free', ['alcohol']],
    ['avoids-alcohol', ['alcohol']],
    ['gluten-free', ['gluten']],
    ['lactose-free', ['dairy']],
    ['nut-free', ['nuts']],
  ])('excludes for %p: %p', (choice, expected) => {
    expect(excludedAdCategories([choice])).toEqual(expected);
  });

  it('keeps narrower categories away from a choice that rules out the wider one', () => {
    for (const choice of ['vegan', 'vegetarian', 'pescatarian'] as const) {
      expect(DIETARY_AD_EXCLUSIONS[choice]).toEqual(
        expect.arrayContaining(['meat', 'pork']),
      );
    }
    for (const choice of ['vegan', 'vegetarian'] as const) {
      expect(DIETARY_AD_EXCLUSIONS[choice]).toEqual(
        expect.arrayContaining(['fish-and-seafood', 'shellfish']),
      );
    }
  });

  it('unites several choices without repeats, in category order', () => {
    expect(
      excludedAdCategories(['kosher', 'avoids-alcohol', 'vegetarian']),
    ).toEqual(['meat', 'pork', 'fish-and-seafood', 'shellfish', 'alcohol']);
  });

  it('excludes nothing for a member without choices', () => {
    expect(excludedAdCategories([])).toEqual([]);
  });

  it('ignores a value outside the vocabulary', () => {
    expect(
      excludedAdCategories(['keto' as DietaryChoice, 'alcohol-free']),
    ).toEqual(['alcohol']);
  });

  it('follows a changed choice at once, since nothing is cached', () => {
    const choices: DietaryChoice[] = ['pescatarian'];
    expect(conflictsWithDietaryChoices(['fish-and-seafood'], choices)).toBe(
      false,
    );

    choices.push('vegan');
    expect(conflictsWithDietaryChoices(['fish-and-seafood'], choices)).toBe(
      true,
    );
  });

  it.each<[string[], DietaryChoice[], boolean]>([
    [['pork'], ['vegetarian'], true],
    [['meat', 'alcohol'], ['avoids-alcohol'], true],
    [['dairy'], ['vegetarian'], false],
    [['gambling'], ['vegan'], false],
    [[], ['vegan'], false],
    [['meat'], [], false],
  ])(
    'content tagged %p conflicts with %p: %p',
    (categories, choices, expected) => {
      expect(
        conflictsWithDietaryChoices(categories.filter(isAdCategory), choices),
      ).toBe(expected);
    },
  );

  it('knows its categories', () => {
    expect(AD_CATEGORIES).toContain('leather-and-fur');
    expect(isAdCategory('pork')).toBe(true);
    expect(isAdCategory('toString')).toBe(false);
    expect(isAdCategory(undefined)).toBe(false);
  });
});
