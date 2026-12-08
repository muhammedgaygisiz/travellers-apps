import { logOperatorAction } from '../../shared/operator-log';
import { dismissUnlinkedBite } from '../dismiss-unlinked-bite';
import { requireRestaurantAuthority } from '../restaurant-authority';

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

jest.mock('../../shared/operator-log', () => ({
  logOperatorAction: jest.fn(),
}));

jest.mock('../restaurant-authority', () => ({
  ...jest.requireActual('../restaurant-authority'),
  requireRestaurantAuthority: jest.fn(async () => 'owner-1'),
}));

type Data = Record<string, unknown>;

const docs = new Map<string, Data>();
const setMock = jest.fn();

const docOf = (path: string): unknown => ({
  get: async () => ({ exists: docs.has(path), data: () => docs.get(path) }),
  set: (data: Data) => setMock(path, data),
  collection: (name: string) => ({
    doc: (id: string) => docOf(`${path}/${name}/${id}`),
  }),
});

jest.mock('firebase-admin/firestore', () => ({
  getFirestore: jest.fn(() => ({
    collection: (name: string): { doc: (id: string) => unknown } => ({
      doc: (id: string): unknown => docOf(`${name}/${id}`),
    }),
  })),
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

const DISMISS = { biteId: 'bite-1', restaurantId: 'vendor-1' };

/**
 * "Not ours" on a Bite named like a mobile vendor (GitHub issue #2346): the
 * restaurant remembers it, and the Bite stays as it is.
 */
describe('dismissUnlinkedBite', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    docs.clear();
    docs.set('bites/bite-1', { place: 'Banh Mi Bike', restaurantId: '' });
    docs.set('restaurants/vendor-1', {
      name: 'Banh Mi Bike',
      mobile: true,
      ownerUserIds: ['owner-1'],
    });
  });

  it('records the dismissal under the restaurant, and touches no Bite', async () => {
    await expect(dismissUnlinkedBite(request(DISMISS))).resolves.toEqual(
      DISMISS,
    );

    expect(setMock).toHaveBeenCalledTimes(1);
    expect(setMock).toHaveBeenCalledWith(
      'restaurants/vendor-1/dismissedBiteLinks/bite-1',
      expect.objectContaining({
        biteId: 'bite-1',
        dismissedByUserId: 'owner-1',
        dismissedAt: expect.any(String),
        dismissedAtTimestamp: expect.any(Number),
      }),
    );
  });

  it('logs who dismissed which Bite', async () => {
    await dismissUnlinkedBite(request(DISMISS));

    expect(logOperatorAction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'dismissUnlinkedBite',
        targetType: 'bite',
        targetId: 'bite-1',
        outcome: 'succeeded',
        details: { restaurantId: 'vendor-1' },
      }),
    );
  });

  it('refuses a deleted Bite', async () => {
    docs.delete('bites/bite-1');

    expect(await codeOf(dismissUnlinkedBite(request(DISMISS)))).toBe(
      'not-found',
    );
    expect(setMock).not.toHaveBeenCalled();
  });

  it('refuses a restaurant that is not mobile', async () => {
    docs.set('restaurants/vendor-1', { name: 'Banh Mi Bike' });

    expect(await codeOf(dismissUnlinkedBite(request(DISMISS)))).toBe(
      'invalid-argument',
    );
    expect(setMock).not.toHaveBeenCalled();
  });

  it('refuses a caller who does not hold the restaurant', async () => {
    jest
      .mocked(requireRestaurantAuthority)
      .mockRejectedValueOnce(
        Object.assign(new Error('not yours'), { code: 'permission-denied' }),
      );

    expect(await codeOf(dismissUnlinkedBite(request(DISMISS)))).toBe(
      'permission-denied',
    );
    expect(setMock).not.toHaveBeenCalled();
  });

  it.each([{ biteId: 'bite-1' }, { restaurantId: 'vendor-1' }])(
    'asks for both ids, given %p',
    async (data) => {
      expect(await codeOf(dismissUnlinkedBite(request(data)))).toBe(
        'invalid-argument',
      );
    },
  );
});
