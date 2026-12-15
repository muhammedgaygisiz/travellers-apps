import { getNearbyRestaurantsByPosition } from '../get-nearby-restaurants-by-position';
import { Bite } from 'model';

describe('getNearbyRestaurantsByPosition', () => {
  it('should return an empty array when no bites are nearby', () => {
    const bites = [] as Bite[];

    const result = getNearbyRestaurantsByPosition(bites);

    expect(result).toEqual([]);
  });

  it('should return unique restaurants sorted alphabetically by name', () => {
    const bites = [
      {
        id: '1',
        place: 'Pizza Place',
        distance: '0.5',
        position: { latitude: 1, longitude: 2 },
      },
      {
        id: '2',
        place: 'Burger Joint',
        distance: '0.5',
        position: { latitude: 3, longitude: 4 },
      },
      {
        id: '3',
        place: 'Pizza Place',
        distance: '0.5',
        position: { latitude: 1, longitude: 2 },
      },
    ] as Bite[];

    const result = getNearbyRestaurantsByPosition(bites);

    expect(result.map((restaurant) => restaurant.name)).toEqual([
      'Burger Joint',
      'Pizza Place',
    ]);
  });

  it('should carry the position of the nearest bite for each restaurant', () => {
    const bites = [
      {
        id: '1',
        place: 'Pizza Place',
        distance: '2',
        position: { latitude: 10, longitude: 20 },
      },
      {
        id: '2',
        place: 'Pizza Place',
        distance: '0.5',
        position: { latitude: 10.0005, longitude: 20.0005 },
      },
    ] as Bite[];

    const result = getNearbyRestaurantsByPosition(bites);

    expect(result).toHaveLength(1);
    expect(result[0].position).toEqual({
      latitude: 10.0005,
      longitude: 20.0005,
    });
    expect(result[0].distance).toBe('0.5');
  });

  it('should expose the restaurant id when any matching bite is verified', () => {
    const bites = [
      {
        id: '1',
        place: 'Pizza Place',
        distance: '1',
        position: { latitude: 10, longitude: 20 },
      },
      {
        id: '2',
        place: 'Pizza Place',
        distance: '2',
        position: { latitude: 10.0005, longitude: 20.0005 },
        restaurantId: 'restaurant-123',
      },
    ] as Bite[];

    const result = getNearbyRestaurantsByPosition(bites);

    expect(result[0].restaurantId).toBe('restaurant-123');
  });

  it('should leave the restaurant id undefined when no bite is verified', () => {
    const bites = [
      {
        id: '1',
        place: 'Pizza Place',
        distance: '1',
        position: { latitude: 10, longitude: 20 },
      },
    ] as Bite[];

    const result = getNearbyRestaurantsByPosition(bites);

    expect(result[0].restaurantId).toBeUndefined();
  });

  describe('two places of one name (#2498)', () => {
    const station = { latitude: 53.553, longitude: 10.006 };
    const altona = { latitude: 53.551, longitude: 9.935 };

    it('lists each place, nearest first, with its own position', () => {
      const bites = [
        { id: '1', place: "McDonald's", distance: '5.2', position: altona },
        { id: '2', place: "McDonald's", distance: '0.4', position: station },
        {
          id: '3',
          place: "McDonald's",
          distance: '0.41',
          position: { latitude: 53.5531, longitude: 10.0061 },
          restaurantId: 'mcd-station',
        },
      ] as Bite[];

      const result = getNearbyRestaurantsByPosition(bites);

      expect(result).toEqual([
        {
          name: "McDonald's",
          position: station,
          distance: '0.4',
          restaurantId: 'mcd-station',
        },
        {
          name: "McDonald's",
          position: altona,
          distance: '5.2',
          restaurantId: undefined,
        },
      ]);
    });

    it('keeps a Bite without a position with the nearest place', () => {
      const bites = [
        { id: '1', place: "McDonald's", distance: '0.4', position: station },
        { id: '2', place: "McDonald's", distance: '1' },
      ] as Bite[];

      expect(getNearbyRestaurantsByPosition(bites)).toHaveLength(1);
    });
  });
});
