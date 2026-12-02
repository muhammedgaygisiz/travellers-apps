import {
  creatorDietaryLabelsOf,
  dietaryDisputeReasonsFor,
  dietaryLabelTalliesOf,
  dietaryOwnVotesId,
  dietaryScopeOwnVotesOf,
  dietaryScopeTalliesOf,
  dietaryVoteScopeKey,
  dietaryVoteSubjectId,
  undisputedCreatorDietaryLabelsOf,
} from '../dietary-vote';

/** See GitHub issues #2197 and #2414. */
describe('dietary votes', () => {
  it('keeps one scope per Bite and one per restaurant menu', () => {
    const bite = { type: 'bite', biteId: 'b1' } as const;
    const dish = {
      type: 'menuItem',
      restaurantId: 'r1',
      menuItemId: 'm1',
    } as const;

    expect(dietaryVoteScopeKey(bite)).toBe('bite__b1');
    expect(dietaryVoteSubjectId(bite)).toBe('b1');
    expect(dietaryVoteScopeKey(dish)).toBe('menu__r1');
    expect(dietaryVoteSubjectId(dish)).toBe('m1');
    expect(dietaryOwnVotesId('menu__r1', 'u1')).toBe('menu__r1__u1');
  });

  it('reads stored disputes as known labels with whole positive numbers', () => {
    expect(
      dietaryLabelTalliesOf({
        vegan: { confirm: 2, dispute: 1 },
        keto: { dispute: 9 },
        halal: { dispute: 'x' },
        kosher: null,
        'nut-free': { dispute: 1.7 },
        'gluten-free': { confirm: 4 },
      }),
    ).toEqual({
      vegan: { dispute: 1 },
      'nut-free': { dispute: 1 },
    });
    expect(dietaryLabelTalliesOf(undefined)).toEqual({});
  });

  it('reads a scope document by subject', () => {
    expect(
      dietaryScopeTalliesOf({
        items: { m1: { vegan: { dispute: 1 } } },
      }),
    ).toEqual({ m1: { vegan: { dispute: 1 } } });
    expect(dietaryScopeTalliesOf({})).toEqual({});
    expect(dietaryScopeTalliesOf(undefined)).toEqual({});
  });

  it('reads the caller own disputes, dropping a stored confirmation', () => {
    expect(
      dietaryScopeOwnVotesOf({
        items: {
          m1: {
            vegan: { vote: 'dispute' },
            halal: { vote: 'confirm' },
            keto: { vote: 'dispute' },
          },
          m2: null,
        },
      }),
    ).toEqual({ m1: { vegan: 'dispute' }, m2: {} });
    expect(dietaryScopeOwnVotesOf(undefined)).toEqual({});
  });

  describe('dispute reasons', () => {
    it('offers only what a diner can have observed for the label', () => {
      expect(dietaryDisputeReasonsFor('vegan')).toEqual([
        'animal-product',
        'staff-said-not',
        'other',
      ]);
      expect(dietaryDisputeReasonsFor('alcohol-free')).toEqual([
        'alcohol',
        'staff-said-not',
        'other',
      ]);
      expect(dietaryDisputeReasonsFor('halal')).toEqual([
        'pork-or-alcohol-served',
        'staff-said-not',
        'other',
      ]);
    });

    it('offers I got sick on the allergen labels alone', () => {
      expect(dietaryDisputeReasonsFor('nut-free')).toContain('got-sick');
      expect(dietaryDisputeReasonsFor('lactose-free')).toContain('got-sick');
      expect(dietaryDisputeReasonsFor('kosher')).not.toContain('got-sick');
      expect(dietaryDisputeReasonsFor('vegetarian')).not.toContain('got-sick');
    });
  });

  describe('creator labels diners disputed', () => {
    it('marks only labels the Bite still carries', () => {
      expect(
        creatorDietaryLabelsOf({
          dietaryLabels: ['vegan', 'halal'],
          disputedDietaryLabels: ['halal', 'gluten-free', 'keto'],
        }),
      ).toEqual({ labels: ['vegan', 'halal'], disputed: ['halal'] });
      expect(creatorDietaryLabelsOf(undefined)).toEqual({
        labels: [],
        disputed: [],
      });
    });

    it('leaves a marked label out of what a filter may match', () => {
      expect(
        undisputedCreatorDietaryLabelsOf({
          dietaryLabels: ['vegan', 'halal'],
          disputedDietaryLabels: ['halal'],
        }),
      ).toEqual(['vegan']);
    });
  });
});
