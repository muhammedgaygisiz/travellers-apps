import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { FirebaseFunctions } from '@capacitor-firebase/functions';
import { BiteTribeStoreService } from 'bite-tribe/store';
import { BiteTribeApiService } from 'bite-tribe/api';
import {
  RESTAURANT_COLLECTION,
  RestaurantsDataAccessService,
  TABLE_SESSIONS_LIMIT,
} from '../restaurants-data-access.service';

jest.mock('@capacitor-firebase/firestore');
jest.mock('@capacitor-firebase/functions', () => ({
  FirebaseFunctions: {
    callByName: jest.fn(),
  },
}));

jest.mock('bite-tribe/store', () => ({
  BiteTribeStoreService: class BiteTribeStoreService {},
}));

type FirestoreCollection = Awaited<
  ReturnType<typeof FirebaseFirestore.getCollection>
>;

/**
 * The reads and writes behind restaurant ownership, added with issue #1077.
 *
 * Kept in their own file rather than appended to the candidate suite: the two
 * halves of this service answer different questions, and the candidate suite
 * mocks `callByName` with a verification result.
 */
describe(`${RestaurantsDataAccessService.name} ownership`, () => {
  let service: RestaurantsDataAccessService;

  beforeEach(() => {
    jest.clearAllMocks();

    TestBed.configureTestingModule({
      providers: [
        RestaurantsDataAccessService,
        {
          provide: BiteTribeStoreService,
          useValue: {
            restaurantToCreate: signal(undefined),
            logout: jest.fn(),
            selectRestaurantToCreate: jest.fn(),
            saveNewRestaurant: jest.fn(),
          },
        },
        {
          provide: BiteTribeApiService,
          useValue: {
            searchPlaces: jest.fn(),
            getPlaceDetails: jest.fn(),
            saveRestaurantImage: jest.fn(),
          },
        },
      ],
    });

    service = TestBed.inject(RestaurantsDataAccessService);
  });

  /**
   * Every table session in BiteTribe, which is the operator's view of a thing
   * each restaurant also sees for itself (GitHub issue #1629, `RD-TS-44`).
   */
  describe('tableSessionsLoader', () => {
    // Assigned rather than spied on: the plugin is automocked, and the
    // automock carries the methods that existed when it was taken - which
    // does not include the collection-group read this loader uses.
    const getCollectionGroup = jest.fn();

    beforeEach(() => {
      (FirebaseFirestore as unknown as Record<string, jest.Mock>)[
        'getCollectionGroup'
      ] = getCollectionGroup;
    });

    it('reads the collection group, newest activity first and capped', async () => {
      getCollectionGroup.mockResolvedValue({
        snapshots: [
          {
            id: '8_table-12_guest-1',
            data: { restaurantId: 'restaurant-1', status: 'active' },
          },
        ],
      });

      const sessions = await service.tableSessionsLoader({} as never);

      expect(getCollectionGroup).toHaveBeenCalledWith(
        expect.objectContaining({
          reference: 'tableSessions',
          queryConstraints: [
            {
              type: 'orderBy',
              fieldPath: 'lastActiveAt',
              directionStr: 'desc',
            },
            { type: 'limit', limit: TABLE_SESSIONS_LIMIT },
          ],
        }),
      );
      expect(sessions).toEqual([
        {
          id: '8_table-12_guest-1',
          restaurantId: 'restaurant-1',
          status: 'active',
        },
      ]);
    });

    /** A read that answers nothing is an empty list rather than a failure. */
    it('reads no sessions as an empty list', async () => {
      getCollectionGroup.mockResolvedValue(undefined);

      await expect(service.tableSessionsLoader({} as never)).resolves.toEqual(
        [],
      );
    });

    /** A document the platform delivered without data is skipped, not mapped. */
    it('skips a snapshot carrying no data', async () => {
      getCollectionGroup.mockResolvedValue({
        snapshots: [{ id: 'empty', data: null }],
      });

      await expect(service.tableSessionsLoader({} as never)).resolves.toEqual(
        [],
      );
    });
  });

  describe('restaurantsLoader', () => {
    // Unowned restaurants are the ones an operator is usually looking for, so
    // the read is the whole collection rather than the assigned half of it.
    it('should load every restaurant with its ownership fields, sorted by name', async () => {
      jest.spyOn(FirebaseFirestore, 'getCollection').mockResolvedValue({
        snapshots: [
          { id: 'r2', data: { name: 'Pizza Palace' } },
          {
            id: 'r1',
            data: {
              name: 'Cafe Central',
              ownerUserIds: ['owner-1'],
              claimStatus: 'claimed',
            },
          },
        ],
      } as unknown as FirestoreCollection);

      const result = await service.restaurantsLoader({} as never);

      expect(FirebaseFirestore.getCollection).toHaveBeenCalledWith({
        reference: RESTAURANT_COLLECTION,
      });
      expect(result).toEqual([
        {
          id: 'r1',
          name: 'Cafe Central',
          ownerUserIds: ['owner-1'],
          claimStatus: 'claimed',
        },
        { id: 'r2', name: 'Pizza Palace' },
      ]);
    });

    it('should return an empty list when the snapshots are missing', async () => {
      jest
        .spyOn(FirebaseFirestore, 'getCollection')
        .mockResolvedValue({} as unknown as FirestoreCollection);

      expect(await service.restaurantsLoader({} as never)).toEqual([]);
    });
  });

  describe('assignRestaurantOwner', () => {
    it('should call the operator callable with the restaurant, the account and the reason', async () => {
      jest.mocked(FirebaseFunctions.callByName).mockResolvedValue({
        data: {
          restaurantId: 'r1',
          ownerUserId: 'owner-1',
          claimStatus: 'claimed',
          status: 'assigned',
        },
      });

      const result = await service.assignRestaurantOwner(
        'r1',
        'owner-1',
        'Verified on the phone.',
      );

      expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
        name: 'assignRestaurantOwner',
        data: {
          restaurantId: 'r1',
          ownerUserId: 'owner-1',
          reason: 'Verified on the phone.',
        },
      });
      expect(result.status).toBe('assigned');
    });
  });

  describe('revokeRestaurantOwner', () => {
    // Its own callable rather than an assignment with an empty owner, so the
    // log carries a reason for the removal and a reason for the next grant.
    it('should call the operator callable with the restaurant, the owner and the reason', async () => {
      jest.mocked(FirebaseFunctions.callByName).mockResolvedValue({
        data: {
          restaurantId: 'r1',
          previousOwnerUserId: 'owner-1',
          ownerUserIds: [],
          claimStatus: 'revoked',
        },
      });

      const result = await service.revokeRestaurantOwner(
        'r1',
        'owner-1',
        'Restaurant closed.',
      );

      expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
        name: 'revokeRestaurantOwner',
        data: {
          restaurantId: 'r1',
          ownerUserId: 'owner-1',
          reason: 'Restaurant closed.',
        },
      });
      expect(result.previousOwnerUserId).toBe('owner-1');
    });
  });

  /**
   * Staff, through the same callables the restaurant's own owner uses. The
   * operator is admitted by `RD-UR-6` rather than by ownership, which is what
   * makes this the way back for a restaurant that locked itself out
   * (issue #1537).
   */
  describe('restaurant staff', () => {
    it('reads the staff of one restaurant through the callable', async () => {
      jest.mocked(FirebaseFunctions.callByName).mockResolvedValue({
        data: {
          restaurantId: 'r1',
          staff: [{ uid: 'w1', email: 'waiter@example.com' }],
        },
      });

      const staff = await service.restaurantStaffLoader({
        params: { restaurantId: 'r1' },
      } as never);

      expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
        name: 'listRestaurantStaff',
        data: { restaurantId: 'r1' },
      });
      expect(staff).toHaveLength(1);
    });

    it('calls nothing until a restaurant is selected', async () => {
      const staff = await service.restaurantStaffLoader({
        params: { restaurantId: undefined },
      } as never);

      expect(staff).toEqual([]);
      expect(FirebaseFunctions.callByName).not.toHaveBeenCalled();
    });

    it('adds by email', async () => {
      jest.mocked(FirebaseFunctions.callByName).mockResolvedValue({
        data: {
          restaurantId: 'r1',
          uid: 'w1',
          roles: ['staff'],
          status: 'added',
        },
      });

      const result = await service.addRestaurantStaff(
        'r1',
        'waiter@example.com',
      );

      expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
        name: 'addRestaurantStaff',
        data: { restaurantId: 'r1', email: 'waiter@example.com' },
      });
      expect(result.status).toBe('added');
    });

    it('removes by uid', async () => {
      jest.mocked(FirebaseFunctions.callByName).mockResolvedValue({
        data: { restaurantId: 'r1', uid: 'w1', roles: [] },
      });

      await service.removeRestaurantStaff('r1', 'w1');

      expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
        name: 'removeRestaurantStaff',
        data: { restaurantId: 'r1', uid: 'w1' },
      });
    });
  });
});
