import {
  activeDietaryFilterOf,
  biteDietaryEvidenceOf,
  DEFAULT_DIETARY_FILTER_SETTINGS,
  dietaryFilterLabelsOf,
  dietaryFilterSettingsOf,
  dietaryFitOf,
  dietaryRestaurantIdsOf,
  dishDietaryReportsOf,
  filterByDiet,
  menuDietarySummaryOf,
  menuItemDietaryFitOf,
  splitMenuByDiet,
  statementDietaryLabelsOf,
  type ActiveDietaryFilter,
  type RestaurantDietaryEvidence,
} from '../dietary-filter';
import type { Menu, MenuItem } from '../menu';

const vegan: ActiveDietaryFilter = { labels: ['vegan'], source: 'reported' };
const veganDeclared: ActiveDietaryFilter = {
  labels: ['vegan'],
  source: 'declared',
};

const item = (overrides: Partial<MenuItem>): MenuItem => ({
  id: 'dish',
  name: 'Dish',
  description: '',
  price: 10,
  ...overrides,
});

const menu = (items: MenuItem[]): Menu => ({
  id: 'menu-1',
  categories: [{ id: 'c1', title: 'Mains', items }],
});

describe('dietary filter settings', () => {
  it('defaults to on and reaching diner reports', () => {
    expect(dietaryFilterSettingsOf(undefined)).toEqual(
      DEFAULT_DIETARY_FILTER_SETTINGS,
    );
    expect(DEFAULT_DIETARY_FILTER_SETTINGS).toEqual({
      enabled: true,
      source: 'reported',
    });
  });

  it('keeps known values and replaces unknown ones', () => {
    expect(
      dietaryFilterSettingsOf({ enabled: false, source: 'declared' }),
    ).toEqual({ enabled: false, source: 'declared' });
    expect(dietaryFilterSettingsOf({ enabled: 'no', source: 'all' })).toEqual(
      DEFAULT_DIETARY_FILTER_SETTINGS,
    );
  });
});

describe('activeDietaryFilterOf', () => {
  it('asks for the labels among the choices, leaving out the avoidances', () => {
    expect(
      dietaryFilterLabelsOf(['avoids-pork', 'gluten-free', 'vegan']),
    ).toEqual(['vegan', 'gluten-free']);
  });

  it('is nothing for a member without a label among their choices', () => {
    expect(
      activeDietaryFilterOf([], DEFAULT_DIETARY_FILTER_SETTINGS),
    ).toBeUndefined();
    expect(
      activeDietaryFilterOf(
        ['avoids-alcohol'],
        DEFAULT_DIETARY_FILTER_SETTINGS,
      ),
    ).toBeUndefined();
  });

  it('is nothing once the member switches it off', () => {
    expect(
      activeDietaryFilterOf(['vegan'], { enabled: false, source: 'reported' }),
    ).toBeUndefined();
  });

  it('is the choices and the source while on', () => {
    expect(
      activeDietaryFilterOf(['vegan'], { enabled: true, source: 'declared' }),
    ).toEqual({ labels: ['vegan'], source: 'declared' });
  });
});

describe('statementDietaryLabelsOf', () => {
  it('reads what each statement says outright, once each', () => {
    expect(
      statementDietaryLabelsOf(['fully-plant-based', 'fully-vegetarian']),
    ).toEqual(['vegan', 'vegetarian']);
    expect(statementDietaryLabelsOf(['dedicated-gluten-free-kitchen'])).toEqual(
      ['gluten-free'],
    );
    expect(statementDietaryLabelsOf(['fully-made-up', 7])).toEqual([]);
  });
});

describe('dietaryFitOf', () => {
  it('fits from the restaurant when it declares every label', () => {
    expect(
      dietaryFitOf(veganDeclared, {
        declared: ['vegan'],
        reported: [],
        removed: [],
      }),
    ).toBe('declared');
  });

  it('matches a label only a Bite claims only when the filter reaches reports', () => {
    const evidence = {
      declared: [],
      reported: ['vegan' as const],
      removed: [],
    };

    expect(dietaryFitOf(vegan, evidence)).toBe('reported');
    expect(dietaryFitOf(veganDeclared, evidence)).toBeUndefined();
  });

  it('wants every label among the choices', () => {
    const both: ActiveDietaryFilter = {
      labels: ['vegan', 'gluten-free'],
      source: 'reported',
    };

    expect(
      dietaryFitOf(both, { declared: ['vegan'], reported: [], removed: [] }),
    ).toBeUndefined();
    expect(
      dietaryFitOf(both, {
        declared: ['vegan'],
        reported: ['gluten-free'],
        removed: [],
      }),
    ).toBe('reported');
  });

  it('never matches a removed label, whoever else claims it (R-12)', () => {
    expect(
      dietaryFitOf(vegan, {
        declared: ['vegan'],
        reported: ['vegan'],
        removed: ['vegan'],
      }),
    ).toBeUndefined();
  });
});

