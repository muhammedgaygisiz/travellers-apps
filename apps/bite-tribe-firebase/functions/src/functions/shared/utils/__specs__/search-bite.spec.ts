import { toSearchBite } from '../search-bite';

describe('toSearchBite', () => {
  it('includes a valid Bite position in the search result', () => {
    const result = toSearchBite({
      id: 'bite-1',
      data: () => ({
        name: 'Butter Chicken',
        place: 'Tandoori House',
        position: { latitude: 46.948, longitude: 7.447 },
      }),
    } as never);

    expect(result).toEqual({
      id: 'bite-1',
      name: 'Butter Chicken',
      place: 'Tandoori House',
      position: { latitude: 46.948, longitude: 7.447 },
    });
  });

  it('omits an invalid Bite position', () => {
    const result = toSearchBite({
      id: 'bite-1',
      data: () => ({
        name: 'Butter Chicken',
        place: 'Tandoori House',
        position: { latitude: 'invalid', longitude: 7.447 },
      }),
    } as never);

    expect(result.position).toBeUndefined();
  });

  it('includes the rating so the client can render it in the marker', () => {
    const result = toSearchBite({
      id: 'bite-1',
      data: () => ({
        name: 'Butter Chicken',
        place: 'Tandoori House',
        rating: 5,
      }),
    } as never);

    expect(result.rating).toBe(5);
  });

  it.each([
    ['missing', undefined],
    ['not a number', '5'],
    ['not finite', Number.NaN],
  ])('omits a rating that is %s', (_case, rating) => {
    const result = toSearchBite({
      id: 'bite-1',
      data: () => ({
        name: 'Butter Chicken',
        place: 'Tandoori House',
        rating,
      }),
    } as never);

    // An unrated Bite has to stay unrated: the marker prints whatever number
    // it is given, so a coerced 0 would read as a real rating.
    expect(result).not.toHaveProperty('rating');
  });

  // GitHub issue #1609: the client drops results by an account the viewer
  // blocks while they are on screen.
  it('carries the author, and nothing for an anonymised Bite', () => {
    const authored = toSearchBite({
      id: 'bite-1',
      data: () => ({ name: 'Ramen', place: 'Ichiran', userId: 'poster' }),
    } as never);
    const anonymised = toSearchBite({
      id: 'bite-2',
      data: () => ({ name: 'Ramen', place: 'Ichiran' }),
    } as never);

    expect(authored.userId).toBe('poster');
    expect(anonymised).not.toHaveProperty('userId');
  });

  // GitHub issue #2200: the dietary filter judges a result by its restaurant,
  // its dish and its creator's labels.
  it('carries what the dietary filter reads, and nothing it does not have', () => {
    const linked = toSearchBite({
      id: 'bite-1',
      data: () => ({
        name: 'Pad Thai',
        place: 'Thai Garden',
        restaurantId: 'restaurant-1',
        menuItemId: 'pad-thai',
        variantId: 'pad-thai-tofu',
        dietaryLabels: ['vegan', 7],
      }),
    } as never);
    const plain = toSearchBite({
      id: 'bite-2',
      data: () => ({ name: 'Ramen', place: 'Ichiran', dietaryLabels: [] }),
    } as never);

    expect(linked).toMatchObject({
      restaurantId: 'restaurant-1',
      menuItemId: 'pad-thai',
      variantId: 'pad-thai-tofu',
      dietaryLabels: ['vegan'],
    });
    expect(plain).not.toHaveProperty('restaurantId');
    expect(plain).not.toHaveProperty('menuItemId');
    expect(plain).not.toHaveProperty('variantId');
    expect(plain).not.toHaveProperty('dietaryLabels');
  });
});
