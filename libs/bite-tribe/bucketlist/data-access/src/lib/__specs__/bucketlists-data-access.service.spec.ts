import { BucketlistsDataAccessService } from '../bucketlists-data-access.service';
import { ErrorHandler, signal, type WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BiteTribeStoreService } from 'bite-tribe/store';
import { BiteTribeApiService } from 'bite-tribe/api';
import { of } from 'rxjs';

const createBucketListMock = vi.fn();
const navigateForwardMock = vi.fn();
const deleteBucketlistMock = vi.fn();
const updateBucketlistNameMock = vi.fn();
const removeBiteFromBucketlistMock = vi.fn();
const getDocumentMock = vi.hoisted(() => vi.fn());
const setDocumentMock = vi.hoisted(() => vi.fn());
const handleErrorMock = vi.fn();
const bitesByUserMock = vi.fn().mockResolvedValue([]);

vi.mock('@capacitor-firebase/firestore', () => ({
  FirebaseFirestore: {
    getDocument: (...args: unknown[]): unknown => getDocumentMock(...args),
    setDocument: (...args: unknown[]): unknown => setDocumentMock(...args),
  },
}));

const Mock = {
  sortedBucketlists: signal(undefined),
  selectedBucketlist: signal(undefined),
  bitesBySelectedBucketlist$: of([]),
  userId: signal('user-123'),
  createBucketList: createBucketListMock,
  navigateForward: navigateForwardMock,
  deleteBucketlist: deleteBucketlistMock,
  updateBucketlistName: updateBucketlistNameMock,
  removeBiteFromBucketlist: removeBiteFromBucketlistMock,
};

describe('BucketlistsDataAccessService', () => {
  let service: BucketlistsDataAccessService;

  beforeEach(() => {
    getDocumentMock.mockReset();
    setDocumentMock.mockReset();
    handleErrorMock.mockReset();

    TestBed.configureTestingModule({
      providers: [
        { provide: BiteTribeStoreService, useValue: Mock },
        {
          provide: BiteTribeApiService,
          useValue: { bitesByUser: bitesByUserMock },
        },
        { provide: ErrorHandler, useValue: { handleError: handleErrorMock } },
      ],
    }).compileComponents();

    service = TestBed.inject<BucketlistsDataAccessService>(
      BucketlistsDataAccessService,
    );
  });

  describe('triedSpots', () => {
    const maeManee = { latitude: 18.8073, longitude: 98.9835 };
    const lists = Mock.sortedBucketlists as WritableSignal<unknown>;

    afterEach(() => lists.set(undefined));

    it('counts the spots of each list the owner tried (issue #2500)', async () => {
      bitesByUserMock.mockResolvedValueOnce([
        { place: 'Khao Soi Mae Manee', position: maeManee },
      ]);
      lists.set([
        {
          id: 'chiang-mai',
          spots: [
            { name: 'Khao Soi Mae Manee', position: maeManee },
            { name: 'Mango Tango', position: maeManee },
          ],
        },
        { id: 'lisbon', biteIds: ['a'] },
      ]);

      await vi.waitFor(() => {
        TestBed.tick();
        expect(service.triedSpots()).toEqual({ 'chiang-mai': 1 });
      });
      expect(bitesByUserMock).toHaveBeenCalledWith('user-123');
    });

    it('reads no Bites while no list has spots', () => {
      bitesByUserMock.mockClear();
      lists.set([{ id: 'lisbon', biteIds: ['a'] }]);
      TestBed.tick();

      expect(service.triedSpots()).toEqual({});
      expect(bitesByUserMock).not.toHaveBeenCalled();
    });
  });

  describe('createAndSaveToBucketList', () => {
    it('should call createBucketList with correct value', () => {
      const bucketListName = 'New Bucket List';
      service.createAndSaveToBucketList(bucketListName);
      expect(createBucketListMock).toHaveBeenCalledWith(bucketListName);
    });
  });

  describe('deleteBucketlist', () => {
    it('should call deleteBucketlist with correct bucketlistId', () => {
      const bucketlistId = 'bucket-123';
      service.deleteBucketlist(bucketlistId);
      expect(deleteBucketlistMock).toHaveBeenCalledWith(bucketlistId);
    });
  });

  describe('updateBucketlistName', () => {
    it('should call updateBucketlistName with correct parameters', () => {
      const bucketlistId = 'bucket-123';
      const name = 'New Name';
      service.updateBucketlistName(bucketlistId, name);
      expect(updateBucketlistNameMock).toHaveBeenCalledWith(bucketlistId, name);
    });
  });

  describe('removeBiteFromBucketlist', () => {
    it('should call removeBiteFromBucketlist with correct parameters', () => {
      const params = { biteId: 'bite-123', bucketlistId: 'bucket-123' };
      service.removeBiteFromBucketlist(params);
      expect(removeBiteFromBucketlistMock).toHaveBeenCalledWith(params);
    });
  });

  describe('getOwnBiteTrailRating', () => {
    it('should return undefined when no rating exists', async () => {
      getDocumentMock.mockResolvedValue({ snapshot: { data: undefined } });

      const result = await service.getOwnBiteTrailRating('trail-1');

      expect(result).toBeUndefined();
      expect(getDocumentMock).toHaveBeenCalledWith({
        reference: 'biteTrails/trail-1/ratings/user-123',
      });
    });

    it('should return rating when document exists', async () => {
      getDocumentMock.mockResolvedValue({
        snapshot: { data: { rating: 5, review: 'Great!' } },
      });

      const result = await service.getOwnBiteTrailRating('trail-1');

      expect(result).toEqual({ rating: 5, review: 'Great!' });
    });
  });

  describe('createOwnBiteTrailRating', () => {
    it('should return false when rating already exists', async () => {
      getDocumentMock.mockResolvedValue({
        snapshot: { data: { rating: 4, review: 'Existing' } },
      });

      const result = await service.createOwnBiteTrailRating({
        biteTrailId: 'trail-1',
        rating: 5,
        review: 'Great!',
      });

      expect(result).toBe(false);
      expect(setDocumentMock).not.toHaveBeenCalled();
    });

    it('should create rating when no rating exists', async () => {
      getDocumentMock.mockResolvedValue({ snapshot: { data: undefined } });

      const result = await service.createOwnBiteTrailRating({
        biteTrailId: 'trail-1',
        rating: 5,
        review: 'Great!',
      });

      expect(result).toBe(true);
      expect(setDocumentMock).toHaveBeenCalledWith({
        reference: 'biteTrails/trail-1/ratings/user-123',
        data: expect.objectContaining({
          biteTrailId: 'trail-1',
          authorId: 'user-123',
          rating: 5,
          review: 'Great!',
        }),
      });
    });
  });
});
