import type { NearbyRestaurant, Restaurant } from 'model';
import { mergeNearbyRestaurants } from '../merge-nearby-restaurants';

const HERE = { latitude: 48.1372, longitude: 11.5762 };
const trattoria = {
  id: 'qa-trattoria',
  name: 'QA Trattoria',
  position: { latitude: 48.137154, longitude: 11.576124 },
} as Restaurant;

/** See GitHub issue #2308. */
describe('mergeNearbyRestaurants', () => {
  it('adds a stored restaurant nobody has posted a Bite at yet', () => {
    const merged = mergeNearbyRestaurants([], [trattoria], HERE);

    expect(merged).toEqual([
      expect.objectContaining({
        name: 'QA Trattoria',
        restaurantId: 'qa-trattoria',
        position: trattoria.position,
      }),
    ]);
    expect(merged[0].distance).toBeDefined();
  });

  it('does not repeat a restaurant the Bites already list, by id or by name', () => {
    const fromBites: NearbyRestaurant[] = [
      { name: 'QA Trattoria', restaurantId: 'qa-trattoria', distance: '0.1' },
    ];

    expect(mergeNearbyRestaurants(fromBites, [trattoria], HERE)).toEqual(
      fromBites,
    );
    expect(
      mergeNearbyRestaurants(
        [{ name: 'qa trattoria ', distance: '0.1' }],
        [trattoria],
        HERE,
      ),
    ).toHaveLength(1);
  });

  it('keeps a stored branch of the same name elsewhere as a place of its own (#2498)', () => {
    const station: NearbyRestaurant = {
      name: "McDonald's",
      distance: '0.4',
      position: { latitude: 53.553, longitude: 10.006 },
    };
    const altona = {
      id: 'mcd-altona',
      name: "McDonald's",
      position: { latitude: 53.551, longitude: 9.935 },
    } as Restaurant;
    const nextDoor = {
      id: 'mcd-station',
      name: "McDonald's",
      position: { latitude: 53.5531, longitude: 10.0061 },
    } as Restaurant;

    const merged = mergeNearbyRestaurants([station], [altona, nextDoor], HERE);

    expect(merged).toHaveLength(2);
    expect(merged.map((entry) => entry.restaurantId).sort()).toEqual([
      'mcd-altona',
      'mcd-station',
    ]);
  });

  it('links a Bite-derived name to the stored restaurant it names', () => {
    const [entry] = mergeNearbyRestaurants(
      [{ name: 'QA Trattoria', distance: '0.1' }],
      [trattoria],
      HERE,
    );

    expect(entry.restaurantId).toBe('qa-trattoria');
  });

  it('gives no distance when the guest has no position or the restaurant none', () => {
    const [noGuest] = mergeNearbyRestaurants([], [trattoria], undefined);
    const [noPlace] = mergeNearbyRestaurants(
      [],
      [{ ...trattoria, position: undefined } as unknown as Restaurant],
      HERE,
    );

    expect(noGuest.distance).toBeUndefined();
    expect(noPlace.distance).toBeUndefined();
  });

  it('keeps the id a Bite-derived entry already has', () => {
    const [entry] = mergeNearbyRestaurants(
      [{ name: 'QA Trattoria', restaurantId: 'older-id' }],
      [trattoria],
      HERE,
    );

    expect(entry.restaurantId).toBe('older-id');
  });

  it('lists in name order and skips a stored restaurant without a name', () => {
    const merged = mergeNearbyRestaurants(
      [{ name: 'Zum Franziskaner' }],
      [trattoria, { ...trattoria, id: 'x', name: ' ' } as Restaurant],
      HERE,
    );

    expect(merged.map((entry) => entry.name)).toEqual([
      'QA Trattoria',
      'Zum Franziskaner',
    ]);
  });

  /** See GitHub issue #2344. */
  describe('a mobile vendor', () => {
    const NOW = 1_800_000_000_000;
    const truck = {
      id: 'qa-truck',
      name: 'QA Truck',
      mobile: true,
      position: { latitude: 47.3769, longitude: 8.5417 },
      currentPosition: {
        latitude: 48.1375,
        longitude: 11.5765,
        mode: 'manual',
        setAtTimestamp: NOW - 60_000,
        staleAtTimestamp: NOW + 60 * 60_000,
      },
    } as Restaurant;
    const unknown = {
      ...truck,
      currentPosition: {
        ...truck.currentPosition,
        staleAtTimestamp: NOW - 1,
      },
    } as Restaurant;

    it('is offered at its current position, with the distance to it', () => {
      const [entry] = mergeNearbyRestaurants([], [], HERE, [truck], NOW);

      expect(entry).toEqual(
        expect.objectContaining({
          name: 'QA Truck',
          restaurantId: 'qa-truck',
          position: { latitude: 48.1375, longitude: 11.5765 },
        }),
      );
      expect(Number(entry.distance)).toBeLessThan(0.1);
    });

    it('is not offered while its position is unknown', () => {
      expect(mergeNearbyRestaurants([], [], HERE, [unknown], NOW)).toEqual([]);
    });

    it('is never offered at its fixed address', () => {
      expect(mergeNearbyRestaurants([], [unknown], HERE, [], NOW)).toEqual([]);
      expect(mergeNearbyRestaurants([], [truck], HERE, [truck], NOW)).toEqual([
        expect.objectContaining({
          position: { latitude: 48.1375, longitude: 11.5765 },
        }),
      ]);
    });

    it('replaces a Bite-derived entry linked to it, at the current position', () => {
      const linked: NearbyRestaurant = {
        name: 'QA Truck',
        restaurantId: 'qa-truck',
        position: { latitude: 48.2, longitude: 11.6 },
        distance: '7.0',
      };

      expect(mergeNearbyRestaurants([linked], [], HERE, [truck], NOW)).toEqual([
        expect.objectContaining({
          restaurantId: 'qa-truck',
          position: { latitude: 48.1375, longitude: 11.5765 },
        }),
      ]);
      expect(
        mergeNearbyRestaurants([linked], [unknown], HERE, [], NOW),
      ).toEqual([]);
    });

    it('is offered once, and not without a name', () => {
      const nameless = { ...truck, id: 'nameless', name: undefined };

      expect(
        mergeNearbyRestaurants(
          [],
          [{ ...trattoria, name: undefined } as unknown as Restaurant],
          HERE,
          [truck, truck, nameless as unknown as Restaurant],
          NOW,
        ).map((entry) => entry.restaurantId),
      ).toEqual(['qa-truck']);
    });

    it('joins a Bite-derived entry by id only, never by name', () => {
      const merged = mergeNearbyRestaurants(
        [{ name: 'QA Truck', position: { latitude: 48.2, longitude: 11.6 } }],
        [],
        HERE,
        [truck],
        NOW,
      );

      expect(merged).toHaveLength(2);
      expect(merged.find((entry) => !entry.restaurantId)?.position).toEqual({
        latitude: 48.2,
        longitude: 11.6,
      });
    });
  });
});
