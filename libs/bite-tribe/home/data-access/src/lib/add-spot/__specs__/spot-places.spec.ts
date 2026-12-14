import type { Restaurant } from 'model';
import {
  knownRestaurantAt,
  restaurantSpotOf,
  resultsArea,
} from '../spot-places';

const chiangMai = { latitude: 18.7883, longitude: 98.9853 };
const restaurant = (extra: Partial<Restaurant> = {}): Restaurant =>
  ({
    id: 'mae-manee',
    name: 'Khao Soi Mae Manee',
    position: { latitude: 18.8073, longitude: 98.9835 },
    ...extra,
  }) as Restaurant;

describe('spot places (issue #2502)', () => {
  describe('resultsArea', () => {
    it('has none without results', () => {
      expect(resultsArea([])).toBeUndefined();
    });

    it('covers one result with the restaurant radius', () => {
      expect(resultsArea([{ position: chiangMai }])).toEqual({
        center: chiangMai,
        radiusInM: 200,
      });
    });

    it('centres on the results and caps the radius at 10 km', () => {
      const area = resultsArea([
        { position: { latitude: 18.7, longitude: 98.9 } },
        { position: { latitude: 18.9, longitude: 99.1 } },
      ]);

      expect(area?.center.latitude).toBeCloseTo(18.8);
      expect(area?.center.longitude).toBeCloseTo(99);
      expect(area?.radiusInM).toBe(10_000);
    });
  });

  describe('knownRestaurantAt', () => {
    const place = {
      name: 'Khao Soi Mae Manee',
      position: { latitude: 18.8074, longitude: 98.9836 },
    };

    it('finds the restaurant named alike within 200 m', () => {
      expect(knownRestaurantAt(place, [restaurant()])?.id).toBe('mae-manee');
    });

    it('skips one farther off, one named otherwise, and a vendor', () => {
      expect(
        knownRestaurantAt(place, [
          restaurant({ position: chiangMai }),
          restaurant({ name: 'Mango Tango' }),
          restaurant({ mobile: true }),
          restaurant({ position: undefined }),
        ]),
      ).toBeUndefined();
    });
  });

  describe('restaurantSpotOf', () => {
    it('stands the restaurant id in for a Google id and writes its address', () => {
      const now = Date.UTC(2026, 11, 14);

      expect(
        restaurantSpotOf(
          restaurant({
            address: {
              street: 'Chang Phueak',
              postcode: '50300',
              city: 'Chiang Mai',
              country: 'Thailand',
            },
          }),
          now,
        ),
      ).toEqual({
        placeId: 'restaurant:mae-manee',
        name: 'Khao Soi Mae Manee',
        address: 'Chang Phueak, 50300 Chiang Mai, Thailand',
        position: { latitude: 18.8073, longitude: 98.9835 },
        restaurantId: 'mae-manee',
        addedAt: '2026-12-14T00:00:00.000Z',
        addedAtTimestamp: now,
      });
    });

    it('writes an empty address for a restaurant without one', () => {
      expect(restaurantSpotOf(restaurant(), 0).address).toBe('');
    });
  });
});
