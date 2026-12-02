import {
  currentPositionAt,
  currentPositionOf,
  isRestaurantCategory,
  manualPositionStaleAt,
  MAX_CURRENT_POSITION_LIFETIME_MS,
  TRACKED_POSITION_STALE_AFTER_MS,
  MAX_RESTAURANT_CATEGORIES,
  RESTAURANT_CATEGORIES,
  restaurantCategoriesOf,
  type Restaurant,
} from '../restaurant';

/** See GitHub issue #2131. */
describe('restaurant categories', () => {
  it('is the fixed list of eleven, with two allowed at once', () => {
    expect(RESTAURANT_CATEGORIES).toHaveLength(11);
    expect(MAX_RESTAURANT_CATEGORIES).toBe(2);
  });

  it.each([
    ['cafe', true],
    ['food-hall', true],
    ['food-truck', true],
    ['nightclub', false],
    [undefined, false],
    [7, false],
  ])('knows whether %j is a category', (value, known) => {
    expect(isRestaurantCategory(value)).toBe(known);
  });

  it.each([
    [undefined, []],
    [{}, []],
    [{ categories: [] }, []],
    [{ categories: ['cafe', 'bakery'] }, ['cafe', 'bakery']],
    [{ categories: ['cafe', 'nightclub'] }, ['cafe']],
    [{ categories: ['bar', 'bar', 'pub'] }, ['bar', 'pub']],
    [{ categories: ['bar', 'pub', 'cafe'] }, ['bar', 'pub']],
  ])('reads %j as %j', (restaurant, expected) => {
    expect(
      restaurantCategoriesOf(
        restaurant as Pick<Restaurant, 'categories'> | undefined,
      ),
    ).toEqual(expected);
  });
});

/** See GitHub issue #2341. */
describe("a mobile vendor's current position", () => {
  const SET_AT = new Date(2026, 11, 2, 14, 30);
  const HERE = { latitude: 48.137, longitude: 11.576 };

  it('goes stale at the end of the local day when set by hand', () => {
    expect(manualPositionStaleAt(SET_AT)).toBe(
      new Date(2026, 11, 3, 0, 0).getTime(),
    );
    expect(currentPositionAt(HERE, 'manual', SET_AT)).toEqual({
      ...HERE,
      mode: 'manual',
      setAtTimestamp: SET_AT.getTime(),
      staleAtTimestamp: new Date(2026, 11, 3).getTime(),
    });
  });

  it('goes stale 15 minutes after the last report when tracked', () => {
    expect(currentPositionAt(HERE, 'tracked', SET_AT).staleAtTimestamp).toBe(
      SET_AT.getTime() + TRACKED_POSITION_STALE_AFTER_MS,
    );
  });

  it('reads a fresh position of a mobile restaurant', () => {
    const currentPosition = currentPositionAt(HERE, 'tracked', SET_AT);

    expect(
      currentPositionOf(
        { mobile: true, currentPosition },
        SET_AT.getTime() + 60_000,
      ),
    ).toBe(currentPosition);
  });

  it('reads a position past its stale time as unknown', () => {
    const currentPosition = currentPositionAt(HERE, 'tracked', SET_AT);

    expect(
      currentPositionOf(
        { mobile: true, currentPosition },
        currentPosition.staleAtTimestamp,
      ),
    ).toBeUndefined();
  });

  it('holds a stale time beyond 24 hours to that bound', () => {
    const currentPosition = {
      ...currentPositionAt(HERE, 'manual', SET_AT),
      staleAtTimestamp: SET_AT.getTime() + 7 * MAX_CURRENT_POSITION_LIFETIME_MS,
    };

    expect(
      currentPositionOf(
        { mobile: true, currentPosition },
        SET_AT.getTime() + MAX_CURRENT_POSITION_LIFETIME_MS,
      ),
    ).toBeUndefined();
  });

  it.each([
    ['no restaurant', undefined],
    ['a restaurant that is not mobile', { mobile: false }],
    [
      'a position on a restaurant that is not mobile',
      { currentPosition: currentPositionAt(HERE, 'manual', SET_AT) },
    ],
    ['a mobile restaurant with no position', { mobile: true }],
    [
      'a position that cannot place it',
      {
        mobile: true,
        currentPosition: {
          ...currentPositionAt(HERE, 'manual', SET_AT),
          latitude: 91,
        },
      },
    ],
    [
      'an unknown mode',
      {
        mobile: true,
        currentPosition: {
          ...currentPositionAt(HERE, 'manual', SET_AT),
          mode: 'guessed',
        },
      },
    ],
  ])('reads %s as unknown', (_case, restaurant) => {
    expect(
      currentPositionOf(
        restaurant as Pick<Restaurant, 'mobile' | 'currentPosition'>,
        SET_AT.getTime(),
      ),
    ).toBeUndefined();
  });
});
