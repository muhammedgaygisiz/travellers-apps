import { TestBed } from '@angular/core/testing';
import {
  BITE_COLLECTION,
  CreateBiteTrailDataAccessService,
  USERS_COLLECTION,
} from '../create-bite-trail-data-access.service';
import { BiteTribeStoreService } from 'bite-tribe/store';
import { ResourceLoaderParams, signal } from '@angular/core';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { Bite, BiteTrail, PublicUser } from 'model';
import {
  awaitFolderPhotoVerdict,
  BiteTribeApiService,
  TripApiService,
} from 'bite-tribe/api';
import { of } from 'rxjs';

jest.mock('@capacitor-firebase/firestore');
jest.mock('bite-tribe/api');

const createLoaderParams = (
  userId?: string,
): ResourceLoaderParams<{ userId: string | undefined }> => ({
  params: { userId },
  abortSignal: new AbortController().signal,
  previous: { status: 'idle' },
});

const snapshotMetadata = {
  fromCache: false,
  hasPendingWrites: false,
};

describe('CreateBiteTrailDataAccessService', () => {
  let service: CreateBiteTrailDataAccessService;
  let apiMock: jest.Mocked<BiteTribeApiService>;
  let tripApiMock: { loadMyTrips: jest.Mock; loadTripBites: jest.Mock };

  beforeEach(() => {
    apiMock = {
      createBiteTrail: jest.fn().mockResolvedValue(undefined),
      updateBiteTrail: jest.fn().mockResolvedValue(undefined),
      uploadBiteTrailPhoto: jest.fn().mockResolvedValue(undefined),
      biteTrailPhotoVerdict$: jest.fn(),
    } as unknown as jest.Mocked<BiteTribeApiService>;

    tripApiMock = { loadMyTrips: jest.fn(), loadTripBites: jest.fn() };

    TestBed.configureTestingModule({
      providers: [
        CreateBiteTrailDataAccessService,
        {
          provide: BiteTribeStoreService,
          useValue: {
            user: signal<{ uid: string } | undefined>(undefined),
          },
        },
        {
          provide: BiteTribeApiService,
          useValue: apiMock,
        },
        { provide: TripApiService, useValue: tripApiMock },
      ],
    });

    service = TestBed.inject(CreateBiteTrailDataAccessService);
  });

  describe('tripsLoader (issue #2396)', () => {
    it('lists trips with Bites, newest first, each with its Bites oldest first', async () => {
      tripApiMock.loadMyTrips.mockResolvedValue([
        { id: 'old', title: 'Italy', startDate: '2026-04-03' },
        { id: 'empty', title: 'Japan', startDate: '2027-03-01' },
        { id: 'new', title: 'Vietnam', startDate: '2026-11-02' },
      ]);
      tripApiMock.loadTripBites.mockImplementation(
        async (trip: { id: string }) =>
          trip.id === 'empty'
            ? []
            : [{ id: `${trip.id}-late` }, { id: `${trip.id}-early` }],
      );

      const trips = await service.tripsLoader({
        params: { userId: 'me' },
      } as never);

      expect(trips).toEqual([
        {
          id: 'new',
          title: 'Vietnam',
          startDate: '2026-11-02',
          biteIds: ['new-early', 'new-late'],
        },
        {
          id: 'old',
          title: 'Italy',
          startDate: '2026-04-03',
          biteIds: ['old-early', 'old-late'],
        },
      ]);
    });

    it('reads nothing signed out', async () => {
      await expect(
        service.tripsLoader({ params: { userId: undefined } } as never),
      ).resolves.toEqual([]);
      expect(tripApiMock.loadMyTrips).not.toHaveBeenCalled();
    });
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('ownerLoader', () => {
    it('should return undefined when no user id is provided', async () => {
      const result = await service.ownerLoader(createLoaderParams());
      expect(result).toBeUndefined();
    });

    it('should return undefined when the document has no data', async () => {
      jest.spyOn(FirebaseFirestore, 'getDocument').mockResolvedValue({
        snapshot: {
          id: 'user-1',
          path: `${USERS_COLLECTION}/user-1`,
          data: null,
          metadata: snapshotMetadata,
        },
      });

      const result = await service.ownerLoader(createLoaderParams('user-1'));

      expect(result).toBeUndefined();
    });

    it('should load the owner document for the given user id', async () => {
      const getDocumentSpy = jest
        .spyOn(FirebaseFirestore, 'getDocument')
        .mockResolvedValue({
          snapshot: {
            id: 'user-1',
            path: `${USERS_COLLECTION}/user-1`,
            data: { displayName: 'Mo', photoUrl: 'photo.jpg' },
            metadata: snapshotMetadata,
          },
        });

      const result = await service.ownerLoader(createLoaderParams('user-1'));

      expect(getDocumentSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          reference: `${USERS_COLLECTION}/user-1`,
        }),
      );
      expect((result as PublicUser).displayName).toBe('Mo');
      expect((result as PublicUser).userId).toBe('user-1');
    });
  });

  describe('bitesLoader', () => {
    it('should return an empty list when no user id is provided', async () => {
      const result = await service.bitesLoader(createLoaderParams());
      expect(result).toEqual([]);
    });

    it('should query the Bites owned by the given user', async () => {
      const getCollectionSpy = jest
        .spyOn(FirebaseFirestore, 'getCollection')
        .mockResolvedValue({
          snapshots: [{ id: 'bite-1', data: { name: 'Pasta' } }],
        } as unknown as Awaited<
          ReturnType<typeof FirebaseFirestore.getCollection>
        >);

      const result = await service.bitesLoader(createLoaderParams('user-1'));

      expect(getCollectionSpy).toHaveBeenCalledWith({
        reference: BITE_COLLECTION,
        compositeFilter: {
          type: 'and',
          queryConstraints: [
            {
              type: 'where',
              fieldPath: 'userId',
              opStr: '==',
              value: 'user-1',
            },
          ],
        },
      });
      expect(result).toEqual([{ id: 'bite-1', name: 'Pasta' } as Bite]);
    });

    it('should return an empty list when there are no snapshots', async () => {
      jest
        .spyOn(FirebaseFirestore, 'getCollection')
        .mockResolvedValue(
          {} as unknown as Awaited<
            ReturnType<typeof FirebaseFirestore.getCollection>
          >,
        );

      const result = await service.bitesLoader(createLoaderParams('user-1'));

      expect(result).toEqual([]);
    });
  });

  describe('createBiteTrail', () => {
    const trailData: Omit<
      BiteTrail,
      | 'id'
      | 'createdAt'
      | 'createdAtTimestamp'
      | 'updatedAt'
      | 'updatedAtTimestamp'
    > = {
      ownerId: 'user-1',
      ownerName: 'Mo',
      ownerImagePath: 'photo.jpg',
      name: 'My Trail',
      biteIds: ['bite-1', 'bite-2'],
      imagePath: '',
      location: 'Berlin',
      description: 'A trail',
      price: 0,
      currency: 'EUR',
    };

    const signIn = (
      user:
        { uid: string; displayName?: string; photoUrl?: string } | undefined,
    ): void =>
      (
        TestBed.inject(BiteTribeStoreService) as unknown as {
          user: { set: (value: unknown) => void };
        }
      ).user.set(user);

    beforeEach(() => signIn({ uid: 'user-1' }));

    it('should delegate to BiteTribeApiService.createBiteTrail', async () => {
      await service.createBiteTrail(trailData);

      expect(apiMock.createBiteTrail).toHaveBeenCalledWith(trailData);
    });

    // Issue #2330: an account without a `/users` document used to write an
    // empty owner, which the rules refuse.
    it('owns the trail by the signed-in account, whatever the form says', async () => {
      signIn({ uid: 'signed-in', displayName: 'Ana', photoUrl: 'ana.jpg' });

      await service.createBiteTrail({
        ...trailData,
        ownerId: '',
        ownerName: '',
        ownerImagePath: '',
      });

      expect(apiMock.createBiteTrail).toHaveBeenCalledWith(
        expect.objectContaining({
          ownerId: 'signed-in',
          ownerName: 'Ana',
          ownerImagePath: 'ana.jpg',
        }),
      );
    });

    it('keeps the profile’s name and photo over the sign-in’s', async () => {
      signIn({ uid: 'user-1', displayName: 'Other', photoUrl: 'other.jpg' });

      await service.createBiteTrail(trailData);

      expect(apiMock.createBiteTrail).toHaveBeenCalledWith(
        expect.objectContaining({
          ownerName: 'Mo',
          ownerImagePath: 'photo.jpg',
        }),
      );
    });

    it('creates nothing without a signed-in account', async () => {
      signIn(undefined);

      await expect(service.createBiteTrail(trailData)).rejects.toThrow();
      expect(apiMock.createBiteTrail).not.toHaveBeenCalled();
    });

    it('should return a promise', async () => {
      const result = service.createBiteTrail(trailData);

      expect(result).toBeInstanceOf(Promise);
      await expect(result).resolves.toBeUndefined();
    });

    // GitHub issue #2141: only the image check publishes the photo.
    it('waits for the image check on a trail with a photo', async () => {
      const verdict$ = of({ imageStatus: 'refused' as const });
      apiMock.createBiteTrail.mockResolvedValue('trail-1');
      (
        apiMock as unknown as { biteTrailPhotoVerdict$: jest.Mock }
      ).biteTrailPhotoVerdict$ = jest.fn(() => verdict$);
      jest
        .mocked(awaitFolderPhotoVerdict)
        .mockResolvedValue({ imageStatus: 'refused' });

      const result = await service.createBiteTrail({
        ...trailData,
        image: 'data:image/png;base64,abc',
      });

      expect(awaitFolderPhotoVerdict).toHaveBeenCalledWith(verdict$);
      expect(result).toEqual({ imageStatus: 'refused' });
    });
  });

  describe('editedTrailLoader (issue #2372)', () => {
    const params = (
      userId?: string,
      biteTrailId?: string,
    ): ResourceLoaderParams<{
      userId: string | undefined;
      biteTrailId: string | undefined;
    }> => ({
      params: { userId, biteTrailId },
      abortSignal: new AbortController().signal,
      previous: { status: 'idle' },
    });

    const stored = (data: Record<string, unknown> | null): void => {
      jest.mocked(FirebaseFirestore.getDocument).mockResolvedValue({
        snapshot: {
          id: 'trail-1',
          path: 'biteTrails/trail-1',
          data,
          metadata: snapshotMetadata,
        },
      } as never);
    };

    it('reads nothing without a trail or a signed-in account', async () => {
      jest.mocked(FirebaseFirestore.getDocument).mockClear();

      await expect(
        service.editedTrailLoader(params('user-1')),
      ).resolves.toBeUndefined();
      await expect(
        service.editedTrailLoader(params(undefined, 'trail-1')),
      ).resolves.toBeUndefined();
      expect(FirebaseFirestore.getDocument).not.toHaveBeenCalled();
    });

    it('loads the signed-in account’s own trail', async () => {
      stored({ ownerId: 'user-1', name: 'Munich Trail' });

      await expect(
        service.editedTrailLoader(params('user-1', 'trail-1')),
      ).resolves.toEqual({
        id: 'trail-1',
        ownerId: 'user-1',
        name: 'Munich Trail',
      });
      expect(FirebaseFirestore.getDocument).toHaveBeenCalledWith({
        reference: 'biteTrails/trail-1',
      });
    });

    it('loads no trail of another account, and none that is gone', async () => {
      stored({ ownerId: 'someone-else', name: 'Their Trail' });
      await expect(
        service.editedTrailLoader(params('user-1', 'trail-1')),
      ).resolves.toBeUndefined();

      stored(null);
      await expect(
        service.editedTrailLoader(params('user-1', 'trail-1')),
      ).resolves.toBeUndefined();
    });
  });

  describe('updateBiteTrail (issue #2372)', () => {
    const edit = {
      name: 'Renamed',
      description: '',
      location: '',
      price: 0,
      currency: 'EUR',
      biteIds: ['bite-1'],
    };
    const api = (): {
      updateBiteTrail: jest.Mock;
      uploadBiteTrailPhoto: jest.Mock;
      biteTrailPhotoVerdict$: jest.Mock;
    } => apiMock as never;

    it('saves an edit without a photo and waits for nothing', async () => {
      await expect(
        service.updateBiteTrail('trail-1', edit, undefined),
      ).resolves.toBeUndefined();

      expect(api().updateBiteTrail).toHaveBeenCalledWith('trail-1', edit, {
        withPhoto: false,
      });
      expect(api().uploadBiteTrailPhoto).not.toHaveBeenCalled();
    });

    it('marks the trail pending, listens, then uploads the new photo', async () => {
      const order: string[] = [];
      const verdict$ = of({ imageStatus: 'uploaded' as const, imagePath: 'x' });
      api().updateBiteTrail.mockImplementation(async () => {
        order.push('update');
      });
      api().biteTrailPhotoVerdict$.mockImplementation(() => {
        order.push('listen');
        return verdict$;
      });
      api().uploadBiteTrailPhoto.mockImplementation(async () => {
        order.push('upload');
      });
      jest
        .mocked(awaitFolderPhotoVerdict)
        .mockResolvedValue({ imageStatus: 'uploaded', imagePath: 'x' });

      const result = await service.updateBiteTrail('trail-1', edit, 'photo');

      expect(order).toEqual(['update', 'listen', 'upload']);
      expect(api().updateBiteTrail).toHaveBeenCalledWith('trail-1', edit, {
        withPhoto: true,
      });
      expect(api().biteTrailPhotoVerdict$).toHaveBeenCalledWith('trail-1', {
        afterPending: true,
      });
      expect(api().uploadBiteTrailPhoto).toHaveBeenCalledWith(
        'trail-1',
        'photo',
      );
      expect(awaitFolderPhotoVerdict).toHaveBeenCalledWith(verdict$);
      expect(result).toEqual({ imageStatus: 'uploaded', imagePath: 'x' });
    });
  });
});
