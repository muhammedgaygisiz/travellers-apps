import { BiteApiService } from '../bite-api.service';
import { TestBed } from '@angular/core/testing';
import { AuthService } from 'ta-firestore';
import { of } from 'rxjs';
import { loadBitesByLocation } from '../utils/load-bites-by-location';
import { loadBitesByUser } from '../utils/load-bites-by-user';
import { hasBitesByUser } from '../utils/has-bites-by-user';
import { createBite } from '../utils/create-bite';
import { loadBiteById } from '../utils/load-bite-by-id';
import { Bite, Bucketlist } from 'model';
import { saveEditedBite } from '../utils/save-edited-bite';
import { deleteFileInFirebaseStorage } from '../utils/delete-file-in-firebasestorage';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { ErrorHandler } from '@angular/core';
import { loadBitesByBucketlist } from '../utils/load-bites-by-bucketlist';
import { loadTimelineBites } from '../utils/load-timeline-bites';
import { BITE_COLLECTION } from '../../utils/constants';
import { uploadBase64ToFirebaseStorage } from '../../utils/upload-base64-to-firebase-storage';
import {
  loadBitePhotoPosition,
  saveBitePhotoPosition,
} from '../utils/bite-photo-position';

jest.mock('../utils/load-bites-by-location', () => ({
  loadBitesByLocation: jest.fn(),
}));

jest.mock('../utils/load-bites-by-user', () => ({
  loadBitesByUser: jest.fn(),
}));

jest.mock('../utils/has-bites-by-user', () => ({
  hasBitesByUser: jest.fn(),
}));

const mockedBiteId = 'mocked-bite-id';
jest.mock('../utils/create-bite', () => ({
  createBite: jest.fn(() => mockedBiteId),
}));

jest.mock('../utils/upload-image-and-update-bite', () => ({
  uploadImageAndUpdateBite: jest.fn(),
}));

jest.mock('../utils/load-bite-by-id', () => ({
  loadBiteById: jest.fn(),
}));

jest.mock('../utils/save-edited-bite', () => ({
  saveEditedBite: jest.fn(),
}));

jest.mock('../utils/delete-file-in-firebasestorage', () => ({
  deleteFileInFirebaseStorage: jest.fn(),
}));

jest.mock('@capacitor-firebase/firestore');

jest.mock('../utils/load-timeline-bites', () => ({
  loadTimelineBites: jest.fn(),
}));

jest.mock('../utils/load-bites-by-bucketlist', () => ({
  loadBitesByBucketlist: jest.fn(),
}));

jest.mock('../../utils/upload-base64-to-firebase-storage', () => ({
  uploadBase64ToFirebaseStorage: jest.fn(),
}));

jest.mock('../utils/bite-photo-position', () => ({
  saveBitePhotoPosition: jest.fn(),
  loadBitePhotoPosition: jest.fn(),
}));

const mockedUser = { uid: '123' };
let signedInUser: { uid: string } | null = mockedUser;
const MockedAuthService = {
  getUser: (): any => signedInUser,
  isLoggedIn$: of(false),
};

const MockedErrorHandler = {
  handleError: jest.fn(),
};

