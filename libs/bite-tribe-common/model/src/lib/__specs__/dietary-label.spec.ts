import {
  DIETARY_LABELS,
  dietaryLabelClass,
  dietaryLabelContradicts,
  dietaryLabelIncludedBy,
  dietaryLabelsOf,
  impliedDietaryLabelsOf,
  includedDietaryLabelsOf,
  isDietaryLabel,
  isRestaurantDietaryStatement,
  menuItemDietaryOf,
  needsConfirmWithRestaurantNotice,
  RESTAURANT_DIETARY_STATEMENTS,
  restaurantDietaryStatementsOf,
  strongestDietaryLabelsOf,
} from '../dietary-label';

/** See GitHub issue #2194. */
describe('dietary labels', () => {
  it('is the fixed list of nine, each with its class', () => {
    expect(DIETARY_LABELS).toEqual([
      'vegan',
      'vegetarian',
      'pescatarian',
      'alcohol-free',
      'gluten-free',
      'lactose-free',
      'nut-free',
      'halal',
      'kosher',
    ]);
    expect(
      DIETARY_LABELS.filter(
        (label) => dietaryLabelClass(label) === 'high-risk',
      ),
    ).toEqual(['gluten-free', 'lactose-free', 'nut-free', 'halal', 'kosher']);
  });

  it.each([
    ['vegan', true],
    ['halal', true],
    ['keto', false],
    ['toString', false],
    [undefined, false],
    [3, false],
  ])('knows whether %j is a label', (value, known) => {
    expect(isDietaryLabel(value)).toBe(known);
  });

  it.each([
    [undefined, []],
    ['vegan', []],
    [[], []],
    [
      ['halal', 'vegan'],
      ['vegan', 'halal'],
    ],
    [['vegan', 'keto', 'vegan'], ['vegan']],
  ])('reads %j as %j', (values, expected) => {
    expect(dietaryLabelsOf(values)).toEqual(expected);
  });

  it('never offers as an option a label the dish already fits', () => {
    expect(
      menuItemDietaryOf({
        dietaryLabels: ['vegetarian'],
        dietaryOptions: ['vegan', 'vegetarian', 'keto'],
      }),
    ).toEqual({ labels: ['vegetarian'], options: ['vegan'] });
    expect(menuItemDietaryOf(undefined)).toEqual({ labels: [], options: [] });
  });
});

describe('restaurant dietary statements', () => {
  it('is the fixed list of five', () => {
    expect(RESTAURANT_DIETARY_STATEMENTS).toHaveLength(5);
    expect(isRestaurantDietaryStatement('fully-halal')).toBe(true);
    expect(isRestaurantDietaryStatement('fully-keto')).toBe(false);
  });

  it('drops unknown values and repeats, in list order', () => {
    expect(
      restaurantDietaryStatementsOf([
        'fully-halal',
        'fully-keto',
        'fully-plant-based',
        'fully-halal',
      ]),
    ).toEqual(['fully-plant-based', 'fully-halal']);
    expect(restaurantDietaryStatementsOf(undefined)).toEqual([]);
  });
});

/** The confirm-with-the-restaurant notice (GitHub issue #2195, `R-4`). */
describe('needsConfirmWithRestaurantNotice', () => {
  it('asks for the notice when any label is high-risk', () => {
    expect(needsConfirmWithRestaurantNotice(['vegan', 'gluten-free'])).toBe(
      true,
    );
    expect(needsConfirmWithRestaurantNotice(['halal'])).toBe(true);
  });

  it('needs none for lifestyle labels alone, or for none', () => {
    expect(needsConfirmWithRestaurantNotice(['vegan', 'vegetarian'])).toBe(
      false,
    );
    expect(needsConfirmWithRestaurantNotice([])).toBe(false);
  });
});

describe('what a label includes (#2557)', () => {
  it('reads vegan as vegetarian and pescatarian, and vegetarian as pescatarian', () => {
    expect(includedDietaryLabelsOf('vegan')).toEqual([
      'vegetarian',
      'pescatarian',
    ]);
    expect(includedDietaryLabelsOf('vegetarian')).toEqual(['pescatarian']);
    expect(includedDietaryLabelsOf('lactose-free')).toEqual([]);
    expect(includedDietaryLabelsOf('halal')).toEqual([]);
  });

  it('implies the chain, but nothing a blocked label denies', () => {
    expect(impliedDietaryLabelsOf(['vegan', 'gluten-free'])).toEqual([
      'vegan',
      'vegetarian',
      'pescatarian',
      'gluten-free',
    ]);
    expect(impliedDietaryLabelsOf(['vegan'], ['vegetarian'])).toEqual([]);
    expect(
      impliedDietaryLabelsOf(['vegan', 'pescatarian'], ['vegetarian']),
    ).toEqual(['pescatarian']);
  });

  it('keeps only the strongest of a chain, unless asked to keep one', () => {
    expect(
      strongestDietaryLabelsOf(['vegan', 'vegetarian', 'pescatarian', 'halal']),
    ).toEqual(['vegan', 'halal']);
    expect(
      strongestDietaryLabelsOf(['vegan', 'vegetarian'], ['vegetarian']),
    ).toEqual(['vegan', 'vegetarian']);
  });

  it('names the picked label that includes another', () => {
    expect(dietaryLabelIncludedBy('pescatarian', ['vegan'])).toBe('vegan');
    expect(dietaryLabelIncludedBy('vegan', ['vegan'])).toBeUndefined();
    expect(dietaryLabelContradicts('vegan', ['pescatarian'])).toBe(true);
    expect(dietaryLabelContradicts('vegetarian', ['vegan'])).toBe(false);
  });

  it('offers no option a stronger label already fits', () => {
    expect(
      menuItemDietaryOf({
        dietaryLabels: ['vegan'],
        dietaryOptions: ['vegetarian', 'gluten-free'],
      }).options,
    ).toEqual(['gluten-free']);
  });
});
