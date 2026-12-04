jest.mock('@capacitor-firebase/firestore', () => ({
  FirebaseFirestore: { getCollection: jest.fn() },
}));

import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { loadMobileVendorsNear } from '../load-mobile-vendors-near';

const MARIENPLATZ = { latitude: 48.137154, longitude: 11.576124 };
const NOW = Date.UTC(2026, 11, 4, 12);

const vendor = (
  id: string,
  current: { latitude: number; longitude: number },
  overrides: Record<string, unknown> = {},
): { id: string; data: Record<string, unknown> } => ({
  id,
  data: {
    name: id,
    mobile: true,
    // The fixed address is far away: the radius must not be cut to it.
    position: { latitude: 52.52, longitude: 13.405 },
    currentGeohash: 'u281z',
    currentPosition: {
      ...current,
      mode: 'manual',
      setAtTimestamp: NOW - 60_000,
      staleAtTimestamp: NOW + 60_000,
    },
    ...overrides,
  },
});

/** See GitHub issue #2343. */
describe('loadMobileVendorsNear', () => {
  beforeEach(() => jest.clearAllMocks());

  it('reads by currentGeohash range and keeps vendors standing within the radius, once', async () => {
    const near = vendor('near', { latitude: 48.138, longitude: 11.577 });
    const far = vendor('far', { latitude: 48.4, longitude: 11.9 });
    jest
      .mocked(FirebaseFirestore.getCollection)
      .mockResolvedValue({ snapshots: [near, far, near] } as never);

    const found = await loadMobileVendorsNear(MARIENPLATZ, 2_000, NOW);

    expect(found.map((restaurant) => restaurant.id)).toEqual(['near']);
    const [request] = jest.mocked(FirebaseFirestore.getCollection).mock
      .calls[0];
    expect(request.reference).toBe('restaurants');
    expect(
      request.compositeFilter?.queryConstraints.map(
        (constraint) => 'fieldPath' in constraint && constraint.fieldPath,
      ),
    ).toEqual(['currentGeohash', 'currentGeohash']);
  });

  it('drops a vendor whose position is stale while its currentGeohash is still stored', async () => {
    const stale = vendor(
      'stale',
      { latitude: 48.138, longitude: 11.577 },
      {
        currentPosition: {
          latitude: 48.138,
          longitude: 11.577,
          mode: 'tracked',
          setAtTimestamp: NOW - 20 * 60_000,
          staleAtTimestamp: NOW - 5 * 60_000,
        },
      },
    );
    jest
      .mocked(FirebaseFirestore.getCollection)
      .mockResolvedValue({ snapshots: [stale] } as never);

    expect(await loadMobileVendorsNear(MARIENPLATZ, 2_000, NOW)).toEqual([]);
  });

  it('drops a restaurant that is not mobile or has its position cleared', async () => {
    const notMobile = vendor(
      'fixed',
      { latitude: 48.138, longitude: 11.577 },
      { mobile: false },
    );
    const cleared = vendor(
      'cleared',
      { latitude: 48.138, longitude: 11.577 },
      { currentPosition: undefined },
    );
    jest
      .mocked(FirebaseFirestore.getCollection)
      .mockResolvedValue({ snapshots: [notMobile, cleared] } as never);

    expect(await loadMobileVendorsNear(MARIENPLATZ, 2_000, NOW)).toEqual([]);
  });
});
