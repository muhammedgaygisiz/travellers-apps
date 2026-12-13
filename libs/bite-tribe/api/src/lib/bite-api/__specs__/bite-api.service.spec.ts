import {
  BiteApiService,
  LATEST_BITES_HEALTHY_MS,
  latestBitesRetryDelayMs,
} from '../bite-api.service';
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
import {
  loadTimeline,
  loadTimelineBites,
  markTimelineBiteViewed,
} from '../utils/load-timeline-bites';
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
  loadTimeline: jest.fn(),
  loadTimelineBites: jest.fn(),
  markTimelineBiteViewed: jest.fn(),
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

  /** The tribe slot's read and write (GitHub issue #2470). */
  describe('the timeline with what was opened', () => {
    afterEach(() => {
      signedInUser = mockedUser;
    });

    it("reads and marks the signed-in member's own timeline", async () => {
      (loadTimeline as jest.Mock).mockResolvedValue([]);

      await service.loadTimeline();
      await service.markTimelineBiteViewed('b1', '2026-12-08T10:00:00.000Z');

      expect(loadTimeline).toHaveBeenCalledWith('123');
      expect(markTimelineBiteViewed).toHaveBeenCalledWith(
        '123',
        'b1',
        '2026-12-08T10:00:00.000Z',
      );
    });

    it('reads and writes nothing for nobody signed in', async () => {
      signedInUser = null;
      (loadTimeline as jest.Mock).mockClear();
      (markTimelineBiteViewed as jest.Mock).mockClear();

      await expect(service.loadTimeline()).resolves.toEqual([]);
      await service.markTimelineBiteViewed('b1', 'x');

      expect(loadTimeline).not.toHaveBeenCalled();
      expect(markTimelineBiteViewed).not.toHaveBeenCalled();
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

  /** The live list the home feed tops up from (issues #1717 and #2076). */
  describe('latestBites$', () => {
    /** The shape the Capacitor listener delivers: `data` is a property. */
    const snapshot = (
      id: string,
      data: Record<string, unknown>,
    ): { id: string; data: Record<string, unknown> } => ({ id, data });

    const addListener = jest.mocked(
      FirebaseFirestore.addCollectionSnapshotListener,
    );
    const removeListener = jest.mocked(
      FirebaseFirestore.removeSnapshotListener,
    );

    /** The callback of the `index`-th registration. */
    const callback = (index = 0): ((event: unknown, error?: unknown) => void) =>
      addListener.mock.calls[index][1] as never;

    const flushPromises = (): Promise<void> =>
      new Promise((resolve) =>
        jest.requireActual('timers').setImmediate(resolve),
      );

    let ids: number;

    beforeEach(() => {
      signedInUser = mockedUser;
      ids = 0;
      addListener.mockReset();
      addListener.mockImplementation(async () => `callback-${++ids}`);
      removeListener.mockReset();
      removeListener.mockResolvedValue(undefined);
      MockedErrorHandler.handleError.mockClear();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('listens to the newest Bites, newest first', () => {
      const subscription = service.latestBites$(5).subscribe();

      expect(addListener).toHaveBeenCalledWith(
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

      subscription.unsubscribe();
    });

    it('emits the Bites of every snapshot', () => {
      const emitted: Bite[][] = [];
      const subscription = service
        .latestBites$(5)
        .subscribe((bites) => emitted.push(bites));

      callback()({
        snapshots: [
          snapshot('bite1', { name: 'Bite 1', imageStatus: 'uploaded' }),
          snapshot('bite2', { name: 'Bite 2', imageStatus: 'uploaded' }),
        ],
      });
      callback()(null);

      expect(
        emitted.map((bites) => bites.map((bite) => [bite.id, bite.name])),
      ).toEqual([
        [
          ['bite1', 'Bite 1'],
          ['bite2', 'Bite 2'],
        ],
        [],
      ]);

      subscription.unsubscribe();
    });

    /**
     * The listener reads Firestore directly and the home feed merges it in, so
     * it must hide what the location callable hides (GitHub issue #1717).
     */
    it("drops another user's Bite whose photo has not arrived", () => {
      expect(
        service
          .toLatestBites({
            snapshots: [
              snapshot('listed', { userId: 'other', imageStatus: 'uploaded' }),
              snapshot('pending', { userId: 'other', imageStatus: 'pending' }),
              snapshot('failed', { userId: 'other', imageStatus: 'failed' }),
              snapshot('legacy', { userId: 'other' }),
            ],
          } as never)
          .map((bite) => bite.id),
      ).toEqual(['listed']);
    });

    it("keeps the signed-in user's own Bite whatever its upload state", () => {
      expect(
        service
          .toLatestBites({
            snapshots: [
              snapshot('own-failed', {
                userId: mockedUser.uid,
                imageStatus: 'failed',
              }),
            ],
          } as never)
          .map((bite) => bite.id),
      ).toEqual(['own-failed']);
    });

    /**
     * Firestore ends a listener for good once it delivers an error; dropping
     * the error left the feed frozen until the app was killed (issue #2076).
     */
    describe('when Firestore ends the listener with an error', () => {
      const error = new Error('permission-denied');

      it('reports the error and listens again after a second', async () => {
        jest.useFakeTimers();
        const emitted: Bite[][] = [];
        const subscription = service
          .latestBites$(5)
          .subscribe((bites) => emitted.push(bites));
        await flushPromises();

        callback(0)(null, error);
        await flushPromises();

        expect(MockedErrorHandler.handleError).toHaveBeenCalledWith(error);
        expect(removeListener).toHaveBeenCalledWith({
          callbackId: 'callback-1',
        });
        expect(addListener).toHaveBeenCalledTimes(1);

        jest.advanceTimersByTime(1_000);

        expect(addListener).toHaveBeenCalledTimes(2);

        callback(1)({
          snapshots: [snapshot('fresh', { imageStatus: 'uploaded' })],
        });

        expect(emitted.map((bites) => bites.map((bite) => bite.id))).toEqual([
          ['fresh'],
        ]);

        subscription.unsubscribe();
      });

      it('waits longer after every error in a row', async () => {
        jest.useFakeTimers();
        const subscription = service.latestBites$(5).subscribe();
        await flushPromises();

        callback(0)(null, error);
        jest.advanceTimersByTime(1_000);
        callback(1)(null, error);
        jest.advanceTimersByTime(4_999);

        expect(addListener).toHaveBeenCalledTimes(2);

        jest.advanceTimersByTime(1);

        expect(addListener).toHaveBeenCalledTimes(3);

        subscription.unsubscribe();
      });

      /**
       * A new listener answers from the local cache before the server refuses
       * it. Seen in the browser against the emulator: resetting on that
       * snapshot kept a refused listener retrying every second.
       */
      it('keeps the longer delay when a cached snapshot precedes the refusal', async () => {
        jest.useFakeTimers();
        const subscription = service.latestBites$(5).subscribe();
        await flushPromises();

        callback(0)(null, error);
        jest.advanceTimersByTime(1_000);
        callback(1)({ snapshots: [] });
        callback(1)(null, error);
        jest.advanceTimersByTime(4_999);

        expect(addListener).toHaveBeenCalledTimes(2);

        jest.advanceTimersByTime(1);

        expect(addListener).toHaveBeenCalledTimes(3);

        subscription.unsubscribe();
      });

      it('starts the delay over once a listener has stayed up a minute', async () => {
        jest.useFakeTimers();
        const subscription = service.latestBites$(5).subscribe();
        await flushPromises();

        callback(0)(null, error);
        jest.advanceTimersByTime(1_000);
        callback(1)(null, error);
        jest.advanceTimersByTime(5_000);

        expect(addListener).toHaveBeenCalledTimes(3);

        jest.advanceTimersByTime(LATEST_BITES_HEALTHY_MS);
        callback(2)(null, error);
        jest.advanceTimersByTime(1_000);

        expect(addListener).toHaveBeenCalledTimes(4);

        subscription.unsubscribe();
      });

      it('listens again when the registration itself fails', async () => {
        jest.useFakeTimers();
        addListener.mockRejectedValueOnce(error);
        const subscription = service.latestBites$(5).subscribe();
        await flushPromises();

        expect(MockedErrorHandler.handleError).toHaveBeenCalledWith(error);

        jest.advanceTimersByTime(1_000);

        expect(addListener).toHaveBeenCalledTimes(2);

        subscription.unsubscribe();
      });
    });

    describe('when the subscription ends', () => {
      it('removes the listener', async () => {
        const subscription = service.latestBites$(5).subscribe();
        await flushPromises();

        subscription.unsubscribe();

        expect(removeListener).toHaveBeenCalledWith({
          callbackId: 'callback-1',
        });
      });

      it('removes a listener whose registration resolves afterwards', async () => {
        service.latestBites$(5).subscribe().unsubscribe();

        expect(removeListener).not.toHaveBeenCalled();

        await flushPromises();

        expect(removeListener).toHaveBeenCalledWith({
          callbackId: 'callback-1',
        });
      });

      it('reports a listener that cannot be removed', async () => {
        const error = new Error('unknown callback');
        removeListener.mockRejectedValue(error);
        const subscription = service.latestBites$(5).subscribe();
        await flushPromises();

        subscription.unsubscribe();
        await flushPromises();

        expect(MockedErrorHandler.handleError).toHaveBeenCalledWith(error);
      });
    });
  });

  describe('latestBitesRetryDelayMs', () => {
    it('waits 1 s, 5 s, 30 s, then every minute', () => {
      expect([1, 2, 3, 4, 5, 50].map(latestBitesRetryDelayMs)).toEqual([
        1_000, 5_000, 30_000, 60_000, 60_000, 60_000,
      ]);
    });
  });
});
