import { requireRestaurantAuthority } from '../restaurant-authority';
import {
  listUnlinkedBitesForRestaurant,
  UNLINKED_BITES_LIMIT,
  UNLINKED_BITES_SCAN_LIMIT,
} from '../list-unlinked-bites-for-restaurant';

jest.mock('firebase-functions/https', () => ({
  HttpsError: class HttpsError extends Error {
    constructor(
      public code: string,
      message: string,
    ) {
      super(message);
    }
  },
}));

jest.mock('../../shared/callable-options', () => ({
  onAppCheck: jest.fn((handler) => handler),
}));

jest.mock('../restaurant-authority', () => ({
  ...jest.requireActual('../restaurant-authority'),
  requireRestaurantAuthority: jest.fn(async () => 'owner-1'),
}));

type Data = Record<string, unknown>;

/** Every stored document, by path. */
const docs = new Map<string, Data>();
/** How many Bite documents the queries returned, over all pages. */
let bitesRead = 0;

const snapshotOf = (
  path: string,
): {
  id: string;
  data: () => Data;
} => ({
  id: path.split('/').at(-1) as string,
  data: (): Data => docs.get(path) as Data,
});

const childrenOf = (collectionPath: string): string[] =>
  [...docs.keys()].filter(
    (path) =>
      path.startsWith(`${collectionPath}/`) &&
      !path.slice(collectionPath.length + 1).includes('/'),
  );

interface Query {
  field?: string;
  value?: unknown;
  descendingBy?: string;
  count?: number;
  afterId?: string;
}

const queryOf = (collectionPath: string, query: Query): unknown => ({
  where: (field: string, _op: string, value: unknown) =>
    queryOf(collectionPath, { ...query, field, value }),
  orderBy: (descendingBy: string) =>
    queryOf(collectionPath, { ...query, descendingBy }),
  select: () => queryOf(collectionPath, query),
  limit: (count: number) => queryOf(collectionPath, { ...query, count }),
  startAfter: (snapshot: { id: string }) =>
    queryOf(collectionPath, { ...query, afterId: snapshot.id }),
  get: async (): Promise<{ docs: unknown[]; size: number }> => {
    let paths = childrenOf(collectionPath);

    if (query.field) {
      paths = paths.filter(
        (path) => docs.get(path)?.[query.field as string] === query.value,
      );
    }

    if (query.descendingBy) {
      const key = query.descendingBy;

      // Firestore leaves out a document without the ordered field.
      paths = paths
        .filter((path) => typeof docs.get(path)?.[key] === 'number')
        .sort(
          (left, right) =>
            (docs.get(right)?.[key] as number) -
            (docs.get(left)?.[key] as number),
        );
    }

    if (query.afterId) {
      const index = paths.findIndex((path) =>
        path.endsWith(`/${query.afterId}`),
      );
      paths = paths.slice(index + 1);
    }

    if (query.count !== undefined) {
      paths = paths.slice(0, query.count);
    }

    if (collectionPath === 'bites') {
      bitesRead += paths.length;
    }

    const found = paths.map(snapshotOf);

    return { docs: found, size: found.length };
  },
});

const collectionOf = (collectionPath: string): unknown => ({
  ...(queryOf(collectionPath, {}) as object),
  doc: (id: string): unknown => {
    const path = `${collectionPath}/${id}`;

    return {
      get: async () => ({
        exists: docs.has(path),
        data: () => docs.get(path),
      }),
      collection: (name: string) => collectionOf(`${path}/${name}`),
    };
  },
});

jest.mock('firebase-admin/firestore', () => ({
  getFirestore: jest.fn(() => ({ collection: collectionOf })),
}));

const request = (data: unknown): never =>
  ({ auth: { uid: 'owner-1', token: { roles: ['business'] } }, data }) as never;

const codeOf = async (promise: Promise<unknown>): Promise<string> => {
  try {
    await promise;
  } catch (error) {
    return (error as { code: string }).code;
  }

  throw new Error('Expected the callable to reject, but it resolved.');
};

let nextTimestamp = 1_000;

const addBite = (id: string, bite: Data): void => {
  nextTimestamp += 1;
  docs.set(`bites/${id}`, {
    name: 'Banh mi',
    restaurantId: '',
    imageStatus: 'uploaded',
    userId: 'guest-1',
    createdAtTimestamp: nextTimestamp,
    ...bite,
  });
};

const listed = async (): Promise<string[]> => {
  const { bites } = await listUnlinkedBitesForRestaurant(
    request({ restaurantId: 'vendor-1' }),
  );

  return bites.map(({ id }) => id);
};

/**
 * The owner of a mobile vendor is offered the unlinked Bites that name it,
 * wherever they were eaten (GitHub issue #2346).
 */