describe('biteDietaryEvidenceOf', () => {
  const restaurant: RestaurantDietaryEvidence = {
    statementLabels: ['halal'],
    menu: menu([
      item({
        id: 'pad-thai',
        dietaryLabels: ['vegan'],
        removedDietaryLabels: ['gluten-free'],
        variants: [
          item({
            id: 'pad-thai-tofu',
            dietaryLabels: ['nut-free'],
            removedDietaryLabels: ['lactose-free'],
          }),
        ],
      }),
    ]),
  };

  it('reads the linked dish, its variant and the statements as declared', () => {
    expect(
      biteDietaryEvidenceOf(
        {
          restaurantId: 'r1',
          menuItemId: 'pad-thai',
          variantId: 'pad-thai-tofu',
          dietaryLabels: ['vegetarian', 'unknown'],
        },
        restaurant,
      ),
    ).toEqual({
      declared: ['vegan', 'nut-free', 'halal'],
      reported: ['vegetarian'],
      removed: ['gluten-free', 'lactose-free'],
    });
  });

  it('gives a Bite at no known restaurant only its own labels', () => {
    expect(
      biteDietaryEvidenceOf({ dietaryLabels: ['vegan'] }, undefined),
    ).toEqual({ declared: [], reported: ['vegan'], removed: [] });
  });

  it('declares nothing for a dish that is no longer on the menu', () => {
    expect(
      biteDietaryEvidenceOf(
        { restaurantId: 'r1', menuItemId: 'gone' },
        { statementLabels: [], menu: restaurant.menu },
      ),
    ).toEqual({ declared: [], reported: [], removed: [] });
  });
});

describe('filterByDiet', () => {
  const bites = [
    { id: 'a', restaurantId: 'r1', menuItemId: 'curry' },
    { id: 'b', dietaryLabels: ['vegan'] },
    { id: 'c' },
    { id: 'd', restaurantId: 'r2', dietaryLabels: ['vegan'] },
  ];
  const restaurants: Record<string, RestaurantDietaryEvidence> = {
    r1: {
      statementLabels: [],
      menu: menu([item({ id: 'curry', dietaryLabels: ['vegan'] })]),
    },
  };

  it('keeps every Bite without a filter', () => {
    expect(filterByDiet(bites, undefined, restaurants)).toEqual(bites);
  });

  it('keeps the Bites that fit, judging unread restaurants on the Bite alone', () => {
    expect(
      filterByDiet(bites, vegan, restaurants).map((bite) => bite.id),
    ).toEqual(['a', 'b', 'd']);
    expect(
      filterByDiet(bites, veganDeclared, restaurants).map((bite) => bite.id),
    ).toEqual(['a']);
  });

  it('names each restaurant to read once', () => {
    expect(dietaryRestaurantIdsOf([...bites, bites[0]])).toEqual(['r1', 'r2']);
  });
});

describe('menu fits', () => {
  const dishes = [
    item({ id: 'salad', dietaryLabels: ['vegan'] }),
    item({ id: 'pasta', dietaryOptions: ['vegan'] }),
    item({ id: 'burger' }),
    item({ id: 'stew', dietaryLabels: ['vegan'], removedDietaryLabels: [] }),
    item({ id: 'soup', removedDietaryLabels: ['vegan'] }),
    item({
      id: 'pizza',
      variants: [item({ id: 'pizza-vegan', dietaryLabels: ['vegan'] })],
    }),
  ];
  const reports = dishDietaryReportsOf([
    { menuItemId: 'burger', dietaryLabels: ['vegan'] },
    { menuItemId: 'soup', dietaryLabels: ['vegan'] },
    { dietaryLabels: ['vegan'] },
  ]);

  it('gathers what the Bites of each dish claim', () => {
    expect(reports).toEqual({ burger: ['vegan'], soup: ['vegan'] });
  });

  it('tells a dish that fits as served from one that fits on request', () => {
    expect(menuItemDietaryFitOf(vegan, dishes[0], [], reports)).toEqual({
      served: true,
      source: 'declared',
    });
    expect(menuItemDietaryFitOf(vegan, dishes[1], [], reports)).toEqual({
      served: false,
      source: 'declared',
    });
    expect(menuItemDietaryFitOf(vegan, dishes[2], [], reports)).toEqual({
      served: true,
      source: 'reported',
    });
    expect(menuItemDietaryFitOf(veganDeclared, dishes[2], [], reports)).toBe(
      undefined,
    );
  });

  it('fits a dish when one of its variants does', () => {
    expect(menuItemDietaryFitOf(vegan, dishes[5], [], {})).toEqual({
      served: true,
      source: 'declared',
    });
  });

  it('never fits a dish on a removed label', () => {
    expect(menuItemDietaryFitOf(vegan, dishes[4], [], reports)).toBeUndefined();
  });

  it('fits every dish of a restaurant whose statements declare the label', () => {
    expect(
      menuItemDietaryFitOf(veganDeclared, dishes[2], ['vegan'], {}),
    ).toEqual({ served: true, source: 'declared' });
  });

  it('splits the menu into what fits as served and on request', () => {
    const split = splitMenuByDiet(menu(dishes), vegan, [], reports);

    expect(split.served.categories[0].items.map((dish) => dish.id)).toEqual([
      'salad',
      'burger',
      'stew',
      'pizza',
    ]);
    expect(split.onRequest.categories[0].items.map((dish) => dish.id)).toEqual([
      'pasta',
    ]);
  });

  it('counts the dishes that fit, and by whose claim', () => {
    expect(menuDietarySummaryOf(menu(dishes), vegan, [], reports)).toEqual({
      fits: 4,
      declared: 3,
      reported: 1,
      onRequest: 1,
    });
    expect(menuDietarySummaryOf(undefined, vegan, [], reports)).toEqual({
      fits: 0,
      declared: 0,
      reported: 0,
      onRequest: 0,
    });
  });
});