describe(BiteApiService.name, () => {
  let service: BiteApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: MockedAuthService },
        { provide: ErrorHandler, useValue: MockedErrorHandler },
      ],
    });

    service = TestBed.inject(BiteApiService);
  });

  /** The Your tribe page's read (GitHub issue #2387). */
  describe('loadTimelineBites', () => {
    afterEach(() => {
      signedInUser = mockedUser;
    });

    it("reads the signed-in member's own timeline", async () => {
      const bites = [{ id: 'b1' }];
      (loadTimelineBites as jest.Mock).mockResolvedValue(bites);

      await expect(service.loadTimelineBites()).resolves.toBe(bites);
      expect(loadTimelineBites).toHaveBeenCalledWith('123');
    });

    it('reads nothing for nobody signed in', async () => {
      signedInUser = null;
      (loadTimelineBites as jest.Mock).mockClear();

      await expect(service.loadTimelineBites()).resolves.toEqual([]);
      expect(loadTimelineBites).not.toHaveBeenCalled();
    });

    it('lets a refused read fail rather than answer empty', async () => {
      (loadTimelineBites as jest.Mock).mockRejectedValue(
        new Error('permission-denied'),
      );

      await expect(service.loadTimelineBites()).rejects.toThrow(
        'permission-denied',
      );
    });
  });

  /** The author-only photo position (GitHub issue #1290). */
  describe('the photo position', () => {
    const position = { latitude: 36.74, longitude: -5.16 };

    beforeEach(() => {
      signedInUser = mockedUser;
      jest.mocked(saveBitePhotoPosition).mockReset();
      jest.mocked(loadBitePhotoPosition).mockReset();
      MockedErrorHandler.handleError.mockClear();
    });

    it("is written under the signed-in account's uid", async () => {
      await service.saveBitePhotoPosition('bite-1', position);

      expect(saveBitePhotoPosition).toHaveBeenCalledWith(
        'bite-1',
        mockedUser.uid,
        position,
      );
    });

    it('is not written without a signed-in account', async () => {
      signedInUser = null;

      await service.saveBitePhotoPosition('bite-1', position);

      expect(saveBitePhotoPosition).not.toHaveBeenCalled();
    });

    it('reports a failed write instead of throwing', async () => {
      const error = new Error('permission-denied');
      jest.mocked(saveBitePhotoPosition).mockRejectedValue(error);

      await expect(
        service.saveBitePhotoPosition('bite-1', null),
      ).resolves.toBeUndefined();
      expect(MockedErrorHandler.handleError).toHaveBeenCalledWith(error);
    });

    it("is read under the signed-in account's uid", async () => {
      jest.mocked(loadBitePhotoPosition).mockResolvedValue(position);

      await expect(service.loadBitePhotoPosition('bite-1')).resolves.toEqual(
        position,
      );
      expect(loadBitePhotoPosition).toHaveBeenCalledWith(
        'bite-1',
        mockedUser.uid,
      );
    });

    it('is not read without a signed-in account', async () => {
      signedInUser = null;

      await expect(
        service.loadBitePhotoPosition('bite-1'),
      ).resolves.toBeUndefined();
      expect(loadBitePhotoPosition).not.toHaveBeenCalled();
    });

    it('answers nothing for a failed read, and reports it', async () => {
      const error = new Error('unavailable');
      jest.mocked(loadBitePhotoPosition).mockRejectedValue(error);

      await expect(
        service.loadBitePhotoPosition('bite-1'),
      ).resolves.toBeUndefined();
      expect(MockedErrorHandler.handleError).toHaveBeenCalledWith(error);
    });
  });

  it('should create', () => {
    expect(service).toBeTruthy();
  });

  describe('loadBitesByLocation', () => {
    it('should call loadBitesByLocation', async () => {
      const mockedPosition = {
        coords: { latitude: 100, longitude: 200 },
      } as GeolocationPosition;

      await service.loadBitesByLocation(mockedPosition);

      expect(loadBitesByLocation).toHaveBeenCalledWith({
        coords: {
          latitude: 100,
          longitude: 200,
        },
      });
    });
  });

  describe('loadBitesByUser', () => {
    it('should call loadBitesByUser', async () => {
      await service.loadBitesByUser('123');

      expect(loadBitesByUser).toHaveBeenCalledWith('123');
    });
  });

  describe('hasBitesByUser', () => {
    it('should call hasBitesByUser', async () => {
      (hasBitesByUser as jest.Mock).mockResolvedValue(true);

      await expect(service.hasBitesByUser('123')).resolves.toBe(true);
      expect(hasBitesByUser).toHaveBeenCalledWith('123');
    });
  });

  describe('loadBiteById', () => {
    it('should call loadBiteById', async () => {
      await service.loadBiteById('bite-123');

      expect(loadBiteById).toHaveBeenCalledWith('bite-123');
    });
  });

  describe('saveNewBite', () => {
    it('should save the bite and return the saved bite', async () => {
      const mockedBiteWithoutImage = {
        id: 'bite123',
        title: 'Test Bite',
      } as unknown as Bite;

      await service.saveNewBite(mockedBiteWithoutImage);

      expect(createBite).toHaveBeenCalledWith(
        mockedBiteWithoutImage,
        mockedUser,
      );
      expect(loadBiteById).toHaveBeenCalledWith(mockedBiteId);
    });

    describe('given an error', () => {
      it('should handle the error', async () => {
        (createBite as jest.Mock).mockImplementation(() => {
          throw new Error('error');
        });

        try {
          await service.saveNewBite({} as Bite);
        } catch {
          // Expected to throw
        }

        expect(MockedErrorHandler.handleError).toHaveBeenCalledWith(
          expect.any(Error),
        );
      });
    });
  });

  describe('uploadImage', () => {
    it('should call uploadBase64ToFirebaseStorage with correct parameters', async () => {
      const mockedBite = {
        id: 'bite123',
        image: 'base64ImageString',
        title: 'Test Bite',
      } as unknown as Bite;

      const callbackFn = jest.fn();

      service.uploadImage(mockedBite, callbackFn);

      expect(uploadBase64ToFirebaseStorage).toHaveBeenCalledWith({
        base64: 'base64ImageString',
        callbackFn: expect.any(Function),
        collection: 'bites',
        docId: 'bite123',
      });
    });
  });

  describe('saveEditedBite', () => {
    it('should save edited bite and reload bite', async () => {
      const mockedBiteId = 'mister-sams-favorite-bite-id';
      const mockedBite = { id: mockedBiteId } as Bite;
      await service.saveEditedBite(mockedBite);

      expect(saveEditedBite).toHaveBeenCalledWith(true, mockedBite);
      expect(loadBiteById).toHaveBeenCalledWith(mockedBiteId);
    });

    describe('given an error', () => {
      it('should handle the error', async () => {
        (saveEditedBite as jest.Mock).mockRejectedValueOnce(
          new Error('Failed to save edited bite'),
        );

        try {
          await service.saveEditedBite({} as Bite);
        } catch {
          // Expected to throw
        }

        expect(MockedErrorHandler.handleError).toHaveBeenCalledWith(
          expect.any(Error),
        );
      });
    });
  });

  describe('deleteBite', () => {
    afterEach(() => {
      (deleteFileInFirebaseStorage as jest.Mock).mockReset();
    });

    describe('given a bite with imagePath', () => {
      const bite = {
        id: 'bite-with-image-path',
        imagePath: 'path/to/image.jpg',
      } as Bite;

      it('should call deleteFileInFirebaseStorage and FirebaseFirestore.deleteDocument', async () => {
        await service.deleteBite(bite);

        expect(deleteFileInFirebaseStorage).toHaveBeenCalledWith(
          'path/to/image.jpg',
        );
        expect(FirebaseFirestore.deleteDocument).toHaveBeenCalledWith({
          reference: `bites/${bite.id}`,
        });
      });

      describe('given an error in deleteFileInFirebaseStorage', () => {
        beforeEach(() => {
          (FirebaseFirestore.deleteDocument as any).mockReset();
        });

        it('should handle the error and call FirebaseFirestore.deleteDocument', async () => {
          (deleteFileInFirebaseStorage as jest.Mock).mockRejectedValueOnce(
            new Error('Failed to delete image'),
          );

          try {
            await service.deleteBite(bite);
          } catch {
            // Expected to throw
          }

          expect(MockedErrorHandler.handleError).toHaveBeenCalledWith(
            expect.any(Error),
          );
          expect(FirebaseFirestore.deleteDocument).toHaveBeenCalled();
        });
      });

      describe('given an error while deleting bite', () => {
        it('should handle the error', async () => {
          (FirebaseFirestore.deleteDocument as jest.Mock).mockRejectedValueOnce(
            new Error('Failed to delete bite'),
          );

          try {
            await service.deleteBite(bite);
          } catch {
            // Expected to throw
          }

          expect(MockedErrorHandler.handleError).toHaveBeenCalledWith(
            expect.any(Error),
          );
        });
      });
    });

    describe('given a bite without imagePath', () => {
      const biteWithoutImagePath = {
        id: 'bite-without-image-path',
      } as Bite;

      it('should call FirebaseFirestore.deleteDocument without deleting image', async () => {
        await service.deleteBite(biteWithoutImagePath);

        expect(deleteFileInFirebaseStorage).not.toHaveBeenCalled();
        expect(FirebaseFirestore.deleteDocument).toHaveBeenCalledWith({
          reference: `bites/${biteWithoutImagePath.id}`,
        });
      });
    });

    describe('given a bite without id', () => {
      const biteWithoutId = {} as Bite;

      it('should reject the promise', async () => {
        await expect(service.deleteBite(biteWithoutId)).rejects.toThrow(
          'Bite ID is required for deletion.',
        );
      });
    });
  });

  describe('loadBitesByBucketlist', () => {
    it('should call loadBitesByBucketlist with the bucketlist and the viewer', async () => {
      const mockedBucketlist = { id: 'bucketlist-123' } as Bucketlist;
      await service.loadBitesByBucketlist(mockedBucketlist);

      expect(loadBitesByBucketlist).toHaveBeenCalledWith(
        mockedBucketlist,
        mockedUser.uid,
      );
    });

    describe('given an error', () => {
      it('should handle the error and return empty array', async () => {
        (loadBitesByBucketlist as jest.Mock).mockRejectedValueOnce(
          new Error('Failed to load bites'),
        );

        const result = await service.loadBitesByBucketlist({} as Bucketlist);

        expect(MockedErrorHandler.handleError).toHaveBeenCalledWith(
          expect.any(Error),
        );
        expect(result).toEqual([]);
      });
    });
  });

  describe('startlatestBitesListener', () => {
    it('should call FirebaseFirestore.addCollectionSnapshotListener', async () => {
      const addCollectionSnapshotListenerSpy = jest
        .spyOn(FirebaseFirestore, 'addCollectionSnapshotListener')
        .mockImplementation();

      await service.startlatestBitesListener(5);

      expect(addCollectionSnapshotListenerSpy).toHaveBeenCalledWith(
        {
          reference: BITE_COLLECTION,
          queryConstraints: [
            {
              type: 'orderBy',
              fieldPath: 'createdAtTimestamp',
              directionStr: 'desc',
            },
            { type: 'limit', limit: 5 },
          ],
        },
        expect.any(Function),
      );
    });

    describe('given passed callback of listener', () => {
      it('should handle response when listener callback is invoked', async () => {
        const addCollectionSnapshotListenerSpy = jest.spyOn(
          FirebaseFirestore,
          'addCollectionSnapshotListener',
        );

        await service.startlatestBitesListener(5);

        const listenerCallback =
          addCollectionSnapshotListenerSpy.mock.calls[0][1];

        const mockSnapshot = { snapshots: [] } as any;
        listenerCallback(mockSnapshot, null);

        // Since the actual implementation of the callback is not defined,
        // we just ensure that invoking the callback does not throw an error.
        expect(true).toBe(true);
      });
    });
  });

  describe('handleLatestBites', () => {
    /** The shape the Capacitor listener delivers: `data` is a property. */
    const snapshot = (
      id: string,
      data: Record<string, unknown>,
    ): { id: string; data: Record<string, unknown> } => ({ id, data });

    const emitted = (): Bite[] => {
      let bites: Bite[] = [];
      service.latestBites$.subscribe((value) => (bites = value)).unsubscribe();
      return bites;
    };

    it('should update _latestBitesChannel$ with bites from snapshots', () => {
      service.handleLatestBites({
        snapshots: [
          snapshot('bite1', { name: 'Bite 1', imageStatus: 'uploaded' }),
          snapshot('bite2', { name: 'Bite 2', imageStatus: 'uploaded' }),
        ],
      } as never);

      expect(emitted().map((bite) => [bite.id, bite.name])).toEqual([
        ['bite1', 'Bite 1'],
        ['bite2', 'Bite 2'],
      ]);
    });

    /**
     * The listener reads Firestore directly and the home feed merges it in, so
     * it must hide what the location callable hides (GitHub issue #1717).
     */
    it("should drop another user's Bite whose photo has not arrived", () => {
      service.handleLatestBites({
        snapshots: [
          snapshot('listed', { userId: 'other', imageStatus: 'uploaded' }),
          snapshot('pending', { userId: 'other', imageStatus: 'pending' }),
          snapshot('failed', { userId: 'other', imageStatus: 'failed' }),
          snapshot('legacy', { userId: 'other' }),
        ],
      } as never);

      expect(emitted().map((bite) => bite.id)).toEqual(['listed']);
    });

    it("should keep the signed-in user's own Bite whatever its upload state", () => {
      service.handleLatestBites({
        snapshots: [
          snapshot('own-failed', {
            userId: mockedUser.uid,
            imageStatus: 'failed',
          }),
        ],
      } as never);

      expect(emitted().map((bite) => bite.id)).toEqual(['own-failed']);
    });

    it('should update _latestBitesChannel$ with empty array when event is null', () => {
      service.handleLatestBites(null);

      service.latestBites$.subscribe((bites) => {
        expect(bites.length).toBe(0);
      });
    });
  });
});