describe('listUnlinkedBitesForRestaurant', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    docs.clear();
    bitesRead = 0;
    nextTimestamp = 1_000;
    docs.set('restaurants/vendor-1', {
      name: 'Bánh Mì Bike',
      mobile: true,
      ownerUserIds: ['owner-1'],
    });
  });

  it('offers the unlinked Bites named like the vendor, newest first', async () => {
    addBite('older', { place: 'Banh Mi Bike', city: 'Hanoi' });
    addBite('elsewhere', { place: 'banh mi bike!', city: 'Hue' });
    addBite('other-place', { place: 'Pho 24' });

    expect(await listed()).toEqual(['elsewhere', 'older']);
  });

  it('returns what the card shows, and nothing it was not given', async () => {
    addBite('bite-1', {
      place: 'Banh Mi Bike',
      name: 'Pork banh mi',
      imagePath: 'https://example.test/bite-1.jpg',
      rating: 4,
      city: 'Hanoi',
      country: 'Vietnam',
      createdAt: '2026-11-30T10:00:00.000Z',
    });

    const { bites } = await listUnlinkedBitesForRestaurant(
      request({ restaurantId: 'vendor-1' }),
    );

    expect(bites).toEqual([
      {
        id: 'bite-1',
        name: 'Pork banh mi',
        place: 'Banh Mi Bike',
        userId: 'guest-1',
        imagePath: 'https://example.test/bite-1.jpg',
        rating: 4,
        city: 'Hanoi',
        country: 'Vietnam',
        createdAt: '2026-11-30T10:00:00.000Z',
        createdAtTimestamp: 1_001,
      },
    ]);
  });

  it('leaves out a Bite linked to any restaurant', async () => {
    addBite('linked-here', { place: 'Banh Mi Bike', restaurantId: 'vendor-1' });
    addBite('linked-elsewhere', {
      place: 'Banh Mi Bike',
      restaurantId: 'restaurant-2',
    });

    expect(await listed()).toEqual([]);
  });

  it('leaves out a Bite hidden from guests', async () => {
    addBite('pending-photo', { place: 'Banh Mi Bike', imageStatus: 'pending' });
    addBite('refused-photo', { place: 'Banh Mi Bike', imageStatus: 'refused' });

    expect(await listed()).toEqual([]);
  });

  it('leaves out a Bite the owner dismissed', async () => {
    addBite('dismissed', { place: 'Banh Mi Bike' });
    addBite('kept', { place: 'Banh Mi Bike' });
    docs.set('restaurants/vendor-1/dismissedBiteLinks/dismissed', {
      biteId: 'dismissed',
    });

    expect(await listed()).toEqual(['kept']);
  });

  it(`offers at most ${UNLINKED_BITES_LIMIT} Bites`, async () => {
    for (let index = 0; index < UNLINKED_BITES_LIMIT + 5; index += 1) {
      addBite(`bite-${index}`, { place: 'Banh Mi Bike' });
    }

    const ids = await listed();

    expect(ids).toHaveLength(UNLINKED_BITES_LIMIT);
    expect(ids[0]).toBe(`bite-${UNLINKED_BITES_LIMIT + 4}`);
  });

  it('reads on across pages until it finds the vendor', async () => {
    addBite('match', { place: 'Banh Mi Bike' });

    for (let index = 0; index < 700; index += 1) {
      addBite(`noise-${index}`, { place: 'Pho 24' });
    }

    expect(await listed()).toEqual(['match']);
    expect(bitesRead).toBe(701);
  });

  it(`looks through no more than the newest ${UNLINKED_BITES_SCAN_LIMIT} unlinked Bites`, async () => {
    addBite('too-old', { place: 'Banh Mi Bike' });

    for (let index = 0; index < UNLINKED_BITES_SCAN_LIMIT; index += 1) {
      addBite(`noise-${index}`, { place: 'Pho 24' });
    }

    expect(await listed()).toEqual([]);
    expect(bitesRead).toBe(UNLINKED_BITES_SCAN_LIMIT);
  });

  it('refuses a restaurant that is not mobile', async () => {
    docs.set('restaurants/vendor-1', {
      ...docs.get('restaurants/vendor-1'),
      mobile: false,
    });

    expect(
      await codeOf(
        listUnlinkedBitesForRestaurant(request({ restaurantId: 'vendor-1' })),
      ),
    ).toBe('invalid-argument');
  });

  it('refuses a caller who does not hold the restaurant', async () => {
    jest
      .mocked(requireRestaurantAuthority)
      .mockRejectedValueOnce(
        Object.assign(new Error('not yours'), { code: 'permission-denied' }),
      );

    expect(
      await codeOf(
        listUnlinkedBitesForRestaurant(request({ restaurantId: 'vendor-1' })),
      ),
    ).toBe('permission-denied');
  });

  it('asks for a restaurantId', async () => {
    expect(await codeOf(listUnlinkedBitesForRestaurant(request({})))).toBe(
      'invalid-argument',
    );
    expect(requireRestaurantAuthority).not.toHaveBeenCalled();
  });
});
