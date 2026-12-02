const update = jest.fn().mockResolvedValue(undefined);
const doc = jest.fn((): { update: jest.Mock } => ({ update }));

jest.mock('firebase-admin/firestore', () => ({
  getFirestore: (): unknown => ({ collection: (): unknown => ({ doc }) }),
  FieldValue: { delete: (): string => 'DELETE' },
}));
jest.mock('../restaurant-authority', () => ({
  RESTAURANT_COLLECTION: 'restaurants',
}));
jest.mock('firebase-functions/firestore', () => ({
  onDocumentWritten: (_path: string, handler: unknown): unknown => handler,
}));

import { geohashForLocation } from 'geofire-common';
import {
  currentGeohashFor,
  geohashFor,
  syncRestaurantGeohash,
} from '../keep-restaurant-geohash';

const MARIENPLATZ = { latitude: 48.137154, longitude: 11.576124 };
const HASH = geohashForLocation([MARIENPLATZ.latitude, MARIENPLATZ.longitude]);
const VIKTUALIENMARKT = { latitude: 48.135125, longitude: 11.576652 };
const CURRENT_HASH = geohashForLocation([
  VIKTUALIENMARKT.latitude,
  VIKTUALIENMARKT.longitude,
]);
const CURRENT_POSITION = {
  ...VIKTUALIENMARKT,
  mode: 'manual',
  setAtTimestamp: 1,
  staleAtTimestamp: 2,
};

/** See GitHub issue #2308. */
describe('keepRestaurantGeohash', () => {
  beforeEach(() => jest.clearAllMocks());

  it('derives the geohash from a usable position, and none otherwise', () => {
    expect(geohashFor({ position: MARIENPLATZ })).toBe(HASH);
    expect(geohashFor({})).toBeUndefined();
    expect(geohashFor({ position: { latitude: 'x', longitude: 1 } })).toBe(
      undefined,
    );
    expect(geohashFor({ position: { latitude: 91, longitude: 0 } })).toBe(
      undefined,
    );
  });

  it('writes the geohash of a restaurant that has none', async () => {
    expect(await syncRestaurantGeohash('r-1', { position: MARIENPLATZ })).toBe(
      true,
    );

    expect(doc).toHaveBeenCalledWith('r-1');
    expect(update).toHaveBeenCalledWith({ geohash: HASH });
  });

  it('rewrites a stale geohash after the restaurant moved', async () => {
    await syncRestaurantGeohash('r-1', {
      position: MARIENPLATZ,
      geohash: 'u0000000',
    });

    expect(update).toHaveBeenCalledWith({ geohash: HASH });
  });

  it('writes nothing when the geohash is already right, so its own write ends the loop', async () => {
    expect(
      await syncRestaurantGeohash('r-1', {
        position: MARIENPLATZ,
        geohash: HASH,
      }),
    ).toBe(false);

    expect(update).not.toHaveBeenCalled();
  });

  it('removes a geohash whose position no longer places the restaurant', async () => {
    await syncRestaurantGeohash('r-1', { geohash: HASH });

    expect(update).toHaveBeenCalledWith({ geohash: 'DELETE' });
  });

  /** See GitHub issue #2341. */
  describe('the current geohash of a mobile vendor', () => {
    it('derives it from the current position of a mobile restaurant only', () => {
      expect(
        currentGeohashFor({ mobile: true, currentPosition: CURRENT_POSITION }),
      ).toBe(CURRENT_HASH);
      expect(
        currentGeohashFor({ currentPosition: CURRENT_POSITION }),
      ).toBeUndefined();
      expect(currentGeohashFor({ mobile: true })).toBeUndefined();
      expect(
        currentGeohashFor({
          mobile: true,
          currentPosition: { ...CURRENT_POSITION, longitude: 181 },
        }),
      ).toBeUndefined();
    });

    it('writes it beside the fixed geohash, in one update', async () => {
      await syncRestaurantGeohash('r-1', {
        position: MARIENPLATZ,
        mobile: true,
        currentPosition: CURRENT_POSITION,
      });

      expect(update).toHaveBeenCalledTimes(1);
      expect(update).toHaveBeenCalledWith({
        geohash: HASH,
        currentGeohash: CURRENT_HASH,
      });
    });

    it('follows the current position and leaves the fixed geohash alone', async () => {
      await syncRestaurantGeohash('r-1', {
        position: MARIENPLATZ,
        geohash: HASH,
        mobile: true,
        currentPosition: CURRENT_POSITION,
        currentGeohash: HASH,
      });

      expect(update).toHaveBeenCalledWith({ currentGeohash: CURRENT_HASH });
    });

    it('writes nothing once both are right', async () => {
      expect(
        await syncRestaurantGeohash('r-1', {
          position: MARIENPLATZ,
          geohash: HASH,
          mobile: true,
          currentPosition: CURRENT_POSITION,
          currentGeohash: CURRENT_HASH,
        }),
      ).toBe(false);

      expect(update).not.toHaveBeenCalled();
    });

    it.each([
      ['is no longer mobile', { currentPosition: CURRENT_POSITION }],
      ['has its current position removed', { mobile: true }],
    ])(
      'removes it when the restaurant %s',
      async (_case, fields: Record<string, unknown>) => {
        await syncRestaurantGeohash('r-1', {
          position: MARIENPLATZ,
          geohash: HASH,
          currentGeohash: CURRENT_HASH,
          ...fields,
        });

        expect(update).toHaveBeenCalledWith({ currentGeohash: 'DELETE' });
      },
    );
  });
});
