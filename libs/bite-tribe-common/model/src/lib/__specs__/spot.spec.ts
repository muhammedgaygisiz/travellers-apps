import { spotOf } from '../spot';

describe('spotOf', () => {
  const place = {
    placeId: 'place-1',
    name: 'Jay Fai',
    address: 'Maha Chai Rd, Bangkok',
    position: { latitude: 13.75, longitude: 100.5 },
    distance: '690',
  };
  const now = Date.UTC(2026, 11, 14, 10);

  it('keeps the place and when it was added, and drops the distance', () => {
    expect(spotOf(place, now)).toEqual({
      placeId: 'place-1',
      name: 'Jay Fai',
      address: 'Maha Chai Rd, Bangkok',
      position: { latitude: 13.75, longitude: 100.5 },
      addedAt: '2026-12-14T10:00:00.000Z',
      addedAtTimestamp: now,
    });
  });

  it('links a known restaurant, and writes no empty id', () => {
    expect(spotOf(place, now, 'restaurant-1').restaurantId).toBe(
      'restaurant-1',
    );
    expect(spotOf(place, now, '')).not.toHaveProperty('restaurantId');
  });
});
