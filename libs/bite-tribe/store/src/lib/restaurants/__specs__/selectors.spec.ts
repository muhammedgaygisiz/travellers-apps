import type { Restaurant } from 'model';
import {
  restaurant,
  restaurantNotFound,
  restaurants,
  restaurantToCreate,
} from '../selectors';
import { initialState, RestaurantState } from '../adapter';

describe('restaurant Selectors', () => {
  describe('restaurants', () => {
    it('should return restaurants with distances and unsaved restaurants from bites', () => {
      const state = {
        restaurants: [
          {
            id: '1',
            name: 'Saved Restaurant 1',
            position: { latitude: 40.7128, longitude: -74.006 },
          },
          {
            id: '2',
            name: 'Saved Restaurant 2',
            position: { latitude: 34.0522, longitude: -118.2437 },
          },
        ],
        gpsPosition: { latitude: 37.7749, longitude: -122.4194 },
        bites: [
          {
            id: 'b1',
            place: 'Unsaved Restaurant 1',
            position: { latitude: 37.7749, longitude: -122.4194 },
            restaurantId: null,
          },
          {
            id: 'b2',
            place: 'Saved Restaurant 1',
            position: { latitude: 40.7128, longitude: -74.006 },
            restaurantId: null,
          },
          {
            id: 'b3',
            place: 'Unsaved Restaurant 1',
            position: { latitude: 37.7749, longitude: -122.4194 },
            restaurantId: null,
          },
        ],
      };

      const result = restaurants.projector(
        state.restaurants,
        state.gpsPosition,
        state.bites,
      );

      expect(result.length).toBe(3);

      const savedRestaurant1 = result.find(
        (r) => r.name === 'Saved Restaurant 1',
      );
      const savedRestaurant2 = result.find(
        (r) => r.name === 'Saved Restaurant 2',
      );
      const unsavedRestaurant1 = result.find(
        (r) => r.name === 'Unsaved Restaurant 1',
      );

      expect(savedRestaurant1).toBeDefined();
      expect(savedRestaurant1?.distance).toBeDefined();
      expect(savedRestaurant2).toBeDefined();
      expect(savedRestaurant2?.distance).toBeDefined();
      expect(unsavedRestaurant1).toBeDefined();
      expect(unsavedRestaurant1?.distance).toBeDefined();
      expect(unsavedRestaurant1?.unsaved).toBe(true);
      expect(unsavedRestaurant1?.biteIds).toEqual(['b1', 'b3']);
    });

    it('should handle empty restaurants and bites', () => {
      const state = {
        restaurants: [],
        gpsPosition: { latitude: 37.7749, longitude: -122.4194 },
        bites: [],
      };

      const result = restaurants.projector(
        state.restaurants,
        state.gpsPosition,
        state.bites,
      );

      expect(result.length).toBe(0);
    });

    it('should handle undefined gpsPosition', () => {
      const state = {
        restaurants: [
          {
            id: '1',
            name: 'Saved Restaurant 1',
            position: { latitude: 40.7128, longitude: -74.006 },
          },
        ],
        gpsPosition: undefined,
        bites: [
          {
            id: 'b1',
            place: 'Unsaved Restaurant 1',
            position: { latitude: 37.7749, longitude: -122.4194 },
            restaurantId: null,
          },
        ],
      };

      const result = restaurants.projector(
        state.restaurants,
        state.gpsPosition,
        state.bites,
      );

      expect(result.length).toBe(2);

      const savedRestaurant1 = result.find(
        (r) => r.name === 'Saved Restaurant 1',
      );
      const unsavedRestaurant1 = result.find(
        (r) => r.name === 'Unsaved Restaurant 1',
      );

      expect(savedRestaurant1).toBeDefined();
      expect(savedRestaurant1?.distance).toBeUndefined();
      expect(unsavedRestaurant1).toBeDefined();
      expect(unsavedRestaurant1?.distance).toBeUndefined();
      expect(unsavedRestaurant1?.unsaved).toBe(true);
      expect(unsavedRestaurant1?.biteIds).toEqual(['b1']);
    });
  });

  describe('restaurant', () => {
    it('should return the restaurant by ID with distance', () => {
      const state = {
        restaurants: [
          {
            id: '1',
            name: 'Saved Restaurant 1',
            position: { latitude: 40.7128, longitude: -74.006 },
          },
          {
            id: '2',
            name: 'Saved Restaurant 2',
            position: { latitude: 34.0522, longitude: -118.2437 },
          },
        ],
        gpsPosition: { latitude: 37.7749, longitude: -122.4194 },
      };

      const result = restaurant.projector(
        '1',
        state.restaurants,
        state.gpsPosition,
      );

      expect(result).toBeDefined();
      expect(result?.id).toBe('1');
      expect(result?.distance).toBeDefined();
    });

    it('should return undefined if restaurant ID not found', () => {
      const state = {
        restaurants: [
          {
            id: '1',
            name: 'Saved Restaurant 1',
            position: { latitude: 40.7128, longitude: -74.006 },
          },
        ],
        gpsPosition: { latitude: 37.7749, longitude: -122.4194 },
      };

      const result = restaurant.projector(
        'nonexistent-id',
        state.restaurants,
        state.gpsPosition,
      );

      expect(result).toBeUndefined();
    });

    it('should return the restaurant without a distance if gpsPosition is undefined', () => {
      const state = {
        restaurants: [
          {
            id: '1',
            name: 'Saved Restaurant 1',
            position: { latitude: 40.7128, longitude: -74.006 },
          },
        ],
        gpsPosition: undefined,
      };

      const result = restaurant.projector(
        '1',
        state.restaurants,
        state.gpsPosition,
      );

      expect(result).toBeDefined();
      expect(result?.id).toBe('1');
      expect(result?.name).toBe('Saved Restaurant 1');
      expect(result?.distance).toBeUndefined();
    });

    it('should not carry over a stored distance if gpsPosition is undefined', () => {
      const result = restaurant.projector(
        '1',
        [
          {
            id: '1',
            name: 'Saved Restaurant 1',
            position: { latitude: 40.7128, longitude: -74.006 },
            distance: '12.3',
          },
        ],
        undefined,
      );

      expect(result?.distance).toBeUndefined();
    });

    /** GitHub issue #2343. */
    describe('a mobile vendor', () => {
      const gps = { latitude: 50.94, longitude: 6.96 };
      const vendor = (currentPosition?: object): Restaurant =>
        ({
          id: 'taco',
          name: 'Taco Rueda',
          mobile: true,
          // Berlin, hundreds of kilometres from the device in Köln.
          position: { latitude: 52.52, longitude: 13.405 },
          currentPosition,
        }) as Restaurant;

      it('is measured to where it stands now', () => {
        const result = restaurant.projector(
          'taco',
          [
            vendor({
              latitude: 50.9401,
              longitude: 6.9601,
              mode: 'manual',
              setAtTimestamp: Date.now() - 60_000,
              staleAtTimestamp: Date.now() + 60_000,
            }),
          ],
          gps,
        );

        expect(Number(result?.distance)).toBeLessThan(1);
      });

      it('has no distance while its position is unknown', () => {
        const stale = vendor({
          latitude: 50.9401,
          longitude: 6.9601,
          mode: 'tracked',
          setAtTimestamp: Date.now() - 20 * 60_000,
          staleAtTimestamp: Date.now() - 60_000,
        });

        expect(
          restaurant.projector('taco', [stale], gps)?.distance,
        ).toBeUndefined();
        expect(
          restaurant.projector('taco', [vendor()], gps)?.distance,
        ).toBeUndefined();
      });
    });
  });

  describe('restaurantToCreate', () => {
    it('should return the restaurant to create from state', () => {
      const state = {
        restaurantToCreate: {
          name: 'New Restaurant',
          position: { latitude: 51.5074, longitude: -0.1278 },
          biteIds: [],
        },
      };

      const result = restaurantToCreate.projector(state.restaurantToCreate, []);

      expect(result).toBeDefined();
      expect(result?.name).toBe('New Restaurant');
      expect(result?.position).toEqual({
        latitude: 51.5074,
        longitude: -0.1278,
      });
    });

    it('should include bites of restaurant', () => {
      const state = {
        restaurantToCreate: {
          name: 'New Restaurant',
          position: { latitude: 51.5074, longitude: -0.1278 },
          biteIds: ['b1', 'b2'],
        },
        bites: [
          {
            id: 'b1',
            place: 'New Restaurant',
            position: { latitude: 51.5074, longitude: -0.1278 },
            restaurantId: null,
          },
          {
            id: 'b2',
            place: 'New Restaurant',
            position: { latitude: 51.5074, longitude: -0.1278 },
            restaurantId: null,
          },
          {
            id: 'b3',
            place: 'Other Place',
            position: { latitude: 40.7128, longitude: -74.006 },
            restaurantId: null,
          },
        ],
      };

      const result = restaurantToCreate.projector(
        state.restaurantToCreate,
        state.bites,
      );

      expect(result).toBeDefined();
      expect(result?.bites?.length).toBe(2);
      expect(result?.bites).toEqual([
        {
          id: 'b1',
          place: 'New Restaurant',
          position: { latitude: 51.5074, longitude: -0.1278 },
          restaurantId: null,
        },
        {
          id: 'b2',
          place: 'New Restaurant',
          position: { latitude: 51.5074, longitude: -0.1278 },
          restaurantId: null,
        },
      ]);
    });

    it('should return undefined when no restaurant has been selected yet', () => {
      const result = restaurantToCreate.projector(undefined, []);

      expect(result).toBeUndefined();
    });

    it('should keep the bites carried by the selection when the store has none', () => {
      const candidateBite = {
        id: 'b1',
        name: 'Margherita',
        place: 'New Restaurant',
      };

      const result = restaurantToCreate.projector(
        {
          id: '',
          name: 'New Restaurant',
          position: { latitude: 51.5074, longitude: -0.1278 },
          restaurantCandidateId: 'candidate-1',
          biteIds: ['b1'],
          bites: [candidateBite],
          unsaved: true,
        },
        [],
      );

      expect(result?.bites).toEqual([candidateBite]);
    });

    it('should drop bite ids that resolve to no bite at all', () => {
      const result = restaurantToCreate.projector(
        {
          id: '',
          name: 'New Restaurant',
          position: { latitude: 51.5074, longitude: -0.1278 },
          biteIds: ['b1', 'missing'],
          bites: [{ id: 'b1', name: 'Margherita' }],
        },
        [],
      );

      expect(result?.bites).toEqual([{ id: 'b1', name: 'Margherita' }]);
    });

    it('should return an empty bite list when the selection has no bite ids', () => {
      const result = restaurantToCreate.projector(
        {
          id: '',
          name: 'New Restaurant',
          position: { latitude: 51.5074, longitude: -0.1278 },
          unsaved: true,
        },
        [],
      );

      expect(result?.bites).toEqual([]);
    });
  });

  describe('restaurantNotFound (issue #2124)', () => {
    const sliceWith = (notFoundRestaurantId?: string): RestaurantState => ({
      ...initialState,
      notFoundRestaurantId,
    });

    it('is true for the route restaurant that resolved to nothing', () => {
      expect(
        restaurantNotFound.projector('r-1', sliceWith('r-1'), undefined),
      ).toBe(true);
    });

    it('is false while another id is the one that was not found', () => {
      expect(
        restaurantNotFound.projector('r-2', sliceWith('r-1'), undefined),
      ).toBe(false);
    });

    it('is false once the route restaurant is in the store after all', () => {
      expect(
        restaurantNotFound.projector('r-1', sliceWith('r-1'), {
          id: 'r-1',
        } as Restaurant),
      ).toBe(false);
    });

    it('is false off a restaurant route', () => {
      expect(
        restaurantNotFound.projector(undefined, sliceWith('r-1'), undefined),
      ).toBe(false);
    });
  });
});
