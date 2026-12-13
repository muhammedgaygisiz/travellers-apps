import { logOperatorAction } from '../../shared/operator-log';
import { linkBiteToRestaurant } from '../link-bite-to-restaurant';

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

jest.mock('firebase-functions', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

jest.mock('../../shared/callable-options', () => ({
  onAppCheck: jest.fn((handler) => handler),
}));

jest.mock('../../shared/operator-log', () => ({
  logOperatorAction: jest.fn(),
}));

type Data = Record<string, unknown>;

interface Ref {
  path: string;
  id: string;
}

/** Every stored document, by path. */
const docs = new Map<string, Data>();
const updateMock = jest.fn();
const deleteMock = jest.fn();

const refOf = (path: string): Ref => ({
  path,
  id: path.split('/').at(-1) as string,
});

const snapshotOf = (
  ref: Ref,
): {
  ref: Ref;
  id: string;
  exists: boolean;
  data: () => Data | undefined;
  get: (field: string) => unknown;
} => ({
  ref,
  id: ref.id,
  exists: docs.has(ref.path),
  data: (): Data | undefined => docs.get(ref.path),
  get: (field: string): unknown => docs.get(ref.path)?.[field],
});

const collectionOf = (name: string): unknown => ({
  doc: (id: string) => refOf(`${name}/${id}`),
  where: (field: string, _op: 'array-contains', value: unknown) => ({
    query: { name, field, value },
  }),
});

const transaction = {
  get: jest.fn(
    async (
      target: Ref | { query: { name: string; field: string; value: unknown } },
    ) => {
      if ('path' in target) {
        return snapshotOf(target);
      }

      const { name, field, value } = target.query;
      const matching = [...docs.keys()]
        .filter(
          (path) =>
            path.startsWith(`${name}/`) &&
            ((docs.get(path)?.[field] as unknown[] | undefined) ?? []).includes(
              value,
            ),
        )
        .map((path) => snapshotOf(refOf(path)));

      return { docs: matching };
    },
  ),
  getAll: jest.fn(async (...refs: Ref[]) => refs.map(snapshotOf)),
  update: updateMock,
  delete: deleteMock,
};

jest.mock('firebase-admin/firestore', () => ({
  getFirestore: jest.fn(() => ({
    collection: collectionOf,
    runTransaction: jest.fn((handler) => handler(transaction)),
  })),
}));

const request = (
  data: unknown,
  { uid = 'owner-1', roles = ['business'] as unknown } = {},
): never => ({ auth: { uid, token: { roles } }, data }) as never;

const codeOf = async (promise: Promise<unknown>): Promise<string> => {
  try {
    await promise;
  } catch (error) {
    return (error as { code: string }).code;
  }

  throw new Error('Expected the callable to reject, but it resolved.');
};

const LINK = { biteId: 'bite-1', restaurantId: 'vendor-1' };

const position = { latitude: 21.03, longitude: 105.85 };

/**
 * The owner of a mobile vendor links a guest's earlier Bite to it (GitHub
 * issue #2346). The Bite rules stay closed to owners, so the refusals here are
 * the only check there is.
 */
describe('linkBiteToRestaurant', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    docs.clear();
    docs.set('bites/bite-1', {
      name: 'Pork banh mi',
      place: 'Banh Mi Bike',
      restaurantId: '',
      userId: 'guest-1',
      rating: 5,
      position,
    });
    docs.set('restaurants/vendor-1', {
      name: 'Banh Mi Bike',
      mobile: true,
      ownerUserIds: ['owner-1'],
    });
  });

  it('sets the Bite’s restaurantId and nothing else on it', async () => {
    await expect(linkBiteToRestaurant(request(LINK))).resolves.toEqual({
      ...LINK,
      candidateIds: [],
    });

    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(updateMock).toHaveBeenCalledWith(refOf('bites/bite-1'), {
      restaurantId: 'vendor-1',
    });
  });

  it('links a Bite whose restaurantId was never written', async () => {
    const { restaurantId: _dropped, ...bite } = docs.get(
      'bites/bite-1',
    ) as Data;
    docs.set('bites/bite-1', bite);

    await linkBiteToRestaurant(request(LINK));

    expect(updateMock).toHaveBeenCalledWith(refOf('bites/bite-1'), {
      restaurantId: 'vendor-1',
    });
  });

  it('logs who linked which Bite', async () => {
    await linkBiteToRestaurant(request(LINK));

    expect(logOperatorAction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'linkBiteToRestaurant',
        targetType: 'bite',
        targetId: 'bite-1',
        outcome: 'succeeded',
      }),
    );
  });

  it('takes the Bite out of its pending candidate and works its evidence out again', async () => {
    docs.set('bites/bite-2', {
      place: 'Banh Mi Bike',
      rating: 3,
      position,
      imagePath: 'bites/bite-2.jpg',
    });
    docs.set('restaurantCandidates/candidate-1', {
      name: 'Banh Mi Bike',
      status: 'pending',
      position,
      biteIds: ['bite-1', 'bite-2'],
      evidence: {
        biteCount: 2,
        placeNames: { 'Banh Mi Bike': 2 },
        averageRating: 4,
      },
    });

    await expect(linkBiteToRestaurant(request(LINK))).resolves.toEqual({
      ...LINK,
      candidateIds: ['candidate-1'],
    });

    expect(updateMock).toHaveBeenCalledWith(
      refOf('restaurantCandidates/candidate-1'),
      expect.objectContaining({
        biteIds: ['bite-2'],
        evidence: {
          biteCount: 1,
          placeNames: { 'Banh Mi Bike': 1 },
          averageRating: 3,
          imagePaths: ['bites/bite-2.jpg'],
        },
      }),
    );
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it('deletes a pending candidate the Bite leaves empty', async () => {
    docs.set('restaurantCandidates/candidate-1', {
      name: 'Banh Mi Bike',
      status: 'pending',
      position,
      biteIds: ['bite-1'],
      evidence: { biteCount: 1, placeNames: { 'Banh Mi Bike': 1 } },
    });

    await linkBiteToRestaurant(request(LINK));

    expect(deleteMock).toHaveBeenCalledWith(
      refOf('restaurantCandidates/candidate-1'),
    );
  });

  it('leaves a decided candidate as it was decided', async () => {
    docs.set('restaurantCandidates/candidate-1', {
      name: 'Banh Mi Bike',
      status: 'dismissed',
      position,
      biteIds: ['bite-1'],
      evidence: { biteCount: 1, placeNames: { 'Banh Mi Bike': 1 } },
    });

    await expect(linkBiteToRestaurant(request(LINK))).resolves.toEqual({
      ...LINK,
      candidateIds: [],
    });
    expect(deleteMock).not.toHaveBeenCalled();
    expect(updateMock).toHaveBeenCalledTimes(1);
  });

  it('lets an operator link for the owner', async () => {
    await expect(
      linkBiteToRestaurant(
        request(LINK, { uid: 'operator-1', roles: ['admin'] }),
      ),
    ).resolves.toEqual(expect.objectContaining(LINK));
  });

  it('refuses a Bite linked to a restaurant already', async () => {
    docs.set('bites/bite-1', {
      ...docs.get('bites/bite-1'),
      restaurantId: 'restaurant-2',
    });

    expect(await codeOf(linkBiteToRestaurant(request(LINK)))).toBe(
      'failed-precondition',
    );
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('refuses a deleted Bite', async () => {
    docs.delete('bites/bite-1');

    expect(await codeOf(linkBiteToRestaurant(request(LINK)))).toBe('not-found');
  });

  it('refuses a restaurant that is gone', async () => {
    docs.delete('restaurants/vendor-1');

    expect(await codeOf(linkBiteToRestaurant(request(LINK)))).toBe('not-found');
  });

  it('refuses an account that does not hold the restaurant', async () => {
    expect(
      await codeOf(linkBiteToRestaurant(request(LINK, { uid: 'owner-2' }))),
    ).toBe('permission-denied');
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('refuses a restaurant that is not mobile', async () => {
    docs.set('restaurants/vendor-1', {
      ...docs.get('restaurants/vendor-1'),
      mobile: false,
    });

    expect(await codeOf(linkBiteToRestaurant(request(LINK)))).toBe(
      'invalid-argument',
    );
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('refuses an account without the business or admin role', async () => {
    expect(
      await codeOf(linkBiteToRestaurant(request(LINK, { roles: [] }))),
    ).toBe('permission-denied');
  });

  it.each([{ biteId: 'bite-1' }, { restaurantId: 'vendor-1' }])(
    'asks for both ids, given %p',
    async (data) => {
      expect(await codeOf(linkBiteToRestaurant(request(data)))).toBe(
        'invalid-argument',
      );
    },
  );
});
