import { TestBed } from '@angular/core/testing';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { AuthService } from 'ta-firestore';
import type { Trip } from 'model';
import { TripApiService } from '../trip-api.service';

const NOW = new Date('2026-11-28T12:00:00Z');

const trip: Trip = {
  id: 'trip-1',
  userId: 'owner',
  title: 'Southeast Asia',
  startDate: '2026-12-01',
  endDate: '2026-12-03',
  createdAt: '2026-11-01T00:00:00.000Z',
  createdAtTimestamp: 1793491200000,
};

describe(TripApiService.name, () => {
  let service: TripApiService;
  let user: { uid: string } | undefined;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    vi.clearAllMocks();
    user = { uid: 'owner' };

    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: { getUser: (): typeof user => user },
        },
      ],
    });

    service = TestBed.inject(TripApiService);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('loadMyTrips', () => {
    it("queries the signed-in user's trips only", async () => {
      vi.mocked(FirebaseFirestore.getCollection).mockResolvedValue({
        snapshots: [
          { id: 'trip-1', path: 'trips/trip-1', data: { title: 'A' } },
        ],
      } as never);

      const trips = await service.loadMyTrips();

      expect(FirebaseFirestore.getCollection).toHaveBeenCalledWith({
        reference: 'trips',
        compositeFilter: {
          type: 'and',
          queryConstraints: [
            { type: 'where', fieldPath: 'userId', opStr: '==', value: 'owner' },
          ],
        },
      });
      expect(trips).toEqual([{ id: 'trip-1', title: 'A' }]);
    });

    it('refuses without a signed-in user', async () => {
      user = undefined;

      await expect(service.loadMyTrips()).rejects.toThrow(
        'User not authenticated',
      );
      expect(FirebaseFirestore.getCollection).not.toHaveBeenCalled();
    });
  });

  describe('createTrip', () => {
    beforeEach(() => {
      vi.mocked(FirebaseFirestore.addDocument).mockResolvedValue({
        reference: { id: 'trip-1', path: 'trips/trip-1' },
      } as never);
      vi.mocked(FirebaseFirestore.getDocument).mockResolvedValue({
        snapshot: { id: 'trip-1', path: 'trips/trip-1', data: { title: 'A' } },
      } as never);
    });

    it('writes the trip with the signed-in user as owner', async () => {
      const created = await service.createTrip({
        title: '  Southeast Asia  ',
        startDate: '2026-12-01',
        endDate: '2026-12-03',
      });

      expect(FirebaseFirestore.addDocument).toHaveBeenCalledWith({
        reference: 'trips',
        data: {
          userId: 'owner',
          title: 'Southeast Asia',
          startDate: '2026-12-01',
          endDate: '2026-12-03',
          createdAt: NOW.toISOString(),
          createdAtTimestamp: NOW.getTime(),
        },
      });
      expect(created).toEqual({ id: 'trip-1', title: 'A' });
    });

    it('leaves the end date out of an ongoing trip', async () => {
      await service.createTrip({ title: 'Asia', startDate: '2026-12-01' });

      const { data } = vi.mocked(FirebaseFirestore.addDocument).mock
        .calls[0][0];
      expect(data).not.toHaveProperty('endDate');
      expect(data).not.toHaveProperty('bucketlistId');
    });

    it('links the plan in the same write (issue #2506)', async () => {
      await service.createTrip(
        { title: 'Bukhara', startDate: '2026-12-01' },
        'list-1',
      );

      const { data } = vi.mocked(FirebaseFirestore.addDocument).mock
        .calls[0][0];
      expect(data).toMatchObject({ title: 'Bukhara', bucketlistId: 'list-1' });
    });

    it('passes a failed write on to the caller', async () => {
      vi.mocked(FirebaseFirestore.addDocument).mockRejectedValue(
        new Error('permission-denied'),
      );

      await expect(
        service.createTrip({ title: 'Asia', startDate: '2026-12-01' }),
      ).rejects.toThrow('permission-denied');
    });
  });

  describe('updateTrip', () => {
    it('replaces the document, keeping owner and creation time', async () => {
      await service.updateTrip(trip, {
        title: 'Thailand',
        startDate: '2026-12-02',
      });

      expect(FirebaseFirestore.setDocument).toHaveBeenCalledWith({
        reference: 'trips/trip-1',
        data: {
          userId: 'owner',
          title: 'Thailand',
          startDate: '2026-12-02',
          createdAt: trip.createdAt,
          createdAtTimestamp: trip.createdAtTimestamp,
          updatedAt: NOW.toISOString(),
          updatedAtTimestamp: NOW.getTime(),
        },
      });
    });
  });

  describe('the plan (issue #2500)', () => {
    it('keeps the plan when the trip is edited', async () => {
      await service.updateTrip(
        { ...trip, bucketlistId: 'list-1' },
        { title: 'Thailand', startDate: '2026-12-02' },
      );

      expect(FirebaseFirestore.setDocument).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ bucketlistId: 'list-1' }),
        }),
      );
    });

    it('links a Bucket List, keeping every other field', async () => {
      const saved = await service.setTripPlan(trip, 'list-1');
      const { id, ...stored } = trip;

      expect(FirebaseFirestore.setDocument).toHaveBeenCalledWith({
        reference: 'trips/trip-1',
        data: {
          ...stored,
          bucketlistId: 'list-1',
          updatedAt: NOW.toISOString(),
          updatedAtTimestamp: NOW.getTime(),
        },
      });
      expect(saved).toEqual(
        expect.objectContaining({ id, bucketlistId: 'list-1' }),
      );
    });

    it('creates a list named after the trip and links it', async () => {
      vi.mocked(FirebaseFirestore.addDocument).mockResolvedValue({
        reference: { id: 'list-new', path: 'bucketlists/list-new' },
      } as never);

      const saved = await service.createTripPlan(trip);

      expect(FirebaseFirestore.addDocument).toHaveBeenCalledWith({
        reference: 'bucketlists',
        data: {
          userId: 'owner',
          name: 'Southeast Asia',
          biteIds: [],
          createdAt: NOW.toISOString(),
          createdAtTimestamp: NOW.getTime(),
        },
      });
      expect(saved.bucketlistId).toBe('list-new');
    });

    it('creates no list without a signed-in user', async () => {
      user = undefined;

      await expect(service.createTripPlan(trip)).rejects.toThrow();
      expect(FirebaseFirestore.addDocument).not.toHaveBeenCalled();
    });

    it('unlinks by leaving the field out, and writes no undefined', async () => {
      await service.setTripPlan({
        ...trip,
        endDate: undefined,
        bucketlistId: 'list-1',
      });

      const { data } = vi.mocked(FirebaseFirestore.setDocument).mock
        .calls[0][0] as { data: Record<string, unknown> };
      expect(data).not.toHaveProperty('bucketlistId');
      expect(data).not.toHaveProperty('endDate');
      expect(data).not.toHaveProperty('id');
    });
  });

  describe('deleteTrip', () => {
    it('deletes the trip document only', async () => {
      await service.deleteTrip('trip-1');

      expect(FirebaseFirestore.deleteDocument).toHaveBeenCalledTimes(1);
      expect(FirebaseFirestore.deleteDocument).toHaveBeenCalledWith({
        reference: 'trips/trip-1',
      });
    });
  });

  describe('loadTripBites', () => {
    beforeEach(() => {
      vi.mocked(FirebaseFirestore.getCollection).mockResolvedValue({
        snapshots: [
          { id: 'bite-1', path: 'bites/bite-1', data: { name: 'Pho' } },
        ],
      } as never);
    });

    it("queries the owner's Bites in the range, newest first", async () => {
      const bites = await service.loadTripBites(trip);

      expect(FirebaseFirestore.getCollection).toHaveBeenCalledWith({
        reference: 'bites',
        compositeFilter: {
          type: 'and',
          queryConstraints: [
            { type: 'where', fieldPath: 'userId', opStr: '==', value: 'owner' },
            {
              type: 'where',
              fieldPath: 'createdAtTimestamp',
              opStr: '>=',
              value: new Date(2026, 11, 1).getTime(),
            },
            {
              type: 'where',
              fieldPath: 'createdAtTimestamp',
              opStr: '<=',
              value: new Date(2026, 11, 4).getTime() - 1,
            },
          ],
        },
        queryConstraints: [
          {
            type: 'orderBy',
            fieldPath: 'createdAtTimestamp',
            directionStr: 'desc',
          },
        ],
      });
      expect(bites).toEqual([{ id: 'bite-1', name: 'Pho', likes: [] }]);
    });

    it('has no upper bound for an ongoing trip', async () => {
      await service.loadTripBites({ ...trip, endDate: undefined });

      const { compositeFilter } = vi.mocked(FirebaseFirestore.getCollection)
        .mock.calls[0][0];
      expect(compositeFilter?.queryConstraints).toHaveLength(2);
    });
  });
});