describe('what a label includes (#2557)', () => {
  const vegetarian: ActiveDietaryFilter = {
    labels: ['vegetarian'],
    source: 'reported',
  };
  const pescatarianDeclared: ActiveDietaryFilter = {
    labels: ['pescatarian'],
    source: 'declared',
  };
  const lactoseFree: ActiveDietaryFilter = {
    labels: ['lactose-free'],
    source: 'reported',
  };

  it('fits a vegetarian filter with a Bite its creator labelled vegan only', () => {
    expect(
      filterByDiet([{ dietaryLabels: ['vegan'] }], vegetarian, {}),
    ).toHaveLength(1);
  });

  it('fits vegetarian and pescatarian filters, as declared, with a dish labelled vegan', () => {
    const evidence = {
      declared: ['vegan'],
      reported: [],
      removed: [],
    } as const;

    expect(
      dietaryFitOf({ labels: ['vegetarian'], source: 'declared' }, evidence),
    ).toBe('declared');
    expect(dietaryFitOf(pescatarianDeclared, evidence)).toBe('declared');
  });

  it('fits a pescatarian filter but no vegan one with a dish labelled vegetarian', () => {
    const evidence = {
      declared: ['vegetarian'],
      reported: [],
      removed: [],
    } as const;

    expect(dietaryFitOf(pescatarianDeclared, evidence)).toBe('declared');
    expect(dietaryFitOf(veganDeclared, evidence)).toBeUndefined();
  });

  it('fits a pescatarian filter in a vegetarian kitchen', () => {
    expect(
      dietaryFitOf(pescatarianDeclared, {
        declared: statementDietaryLabelsOf(['fully-vegetarian']),
        reported: [],
        removed: [],
      }),
    ).toBe('declared');
  });

  it('never reads a high-risk label into vegan', () => {
    expect(
      dietaryFitOf(lactoseFree, {
        declared: ['vegan'],
        reported: ['vegan'],
        removed: [],
      }),
    ).toBeUndefined();
  });

  it('does not fit a vegan filter once the dish lost its vegetarian label', () => {
    expect(
      dietaryFitOf(vegan, {
        declared: ['vegan'],
        reported: ['vegan'],
        removed: ['vegetarian'],
      }),
    ).toBeUndefined();
  });

  it('still fits a vegetarian filter when only the vegan label was removed', () => {
    expect(
      dietaryFitOf(vegetarian, {
        declared: ['vegetarian'],
        reported: [],
        removed: ['vegan'],
      }),
    ).toBe('declared');
  });

  it('does not match a creator’s vegan once diners disputed their vegetarian', () => {
    expect(
      filterByDiet(
        [
          {
            dietaryLabels: ['vegan', 'vegetarian'],
            disputedDietaryLabels: ['vegetarian'],
          },
        ],
        vegan,
        {},
      ),
    ).toHaveLength(0);
  });

  it('shows a dish that can be made vegan apart for a vegetarian filter', () => {
    const fit = menuItemDietaryFitOf(
      vegetarian,
      item({ dietaryOptions: ['vegan'] }),
      [],
      {},
    );

    expect(fit).toEqual({ served: false, source: 'declared' });
  });

  it('counts a dish labelled vegan as fitting a vegetarian filter on the restaurant page', () => {
    const menu = {
      categories: [
        { name: 'Mains', items: [item({ dietaryLabels: ['vegan'] })] },
      ],
    } as unknown as Menu;

    expect(menuDietarySummaryOf(menu, vegetarian, [], {})).toEqual({
      fits: 1,
      declared: 1,
      reported: 0,
      onRequest: 0,
    });
  });
});
