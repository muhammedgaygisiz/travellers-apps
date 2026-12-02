import { ProfileApiService } from '../profile-api.service';
import { AuthService } from 'ta-firestore';
import {
  markUserMetadataUpdated,
  shouldUpdateUserMetadata,
} from '../utils/user-metadata-throttle';
import { inject, TestBed } from '@angular/core/testing';
import { of, take } from 'rxjs';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { FirebaseFunctions } from '@capacitor-firebase/functions';
import type { PublicUser } from 'model';
import { ErrorHandler } from '@angular/core';
import { isBase64String } from 'utils';
import { uploadBase64ToFirebaseStorage } from '../utils/upload-base64-to-firebase-storage';
import { findLocalUploadedImage } from '../utils/local-image-file';
import { readLocalImageAsDataUrl } from '../utils/read-local-image-as-data-url';

/**
 * The automock, plus the deletion marker it leaves undefined: `FieldValue` is a
 * class export beside the plugin object, and a profile write calls
 * `FieldValue.delete()` to remove cleared pronouns (issue #1826). The marker is
 * the plain `{ __type__ }` object the plugin builds.
 */
jest.mock('@capacitor-firebase/firestore', () => ({
  ...jest.createMockFromModule<object>('@capacitor-firebase/firestore'),
  FieldValue: { delete: jest.fn(() => ({ __type__: 'delete' })) },
}));
jest.mock('@capacitor-firebase/functions', () => ({
  FirebaseFunctions: {
    callByName: jest.fn(),
  },
}));

jest.mock('utils', () => ({
  ContentRefusedError: jest.requireActual('utils').ContentRefusedError,
  isContentRefused: jest.requireActual('utils').isContentRefused,
  isBase64String: jest.fn(),
  getDownloadUrlFromFirebaseStorage: jest.fn(),
  loadAppRelease: jest
    .fn()
    .mockResolvedValue({ version: '1.0.1', buildNumber: '93' }),
}));

jest.mock('../utils/local-image-file', () => ({
  findLocalUploadedImage: jest.fn(),
}));

jest.mock('../utils/read-local-image-as-data-url', () => ({
  readLocalImageAsDataUrl: jest.fn(),
}));

jest.mock('../utils/upload-base64-to-firebase-storage', () => ({
  uploadBase64ToFirebaseStorage: jest.fn(),
}));

jest.mock('../utils/user-metadata-throttle', () => ({
  shouldUpdateUserMetadata: jest.fn().mockResolvedValue(true),
  markUserMetadataUpdated: jest.fn().mockResolvedValue(undefined),
}));

const MockedAuthService = {
  getUser: (): any => ({
    uid: '123',
    providerData: [{ photoUrl: 'photo-url' }],
  }),
  isLoggedIn$: of(true),
};

const MockedErrorHandler = {
  handleError: jest.fn(),
};

describe(ProfileApiService.name, () => {
  const mockDate = new Date('2024-03-15T12:00:00Z');

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(mockDate);
    // `updateProfileText` accepts the text unless a test says otherwise.
    jest.mocked(FirebaseFunctions.callByName).mockResolvedValue({
      data: { status: 'saved' },
    });
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: MockedAuthService },
        { provide: ErrorHandler, useValue: MockedErrorHandler },
      ],
    });
  });

  it('should create', inject(
    [ProfileApiService],
    (service: ProfileApiService) => {
      expect(service).toBeTruthy();
    },
  ));

  describe('publicProfile$', () => {
    let addCollectionSnapshotListenerSpy: jest.SpyInstance;
    let removeSnapshotListenerSpy: jest.SpyInstance;

    const CALLBACK_ID = 'mocked-callback-id';

    const snapshotOf = (data: Record<string, unknown>): any => ({
      snapshots: [{ id: 'user-doc', data }],
    });

    /** Lets the pending listener registration resolve. */
    const settleRegistration = (): Promise<void> => Promise.resolve();

    beforeEach(() => {
      // The spies outlive the test that installed them, so each case has to
      // start from a clean call history to read `mock.calls[0]` as its own.
      addCollectionSnapshotListenerSpy = jest
        .spyOn(FirebaseFirestore, 'addCollectionSnapshotListener')
        .mockClear()
        .mockResolvedValue(CALLBACK_ID);
      removeSnapshotListenerSpy = jest
        .spyOn(FirebaseFirestore, 'removeSnapshotListener')
        .mockClear()
        .mockResolvedValue();
    });

    it('should listen to the signed-in user document', inject(
      [ProfileApiService],
      (service: ProfileApiService) => {
        const subscription = service.publicProfile$.subscribe();

        expect(addCollectionSnapshotListenerSpy).toHaveBeenCalledWith(
          {
            reference: 'users',
            compositeFilter: {
              type: 'and',
              queryConstraints: [
                {
                  type: 'where',
                  fieldPath: 'userId',
                  opStr: '==',
                  value: '123',
                },
              ],
            },
          },
          expect.any(Function),
        );

        subscription.unsubscribe();
      },
    ));

    it('should emit the document the listener delivers', inject(
      [ProfileApiService],
      (service: ProfileApiService) => {
        const emitted: unknown[] = [];
        const subscription = service.publicProfile$.subscribe((profile) =>
          emitted.push(profile),
        );

        const callback = addCollectionSnapshotListenerSpy.mock.calls[0][1];
        callback(snapshotOf({ userId: '123', displayName: 'Mo' }));

        expect(emitted).toEqual([
          { userId: '123', displayName: 'Mo', id: 'user-doc' },
        ]);

        subscription.unsubscribe();
      },
    ));

    it('should report a listener error instead of going quiet', inject(
      [ProfileApiService],
      (service: ProfileApiService) => {
        MockedErrorHandler.handleError.mockClear();
        const emitted: unknown[] = [];
        const subscription = service.publicProfile$.subscribe((profile) =>
          emitted.push(profile),
        );
        const error = new Error('permission-denied');

        const callback = addCollectionSnapshotListenerSpy.mock.calls[0][1];
        callback(null, error);

        expect(MockedErrorHandler.handleError).toHaveBeenCalledWith(error);
        expect(emitted).toEqual([]);

        subscription.unsubscribe();
      },
    ));

    it('should ignore a snapshot that carries no document', inject(
      [ProfileApiService],
      (service: ProfileApiService) => {
        const emitted: unknown[] = [];
        const subscription = service.publicProfile$.subscribe((profile) =>
          emitted.push(profile),
        );

        const callback = addCollectionSnapshotListenerSpy.mock.calls[0][1];
        callback({ snapshots: [] });

        expect(emitted).toEqual([]);

        subscription.unsubscribe();
      },
    ));

    // A snapshot listener bills a read per change for as long as it is
    // registered, and the native one survives the RxJS teardown by itself, so
    // the subscription has to take it down with it (issue #1310).
    it('should remove the listener when the subscription ends', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        const subscription = service.publicProfile$.subscribe();
        await settleRegistration();

        subscription.unsubscribe();

        expect(removeSnapshotListenerSpy).toHaveBeenCalledWith({
          callbackId: CALLBACK_ID,
        });
      },
    ));

    // What a single-snapshot consumer actually does: the listener answers from
    // cache and `take(1)` unsubscribes before the registration promise that
    // holds the only removable id has even resolved.
    it('should remove a listener whose registration outlived its subscription', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        service.publicProfile$.pipe(take(1)).subscribe();

        const callback = addCollectionSnapshotListenerSpy.mock.calls[0][1];
        callback(snapshotOf({ userId: '123' }));

        await settleRegistration();

        expect(removeSnapshotListenerSpy).toHaveBeenCalledWith({
          callbackId: CALLBACK_ID,
        });
      },
    ));

    it('should report a listener it cannot remove instead of throwing', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        removeSnapshotListenerSpy.mockRejectedValue(new Error('bridge gone'));

        const subscription = service.publicProfile$.subscribe();
        await settleRegistration();
        subscription.unsubscribe();
        await settleRegistration();

        expect(MockedErrorHandler.handleError).toHaveBeenCalledWith(
          new Error('bridge gone'),
        );
      },
    ));

    describe('given no login', () => {
      beforeEach(() => {
        TestBed.overrideProvider(AuthService, {
          useValue: { ...MockedAuthService, isLoggedIn$: of(false) },
        });
      });

      it('should not register a listener', inject(
        [ProfileApiService],
        (service: ProfileApiService) => {
          const emitted: unknown[] = [];
          const subscription = service.publicProfile$.subscribe((profile) =>
            emitted.push(profile),
          );

          expect(addCollectionSnapshotListenerSpy).not.toHaveBeenCalled();
          expect(emitted).toEqual([]);

          subscription.unsubscribe();
        },
      ));
    });
  });

  describe('handleResponse', () => {
    it('should map the document and keep its id', inject(
      [ProfileApiService],
      (service: ProfileApiService) => {
        const mockDoc = {
          snapshots: [
            {
              id: 'user-doc',
              data: {
                userId: '123',
                name: 'Test User',
              },
            },
          ],
        };

        expect(service.handleResponse(mockDoc)).toEqual({
          userId: '123',
          name: 'Test User',
          id: 'user-doc',
        });
      },
    ));

    it('should return nothing when the snapshot has no data', inject(
      [ProfileApiService],
      (service: ProfileApiService) => {
        expect(service.handleResponse({ snapshots: [] })).toBeUndefined();
        expect(service.handleResponse(null)).toBeUndefined();
      },
    ));
  });

  describe('saveUser', () => {
    it('should call FirebaseFirestore.setDocument', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        const setDocumentSpy = jest
          .spyOn(FirebaseFirestore, 'setDocument')
          .mockResolvedValue();

        await service.saveUser(true);

        expect(setDocumentSpy).toHaveBeenCalledWith({
          data: {
            createdAt: '2024-03-15T12:00:00.000Z',
            createdAtTimestamp: 1710504000000,
            displayName: '',
            fullName: '',
            email: '',
            // The provider's avatar is mirrored and checked on the backend
            // (GitHub issue #2140), never written by the app.
            photoUrl: '',
            public: true,
            userId: '123',
          },
          reference: 'users/123',
        });
      },
    ));

    describe('given an account that has a display name', () => {
      beforeEach(() => {
        TestBed.overrideProvider(AuthService, {
          useValue: {
            ...MockedAuthService,
            getUser: (): any => ({
              uid: '123',
              displayName: 'run5mo',
              providerData: [{ photoUrl: 'photo-url' }],
            }),
          },
        });
      });

      // A real name is only ever set by the user in the edit-profile form.
      // Seeding it from the display name made the profile show one name on
      // both of its lines. See GitHub issue #1270.
      it('should not seed fullName from the display name', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const setDocumentSpy = jest
            .spyOn(FirebaseFirestore, 'setDocument')
            .mockResolvedValue();

          await service.saveUser(true);

          expect(setDocumentSpy).toHaveBeenCalledWith(
            expect.objectContaining({
              data: expect.objectContaining({
                displayName: 'run5mo',
                fullName: '',
              }),
            }),
          );
        },
      ));
    });

    describe('given an error', () => {
      it('should handle the error', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          jest
            .spyOn(FirebaseFirestore, 'setDocument')
            .mockRejectedValue(new Error('Failed to save user'));

          try {
            await service.saveUser(true);
          } catch {
            // Expected to throw
          }

          expect(MockedErrorHandler.handleError).toHaveBeenCalledWith(
            expect.any(Error),
          );
        },
      ));
    });
  });

  describe('markTribeSeen (issue #2388)', () => {
    it('writes the one field onto the own user document', async () => {
      const updateDocument = jest
        .spyOn(FirebaseFirestore, 'updateDocument')
        .mockResolvedValue();
      updateDocument.mockClear();

      await TestBed.inject(ProfileApiService).markTribeSeen(
        '2026-12-01T10:00:00.000Z',
      );

      expect(updateDocument).toHaveBeenCalledWith({
        reference: 'users/123',
        data: { tribeSeenAt: '2026-12-01T10:00:00.000Z' },
      });
    });

    it('writes nothing without a signed-in account', async () => {
      const updateDocument = jest
        .spyOn(FirebaseFirestore, 'updateDocument')
        .mockResolvedValue();
      updateDocument.mockClear();
      const getUser = jest
        .spyOn(MockedAuthService, 'getUser')
        .mockReturnValue(undefined);

      await TestBed.inject(ProfileApiService).markTribeSeen('x');

      expect(updateDocument).not.toHaveBeenCalled();
      getUser.mockRestore();
    });
  });

  describe('updateUser', () => {
    describe('given a user without base64 as photoUrl', () => {
      it('should call FirebaseFirestore.updateDocument', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const updateDocumentSpy = jest
            .spyOn(FirebaseFirestore, 'updateDocument')
            .mockResolvedValue();

          const publicUser = {
            userId: '123',
            name: 'Updated User',
          } as unknown as PublicUser;

          await service.updateUser(publicUser);

          expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
            name: 'updateProfileText',
            data: { fullName: '', city: '', about: '', pronouns: '' },
          });
          expect(updateDocumentSpy).toHaveBeenCalledWith({
            reference: 'users/123',
            data: {
              email: undefined,
              public: false,
              updatedAt: '2024-03-15T12:00:00.000Z',
              updatedAtTimestamp: 1710504000000,
            },
          });
        },
      ));
    });

    describe('pronouns (issue #1826)', () => {
      const sentText = (): Record<string, unknown> => {
        const calls = jest.mocked(FirebaseFunctions.callByName).mock.calls;

        return calls[calls.length - 1][0].data as Record<string, unknown>;
      };

      beforeEach(() => {
        jest.spyOn(FirebaseFirestore, 'updateDocument').mockResolvedValue();
      });

      it('sends the pronouns trimmed', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const result = await service.updateUser({
            userId: '123',
            pronouns: '  she/they ',
          } as PublicUser);

          expect(sentText()['pronouns']).toBe('she/they');
          expect(result.pronouns).toBe('she/they');
        },
      ));

      it('sends cleared pronouns as empty, which removes them', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const result = await service.updateUser({
            userId: '123',
            pronouns: ' ',
          } as PublicUser);

          expect(sentText()['pronouns']).toBe('');
          expect(result).not.toHaveProperty('pronouns');
        },
      ));
    });

    /** Issue #1610: refused profile text is thrown, and nothing is written. */
    describe('given refused text', () => {
      it('takes an answer without data as saved, and writes the rest', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const updateDocument = jest
            .spyOn(FirebaseFirestore, 'updateDocument')
            .mockResolvedValue();
          updateDocument.mockClear();
          jest
            .mocked(FirebaseFunctions.callByName)
            .mockResolvedValue({ data: undefined } as never);

          await service.saveProfile({ userId: '123' } as PublicUser);

          expect(updateDocument).toHaveBeenCalledTimes(1);
        },
      ));

      it('throws the refusal with its field and writes nothing', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const updateDocument = jest
            .spyOn(FirebaseFirestore, 'updateDocument')
            .mockResolvedValue();
          updateDocument.mockClear();
          jest.mocked(FirebaseFunctions.callByName).mockResolvedValue({
            data: { status: 'refused', field: 'about' },
          });

          await expect(
            service.updateUser({ userId: '123', about: 'x' } as PublicUser),
          ).rejects.toMatchObject({
            name: 'ContentRefusedError',
            field: 'about',
          });
          expect(updateDocument).not.toHaveBeenCalled();
        },
      ));
    });

    describe('given a user with base64 string as photoUrl', () => {
      beforeEach(() => {
        (isBase64String as jest.Mock).mockReturnValue(true);
        (uploadBase64ToFirebaseStorage as jest.Mock).mockResolvedValue(
          Promise.resolve('new-photo-url'),
        );
        jest
          .spyOn(FirebaseFirestore, 'updateDocument')
          .mockResolvedValue(Promise.resolve());
      });

      /**
       * Only the storage finalize trigger publishes the photo, once the image
       * check passed it (GitHub issue #2140): the device marks the profile
       * pending before the transfer and never writes `photoUrl`.
       */
      it('marks the photo pending, then uploads it, and writes no photo URL', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const order: string[] = [];
          jest
            .mocked(FirebaseFirestore.updateDocument)
            .mockImplementation(async () => {
              order.push('write');
            });
          (uploadBase64ToFirebaseStorage as jest.Mock).mockImplementation(
            async () => {
              order.push('upload');

              return 'images/users/123/new.png';
            },
          );

          const result = await service.updateUser(
            {
              userId: '123',
              photoUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
            } as unknown as PublicUser,
            'current-url',
          );

          expect(order).toEqual(['write', 'upload']);
          expect(uploadBase64ToFirebaseStorage).toHaveBeenCalledWith({
            base64: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
            docId: '123',
            collection: 'users',
          });
          expect(FirebaseFirestore.updateDocument).toHaveBeenCalledWith({
            reference: 'users/123',
            data: {
              email: undefined,
              public: false,
              updatedAt: '2024-03-15T12:00:00.000Z',
              updatedAtTimestamp: 1710504000000,
              photoStatus: 'pending',
              photoUploadStartedAtTimestamp: 1710504000000,
            },
          });
          expect(result).toMatchObject({
            photoUrl: 'current-url',
            photoStatus: 'pending',
          });
        },
      ));

      it('marks the photo failed when the upload fails', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          (uploadBase64ToFirebaseStorage as jest.Mock).mockRejectedValue(
            new Error('offline'),
          );

          await service.updateUser({
            userId: '123',
            photoUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
          } as unknown as PublicUser);

          expect(FirebaseFirestore.updateDocument).toHaveBeenLastCalledWith({
            reference: 'users/123',
            data: { photoStatus: 'failed' },
          });
        },
      ));

      it('should not write the server-owned fields the caller happens to carry', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          // Reading a user document that never had these fields yields keys
          // whose value is `undefined`. Forwarding them makes Firestore reject
          // the whole update, which silently loses the new photo and name.
          const publicUser = {
            userId: '123',
            displayName: 'Super Mario',
            email: 'mario@test.com',
            photoUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
            biteCount: undefined,
            subscriptionTier: undefined,
            normalizedDisplayName: undefined,
            createdAt: undefined,
          } as unknown as PublicUser;

          await service.updateUser(publicUser);

          // The shared spy accumulates calls across this describe, so read the
          // one this test just made rather than the first ever recorded.
          const calls = jest.mocked(FirebaseFirestore.updateDocument).mock
            .calls;
          const written = calls[calls.length - 1][0].data as Record<
            string,
            unknown
          >;

          expect(Object.keys(written)).not.toContain('biteCount');
          expect(Object.keys(written)).not.toContain('subscriptionTier');
          expect(Object.keys(written)).not.toContain('normalizedDisplayName');
          expect(Object.keys(written)).not.toContain('createdAt');
          // The display name is `claimDisplayName`'s to write (issue #1610).
          expect(Object.keys(written)).not.toContain('displayName');
          // The photo is the finalize trigger's to publish (issue #2140).
          expect(Object.keys(written)).not.toContain('photoUrl');
        },
      ));
    });

    describe('given an error', () => {
      it('should handle the error and return undefined', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          jest
            .spyOn(FirebaseFirestore, 'updateDocument')
            .mockRejectedValue(new Error('Failed to update user'));

          const publicUser = {
            userId: '123',
            name: 'Updated User',
          } as unknown as PublicUser;

          const result = await service.updateUser(publicUser);

          expect(result).toEqual(publicUser);
        },
      ));
    });
  });

  describe('updateLastSeen', () => {
    beforeEach(() => {
      jest.mocked(FirebaseFunctions.callByName).mockResolvedValue({
        data: undefined,
      });
    });

    it('should call updateLastSeen firebase function', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        const updateDocumentMock = jest.mocked(
          FirebaseFirestore.updateDocument,
        );
        const updateDocumentCallCount = updateDocumentMock.mock.calls.length;

        await service.updateLastSeen();

        expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
          name: 'updateLastSeen',
        });
        expect(updateDocumentMock).toHaveBeenCalledTimes(
          updateDocumentCallCount,
        );
      },
    ));

    describe('given an error', () => {
      it('should handle the error', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const error = new Error('Failed to update last seen');
          jest.mocked(FirebaseFunctions.callByName).mockRejectedValue(error);

          await service.updateLastSeen();

          expect(MockedErrorHandler.handleError).toHaveBeenCalledWith(error);
        },
      ));
    });
  });

  describe('updateUserMetadata', () => {
    beforeEach(() => {
      jest.mocked(FirebaseFunctions.callByName).mockResolvedValue({
        data: undefined,
      });
    });

    it('should call updateUserMetadata firebase function', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        const updateDocumentMock = jest.mocked(
          FirebaseFirestore.updateDocument,
        );
        const updateDocumentCallCount = updateDocumentMock.mock.calls.length;

        await service.updateUserMetadata();

        // The real marketing version, not the `0.0.0` placeholder the bundle
        // used to inline and persist on every user document (issue #1303).
        expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
          name: 'updateUserMetadata',
          data: { version: '1.0.1', buildNumber: '93' },
        });
        expect(updateDocumentMock).toHaveBeenCalledTimes(
          updateDocumentCallCount,
        );
      },
    ));

    it('should mark the metadata as updated after a successful call', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        (shouldUpdateUserMetadata as jest.Mock).mockResolvedValue(true);

        await service.updateUserMetadata();

        expect(markUserMetadataUpdated).toHaveBeenCalledWith('123');
      },
    ));

    it('should skip the Cloud Function when throttled', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        (shouldUpdateUserMetadata as jest.Mock).mockResolvedValue(false);
        jest.mocked(FirebaseFunctions.callByName).mockClear();
        (markUserMetadataUpdated as jest.Mock).mockClear();

        await service.updateUserMetadata();

        expect(FirebaseFunctions.callByName).not.toHaveBeenCalled();
        expect(markUserMetadataUpdated).not.toHaveBeenCalled();
      },
    ));

    describe('given an error', () => {
      it('should handle the error', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          (shouldUpdateUserMetadata as jest.Mock).mockResolvedValue(true);
          const error = new Error('Failed to update user metadata');
          jest.mocked(FirebaseFunctions.callByName).mockRejectedValue(error);

          await service.updateUserMetadata();

          expect(MockedErrorHandler.handleError).toHaveBeenCalledWith(error);
        },
      ));
    });
  });

  describe('syncEmailVerificationStatus', () => {
    it('should call syncEmailVerificationStatus firebase function and return metadata', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        const metadata = {
          emailVerified: false,
          emailVerificationRequired: true,
          emailVerificationProvider: 'password',
        } as const;
        jest.mocked(FirebaseFunctions.callByName).mockResolvedValue({
          data: metadata,
        });

        const result = await service.syncEmailVerificationStatus();

        expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
          name: 'syncEmailVerificationStatus',
        });
        expect(result).toEqual(metadata);
      },
    ));
  });

  // GitHub issue #2164.
  describe('follow requests', () => {
    it('sends a request through the requestFollow callable', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest.mocked(FirebaseFirestore.setDocument).mockClear();
        jest.mocked(FirebaseFunctions.callByName).mockResolvedValue({
          data: { requested: true },
        });

        await expect(service.requestFollow('owner-uid')).resolves.toEqual({
          requested: true,
        });
        expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
          name: 'requestFollow',
          data: { userId: 'owner-uid' },
        });
        expect(FirebaseFirestore.setDocument).not.toHaveBeenCalled();
      },
    ));

    it('lets a refused request through to the caller', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest
          .mocked(FirebaseFunctions.callByName)
          .mockRejectedValue(new Error('failed-precondition'));

        await expect(service.requestFollow('owner-uid')).rejects.toThrow(
          'failed-precondition',
        );
      },
    ));

    it('withdraws through the withdrawFollowRequest callable', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest.mocked(FirebaseFunctions.callByName).mockResolvedValue({
          data: { withdrawn: true },
        });

        await expect(
          service.withdrawFollowRequest('owner-uid'),
        ).resolves.toEqual({ withdrawn: true });
        expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
          name: 'withdrawFollowRequest',
          data: { userId: 'owner-uid' },
        });
      },
    ));

    it('reads the pending request by its owner-then-requester id', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest.mocked(FirebaseFirestore.getDocument).mockResolvedValue({
          snapshot: {
            id: 'owner-uid_123',
            path: '',
            data: { ownerUid: 'owner-uid' },
          },
        } as any);

        await expect(service.followRequestPending('owner-uid')).resolves.toBe(
          true,
        );
        expect(FirebaseFirestore.getDocument).toHaveBeenCalledWith({
          reference: 'followRequests/owner-uid_123',
        });
      },
    ));

    it('answers no request when there is none, or it cannot be read', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest.mocked(FirebaseFirestore.getDocument).mockResolvedValueOnce({
          snapshot: { id: 'owner-uid_123', path: '', data: null },
        } as any);
        await expect(service.followRequestPending('owner-uid')).resolves.toBe(
          false,
        );

        jest
          .mocked(FirebaseFirestore.getDocument)
          .mockRejectedValueOnce(new Error('permission-denied'));
        await expect(service.followRequestPending('owner-uid')).resolves.toBe(
          false,
        );
      },
    ));

    it('answers no request when the read returns no snapshot', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest
          .mocked(FirebaseFirestore.getDocument)
          .mockResolvedValueOnce({} as any);

        await expect(service.followRequestPending('owner-uid')).resolves.toBe(
          false,
        );
      },
    ));

    it('reads nothing while signed out', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        const getUser = jest
          .spyOn(MockedAuthService, 'getUser')
          .mockReturnValue(undefined);
        jest.mocked(FirebaseFirestore.getDocument).mockClear();

        await expect(service.followRequestPending('owner-uid')).resolves.toBe(
          false,
        );
        expect(FirebaseFirestore.getDocument).not.toHaveBeenCalled();
        getUser.mockRestore();
      },
    ));

    it('reads nothing for the own profile', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest.mocked(FirebaseFirestore.getDocument).mockClear();

        await expect(service.followRequestPending('123')).resolves.toBe(false);
        expect(FirebaseFirestore.getDocument).not.toHaveBeenCalled();
      },
    ));
  });

  describe('the owner side of a follow request (#2165)', () => {
    it('counts the requests addressed to the signed-in user', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest
          .mocked(FirebaseFirestore.getCountFromServer)
          .mockResolvedValueOnce({ count: 3 });

        await expect(service.countPendingFollowRequests()).resolves.toBe(3);
        expect(FirebaseFirestore.getCountFromServer).toHaveBeenCalledWith({
          reference: 'followRequests',
          compositeFilter: {
            type: 'and',
            queryConstraints: [
              {
                type: 'where',
                fieldPath: 'ownerUid',
                opStr: '==',
                value: '123',
              },
            ],
          },
        });
      },
    ));

    it('counts none when the count fails or nobody is signed in', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest
          .mocked(FirebaseFirestore.getCountFromServer)
          .mockRejectedValueOnce(new Error('permission-denied'));
        await expect(service.countPendingFollowRequests()).resolves.toBe(0);

        const getUser = jest
          .spyOn(MockedAuthService, 'getUser')
          .mockReturnValue(undefined);
        jest.mocked(FirebaseFirestore.getCountFromServer).mockClear();

        await expect(service.countPendingFollowRequests()).resolves.toBe(0);
        expect(FirebaseFirestore.getCountFromServer).not.toHaveBeenCalled();
        getUser.mockRestore();
      },
    ));

    it('lists the pending requests through listFollowRequests', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        const requests = [
          { requesterUid: 'r-1', displayName: 'Pia', createdAt: '2026-11-19' },
        ];
        jest
          .mocked(FirebaseFunctions.callByName)
          .mockResolvedValueOnce({ data: { requests } });

        await expect(service.listFollowRequests()).resolves.toEqual(requests);
        expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
          name: 'listFollowRequests',
          data: {},
        });
      },
    ));

    it('accepts and declines through their callables', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest
          .mocked(FirebaseFunctions.callByName)
          .mockResolvedValueOnce({ data: { accepted: true } })
          .mockResolvedValueOnce({ data: { declined: true } });

        await expect(service.acceptFollowRequest('r-1')).resolves.toEqual({
          accepted: true,
        });
        await expect(service.declineFollowRequest('r-2')).resolves.toEqual({
          declined: true,
        });
        expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
          name: 'acceptFollowRequest',
          data: { userId: 'r-1' },
        });
        expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
          name: 'declineFollowRequest',
          data: { userId: 'r-2' },
        });
      },
    ));
  });

  describe('resendEmailVerification', () => {
    it('should call resendEmailVerification firebase function', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest.mocked(FirebaseFunctions.callByName).mockResolvedValue({
          data: { status: 'sent' },
        });

        await service.resendEmailVerification();

        expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
          name: 'resendEmailVerification',
        });
      },
    ));
  });

  describe('claimDisplayName', () => {
    it('should call claimDisplayName firebase function and return the claim', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        const claim = {
          displayName: 'Foodie',
          normalizedDisplayName: 'foodie',
        };
        jest.mocked(FirebaseFunctions.callByName).mockResolvedValue({
          data: claim,
        });

        const result = await service.claimDisplayName('Foodie');

        expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
          name: 'claimDisplayName',
          data: { displayName: 'Foodie' },
        });
        expect(result).toEqual(claim);
      },
    ));
  });

  // GitHub issue #1609.
  describe('blockUser', () => {
    it('should call the blockUser firebase function for the account', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest.mocked(FirebaseFunctions.callByName).mockResolvedValue({
          data: { blocked: true },
        });

        await service.blockUser('other');

        expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
          name: 'blockUser',
          data: { uid: 'other' },
        });
      },
    ));

    it('should leave a failure to the caller', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest
          .mocked(FirebaseFunctions.callByName)
          .mockRejectedValue(new Error('internal'));

        await expect(service.blockUser('other')).rejects.toThrow('internal');
      },
    ));
  });

  // GitHub issue #1829.
  describe('reportUser', () => {
    it('should call the reportUser firebase function with the reason', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest.mocked(FirebaseFunctions.callByName).mockResolvedValue({
          data: { reported: false },
        });

        await expect(
          service.reportUser('other', 'impersonation'),
        ).resolves.toEqual({ reported: false });

        expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
          name: 'reportUser',
          data: { uid: 'other', reason: 'impersonation' },
        });
      },
    ));

    it('should leave a failure to the caller', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest
          .mocked(FirebaseFunctions.callByName)
          .mockRejectedValue(new Error('internal'));

        await expect(service.reportUser('other', 'spam')).rejects.toThrow(
          'internal',
        );
      },
    ));
  });

  describe('unblockUser', () => {
    it('should call the unblockUser firebase function for the account', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest.mocked(FirebaseFunctions.callByName).mockResolvedValue({
          data: { blocked: false },
        });

        await service.unblockUser('other');

        expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
          name: 'unblockUser',
          data: { uid: 'other' },
        });
      },
    ));
  });

  describe('fetchBlockedUserIds', () => {
    it("should read the signed-in user's own block list", inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest.mocked(FirebaseFirestore.getCollection).mockResolvedValue({
          snapshots: [{ id: 'a' }, { id: 'b' }],
        } as never);

        const result = await service.fetchBlockedUserIds();

        expect(FirebaseFirestore.getCollection).toHaveBeenCalledWith({
          reference: 'users/123/blocked',
        });
        expect(result).toEqual(['a', 'b']);
      },
    ));

    it('should answer with no blocks when the read fails', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest
          .mocked(FirebaseFirestore.getCollection)
          .mockRejectedValue(new Error('permission-denied'));

        await expect(service.fetchBlockedUserIds()).resolves.toEqual([]);
        expect(MockedErrorHandler.handleError).toHaveBeenCalled();
      },
    ));

    it('should answer with no blocks without a signed-in user', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        const getUser = jest
          .spyOn(MockedAuthService, 'getUser')
          .mockReturnValue(undefined);

        await expect(service.fetchBlockedUserIds()).resolves.toEqual([]);

        getUser.mockRestore();
      },
    ));
  });

  describe('checkDisplayNameAvailability', () => {
    it('should call checkDisplayNameAvailability firebase function', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        const availability = {
          available: true,
          normalizedDisplayName: 'foodie',
        };
        jest.mocked(FirebaseFunctions.callByName).mockResolvedValue({
          data: availability,
        });

        const result = await service.checkDisplayNameAvailability('Foodie');

        expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
          name: 'checkDisplayNameAvailability',
          data: { displayName: 'Foodie' },
        });
        expect(result).toEqual(availability);
      },
    ));
  });

  describe('getUserByBiteId', () => {
    describe('given no bite', () => {
      it('should return empty observable', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const result = await service.getUserByBiteId(undefined);

          expect(result).toBeUndefined();
        },
      ));
    });

    // A Bite whose creator deleted their account keeps the Bite but loses its
    // `userId`. It must resolve to no creator so the details page renders it the
    // way it renders a private user's Bite, rather than querying `users/undefined`.
    describe('given a bite whose creator deleted their account', () => {
      it('should resolve without a creator and without reading a user', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const getDocumentSpy = jest.spyOn(FirebaseFirestore, 'getDocument');

          const result = await service.getUserByBiteId({
            id: 'bite-1',
            name: 'Ramen',
          } as any);

          expect(result).toBeUndefined();
          expect(getDocumentSpy).not.toHaveBeenCalled();
        },
      ));
    });

    describe('given a bite', () => {
      it('should call FirebaseFirestore.getDocument', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const mockedData = {
            snapshot: {
              id: 'bite-user-id',
              data: {
                name: 'Bite User',
              },
            },
          } as any;

          const getDocumentSpy = jest
            .spyOn(FirebaseFirestore, 'getDocument')
            .mockResolvedValue(mockedData);

          const setDocumentSpy = jest
            .spyOn(FirebaseFirestore, 'setDocument')
            .mockResolvedValue(mockedData);

          const bite = { userId: 'bite-user-id' } as any;

          const result = await service.getUserByBiteId(bite);

          expect(getDocumentSpy).toHaveBeenCalledWith({
            reference: 'users/bite-user-id',
          });
          expect(setDocumentSpy).toHaveBeenCalledWith({
            reference: 'users/bite-user-id',
            data: {
              userId: 'bite-user-id',
              name: 'Bite User',
            },
          });
          expect(result).toEqual({
            userId: 'bite-user-id',
            name: 'Bite User',
          });
        },
      ));
    });

    describe('given an error', () => {
      beforeEach(() => {
        jest.resetAllMocks();
      });

      it('should handle the error and throw', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          jest
            .spyOn(FirebaseFirestore, 'getDocument')
            .mockRejectedValue(new Error('Failed to fetch user'));

          const bite = { userId: 'bite-user-id' } as any;

          const result = await service.getUserByBiteId(bite);

          expect(result).toBeUndefined();
        },
      ));
    });
  });

  describe('getUserById', () => {
    describe('given no biteCreatorId', () => {
      it('should return undefined', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const result = await service.getUserById('');

          expect(result).toBeUndefined();
        },
      ));
    });

    describe('given a biteCreatorId', () => {
      it('should call FirebaseFirestore.getDocument and return the user data', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const mockedData = {
            snapshot: {
              id: 'user-id-123',
              data: {
                name: 'Test User',
              },
            },
          } as any;

          const getDocumentSpy = jest
            .spyOn(FirebaseFirestore, 'getDocument')
            .mockResolvedValue(mockedData);

          const result = await service.getUserById('user-id-123');

          expect(getDocumentSpy).toHaveBeenCalledWith({
            reference: 'users/user-id-123',
          });
          expect(result).toEqual({
            userId: 'user-id-123',
            name: 'Test User',
          });
        },
      ));
    });

    describe('given an error', () => {
      it('should handle the error and return undefined', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          jest
            .spyOn(FirebaseFirestore, 'getDocument')
            .mockRejectedValue(new Error('Failed to fetch user'));

          const result = await service.getUserById('user-id-123');

          expect(result).toBeUndefined();
        },
      ));
    });
  });

  describe('follow', () => {
    it('lets a failed write through instead of swallowing it', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        MockedErrorHandler.handleError.mockClear();
        jest
          .spyOn(FirebaseFirestore, 'setDocument')
          .mockRejectedValue(new Error('permission-denied'));

        await expect(service.follow('followed-user-id')).rejects.toThrow(
          'permission-denied',
        );
        expect(MockedErrorHandler.handleError).not.toHaveBeenCalled();
      },
    ));
  });

  describe('fetchFollowSuggestions', () => {
    it('sends the position it was given', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        const suggestions = [{ userId: 'ana' }];
        (FirebaseFunctions.callByName as jest.Mock).mockResolvedValue({
          data: suggestions,
        });

        await expect(
          service.fetchFollowSuggestions({ latitude: 46.9, longitude: 7.4 }),
        ).resolves.toEqual(suggestions);
        expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
          name: 'suggestPeopleToFollow',
          data: { latitude: 46.9, longitude: 7.4 },
        });
      },
    ));

    it('answers with nobody when the callable returns no data', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        (FirebaseFunctions.callByName as jest.Mock).mockResolvedValue({});

        await expect(service.fetchFollowSuggestions()).resolves.toEqual([]);
      },
    ));

    it('sends no position when it has none', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        (FirebaseFunctions.callByName as jest.Mock).mockResolvedValue({
          data: [],
        });

        await service.fetchFollowSuggestions();

        expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
          name: 'suggestPeopleToFollow',
          data: {},
        });
      },
    ));
  });

  describe('followUser', () => {
    it('should build followRelationship and call FirebaseFirestore.setDocument for both users', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        const setDocumentSpy = jest
          .spyOn(FirebaseFirestore, 'setDocument')
          .mockResolvedValue();

        const publicUser = {
          userId: 'followed-user-id',
        } as unknown as PublicUser;

        await expect(service.followUser(publicUser)).resolves.toBe(true);

        expect(setDocumentSpy).toHaveBeenCalledWith({
          reference: 'users/followed-user-id/followers/123',
          data: {
            createdAt: '2024-03-15T12:00:00.000Z',
            followerUid: '123',
            followedUid: 'followed-user-id',
          },
        });

        expect(setDocumentSpy).toHaveBeenCalledWith({
          reference: 'users/123/following/followed-user-id',
          data: {
            createdAt: '2024-03-15T12:00:00.000Z',
            followerUid: '123',
            followedUid: 'followed-user-id',
          },
        });
      },
    ));

    describe('given current user is undefined', () => {
      beforeEach(() => {
        TestBed.overrideProvider(AuthService, {
          useValue: {
            ...MockedAuthService,
            getUser: (): any => undefined,
          },
        });
      });

      it('should handle the error', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const consoleErrorSpy = jest
            .spyOn(console, 'error')
            .mockImplementation();

          const publicUser = {
            userId: 'followed-user-id',
          } as unknown as PublicUser;

          await expect(service.followUser(publicUser)).resolves.toBe(false);

          expect(consoleErrorSpy).toHaveBeenCalledWith(
            'Error following user:',
            expect.any(Error),
          );
        },
      ));
    });
  });

  describe('followsAnyone', () => {
    const answer = (snapshots: unknown[]): jest.SpyInstance =>
      jest
        .spyOn(FirebaseFirestore, 'getCollection')
        .mockResolvedValue({ snapshots } as Awaited<
          ReturnType<typeof FirebaseFirestore.getCollection>
        >);

    it('reads at most one followed account', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        const getCollection = answer([]);

        await service.followsAnyone();

        expect(getCollection).toHaveBeenCalledWith({
          reference: 'users/123/following',
          queryConstraints: [{ type: 'limit', limit: 1 }],
        });
      },
    ));

    it('is true when the user follows somebody', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        answer([{ id: 'other', data: {} }]);

        await expect(service.followsAnyone()).resolves.toBe(true);
      },
    ));

    it('is false when the user follows nobody', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        answer([]);

        await expect(service.followsAnyone()).resolves.toBe(false);
      },
    ));

    it('cannot tell when the read fails', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest.spyOn(console, 'warn').mockImplementation();
        jest
          .spyOn(FirebaseFirestore, 'getCollection')
          .mockRejectedValue(new Error('offline'));

        await expect(service.followsAnyone()).resolves.toBeUndefined();
      },
    ));

    describe('given current user is undefined', () => {
      beforeEach(() => {
        TestBed.overrideProvider(AuthService, {
          useValue: {
            ...MockedAuthService,
            getUser: (): any => undefined,
          },
        });
      });

      it('cannot tell', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          await expect(service.followsAnyone()).resolves.toBeUndefined();
        },
      ));
    });
  });

  describe('unfollowUser', () => {
    beforeEach(() => {
      jest.resetAllMocks();
    });

    describe('given current user is defined', () => {
      beforeEach(() => {
        TestBed.overrideProvider(AuthService, {
          useValue: MockedAuthService,
        });
      });

      it('should call delete followers and following entries', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const deleteDocumentSpy = jest
            .spyOn(FirebaseFirestore, 'deleteDocument')
            .mockResolvedValue();

          const publicUser = {
            userId: 'unfollowed-user-id',
          } as unknown as PublicUser;

          await service.unfollowUser(publicUser);

          expect(deleteDocumentSpy).toHaveBeenCalledWith({
            reference: 'users/unfollowed-user-id/followers/123',
          });

          expect(deleteDocumentSpy).toHaveBeenCalledWith({
            reference: 'users/123/following/unfollowed-user-id',
          });
        },
      ));
    });

    describe('given current user is undefined', () => {
      it('should handle the error', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          jest.spyOn(MockedAuthService, 'getUser').mockReturnValue(undefined);

          const consoleErrorSpy = jest
            .spyOn(console, 'error')
            .mockImplementation();

          const publicUser = {
            userId: 'unfollowed-user-id',
          } as unknown as PublicUser;

          try {
            await service.unfollowUser(publicUser);
          } catch {
            // Expected to throw
          }

          expect(consoleErrorSpy).toHaveBeenCalledWith(
            'Error unfollowing user:',
            expect.any(Error),
          );
        },
      ));
    });
  });

  describe('fetchFollowers', () => {
    it('should load followers subcollection', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        const mockedSnapshots = [
          { id: 'follower1', data: (): any => ({}) },
          { id: 'follower2', data: (): any => ({}) },
        ];

        const getCollectionSpy = jest
          .spyOn(FirebaseFirestore, 'getCollection')
          .mockResolvedValue({ snapshots: mockedSnapshots } as any);

        const result = await service.fetchFollowers('user-id-123');

        expect(getCollectionSpy).toHaveBeenCalledWith({
          reference: 'users/user-id-123/followers',
        });
        expect(result).toEqual(mockedSnapshots);
      },
    ));

    describe('given an error', () => {
      it('should return an empty array without logging an error', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const consoleErrorSpy = jest
            .spyOn(console, 'error')
            .mockImplementation();

          const refusal = new Error('Failed to fetch followers');
          jest
            .spyOn(FirebaseFirestore, 'getCollection')
            .mockRejectedValue(refusal);

          const result = await service.fetchFollowers('user-id-123');

          // Only the refusal itself: an earlier test's unawaited unfollow
          // can still log into the same spy.
          expect(consoleErrorSpy.mock.calls.flat()).not.toContain(refusal);
          expect(result).toEqual([]);
        },
      ));
    });
  });

  describe('fetchFollowing', () => {
    it('should load following subcollection', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        const mockedSnapshots = [
          { id: 'following1', data: (): any => ({}) },
          { id: 'following2', data: (): any => ({}) },
        ];

        const getCollectionSpy = jest
          .spyOn(FirebaseFirestore, 'getCollection')
          .mockResolvedValue({ snapshots: mockedSnapshots } as any);

        const result = await service.fetchFollowing('user-id-123');

        expect(getCollectionSpy).toHaveBeenCalledWith({
          reference: 'users/user-id-123/following',
        });
        expect(result).toEqual(mockedSnapshots);
      },
    ));

    describe('given an error', () => {
      it('should return an empty array without logging an error', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const consoleErrorSpy = jest
            .spyOn(console, 'error')
            .mockImplementation();

          const refusal = new Error('Failed to fetch following');
          jest
            .spyOn(FirebaseFirestore, 'getCollection')
            .mockRejectedValue(refusal);

          const result = await service.fetchFollowing('user-id-123');

          // Only the refusal itself: an earlier test's unawaited unfollow
          // can still log into the same spy.
          expect(consoleErrorSpy.mock.calls.flat()).not.toContain(refusal);
          expect(result).toEqual([]);
        },
      ));
    });
  });

  describe('isCurrentUserFollowing', () => {
    describe('given current user is in followers list', () => {
      beforeEach(() => {
        TestBed.overrideProvider(AuthService, {
          useValue: {
            ...MockedAuthService,
            getUser: (): any => ({ uid: 'current-user-id' }),
          },
        });
      });

      it('should return true', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const followers = [
            { id: 'follower1' },
            { id: 'current-user-id' },
            { id: 'follower3' },
          ] as any;

          const result = await service.isCurrentUserFollowing(followers);

          expect(result).toBe(true);
        },
      ));
    });

    describe('given current user is not in followers list', () => {
      it('should return false', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          jest
            .spyOn(MockedAuthService, 'getUser')
            .mockReturnValue(Promise.resolve({ uid: 'current-user-id' }));

          const followers = [
            { id: 'follower1' },
            { id: 'follower2' },
            { id: 'follower3' },
          ] as any;

          const result = await service.isCurrentUserFollowing(followers);

          expect(result).toBe(false);
        },
      ));
    });

    describe('given current user is undefined', () => {
      beforeEach(() => {
        TestBed.overrideProvider(AuthService, {
          useValue: {
            ...MockedAuthService,
            authState: (): any => ({ user: undefined }),
          },
        });
      });

      it('should return false if current user is undefined', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          jest.spyOn(MockedAuthService, 'getUser').mockReturnValue(undefined);

          const followers = [
            { id: 'follower1' },
            { id: 'follower2' },
            { id: 'follower3' },
          ] as any;

          const result = await service.isCurrentUserFollowing(followers);

          expect(result).toBe(false);
        },
      ));
    });
  });

  describe('isFollowedByCurrentUser', () => {
    beforeEach(() => {
      // Earlier tests in this file leave the shared MockedAuthService.getUser
      // spied to return undefined; pin it back to a signed-in user here.
      jest
        .spyOn(MockedAuthService, 'getUser')
        .mockReturnValue({ uid: '123', providerData: [] } as any);
    });

    it('should return true when the follower relationship document exists', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        const getDocumentSpy = jest
          .spyOn(FirebaseFirestore, 'getDocument')
          .mockResolvedValue({
            snapshot: { id: '123', data: { followerUid: '123' } },
          } as any);

        const result = await service.isFollowedByCurrentUser('profile-user-id');

        expect(getDocumentSpy).toHaveBeenCalledWith({
          reference: 'users/profile-user-id/followers/123',
        });
        expect(result).toBe(true);
      },
    ));

    it('should return false when the follower relationship document is missing', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest
          .spyOn(FirebaseFirestore, 'getDocument')
          .mockResolvedValue({ snapshot: { data: null } } as any);

        const result = await service.isFollowedByCurrentUser('profile-user-id');

        expect(result).toBe(false);
      },
    ));

    describe('given current user is undefined', () => {
      beforeEach(() => {
        jest.spyOn(MockedAuthService, 'getUser').mockReturnValue(undefined);
      });

      it('should return false without reading Firestore', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const getDocumentSpy = jest.spyOn(FirebaseFirestore, 'getDocument');
          getDocumentSpy.mockClear();

          const result =
            await service.isFollowedByCurrentUser('profile-user-id');

          expect(result).toBe(false);
          expect(getDocumentSpy).not.toHaveBeenCalled();
        },
      ));
    });

    describe('given an error', () => {
      it('should handle the error and return false', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const consoleErrorSpy = jest
            .spyOn(console, 'error')
            .mockImplementation();
          consoleErrorSpy.mockClear();
          jest
            .spyOn(FirebaseFirestore, 'getDocument')
            .mockRejectedValue(new Error('Failed to read follow relationship'));

          const result =
            await service.isFollowedByCurrentUser('profile-user-id');

          expect(consoleErrorSpy).toHaveBeenCalledWith(
            'Error checking follow relationship:',
            expect.any(Error),
          );
          expect(result).toBe(false);
        },
      ));
    });
  });

  describe('fetchFollowersWithDetails', () => {
    beforeEach(() => {
      jest.resetAllMocks();
    });

    describe('given followers found', () => {
      describe('with snapshot in doc', () => {
        it('should fetch followers and their user details', inject(
          [ProfileApiService],
          async (service: ProfileApiService) => {
            const mockedFollowers = [
              { id: 'follower1', name: 'User follower1', userId: 'follower1' },
              { id: 'follower2', name: 'User follower2', userId: 'follower2' },
            ] as any;

            const fetchFollowersSpy = jest
              .spyOn(service, 'fetchFollowers')
              .mockResolvedValue(mockedFollowers);

            const getDocumentSpy = jest
              .spyOn(FirebaseFirestore, 'getDocument')
              .mockImplementation(({ reference }) => {
                const userId = reference.split('/')[1];
                return Promise.resolve({
                  snapshot: {
                    id: userId,
                    data: {
                      ...mockedFollowers.find((f: any) => f.id === userId),
                    },
                  },
                } as any);
              });

            const result =
              await service.fetchFollowersWithDetails('user-id-123');

            expect(fetchFollowersSpy).toHaveBeenCalledWith('user-id-123');
            expect(getDocumentSpy).toHaveBeenCalledTimes(2);
            expect(result).toEqual([
              { id: 'follower1', name: 'User follower1', userId: 'follower1' },
              { id: 'follower2', name: 'User follower2', userId: 'follower2' },
            ]);
          },
        ));
      });

      describe('without snapshot in doc', () => {
        it('should skip follower without snapshot', inject(
          [ProfileApiService],
          async (service: ProfileApiService) => {
            const mockedFollowers = [
              { id: 'follower1', name: 'User follower1', userId: 'follower1' },
              { id: 'follower2', name: 'User follower2', userId: 'follower2' },
            ] as any;

            const fetchFollowersSpy = jest
              .spyOn(service, 'fetchFollowers')
              .mockResolvedValue(mockedFollowers);

            const getDocumentSpy = jest
              .spyOn(FirebaseFirestore, 'getDocument')
              .mockImplementation(({ reference }) => {
                const userId = reference.split('/')[1];
                if (userId === 'follower1') {
                  return Promise.resolve({
                    snapshot: null,
                  } as any);
                }
                return Promise.resolve({
                  snapshot: {
                    id: userId,
                    data: {
                      ...mockedFollowers.find((f: any) => f.id === userId),
                    },
                  },
                } as any);
              });

            const result =
              await service.fetchFollowersWithDetails('user-id-123');

            expect(fetchFollowersSpy).toHaveBeenCalledWith('user-id-123');
            expect(getDocumentSpy).toHaveBeenCalledTimes(2);
            expect(result).toEqual([
              { id: 'follower2', name: 'User follower2', userId: 'follower2' },
            ]);
          },
        ));
      });
    });

    describe('given a private follower (issue #1863)', () => {
      it('should list a stand-in holding the uid alone', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          jest
            .spyOn(service, 'fetchFollowers')
            .mockResolvedValue([{ id: 'private1' }, { id: 'public1' }] as any);

          jest
            .spyOn(FirebaseFirestore, 'getDocument')
            .mockImplementation(({ reference }) =>
              reference === 'users/private1'
                ? Promise.reject(
                    new Error('Missing or insufficient permissions.'),
                  )
                : Promise.resolve({
                    snapshot: {
                      id: 'public1',
                      data: { displayName: 'Mo', public: true },
                    },
                  } as any),
            );

          const result = await service.fetchFollowersWithDetails('user-id-123');

          expect(result).toEqual([
            {
              userId: 'private1',
              public: false,
              displayName: '',
              email: '',
              photoUrl: '',
            },
            { userId: 'public1', displayName: 'Mo', public: true },
          ]);
        },
      ));
    });

    describe('given several followers (issue #1876)', () => {
      it('should read their profiles at once, keeping the list order', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          jest
            .spyOn(service, 'fetchFollowers')
            .mockResolvedValue([{ id: 'slow' }, { id: 'fast' }] as any);

          const pending: ((value: unknown) => void)[] = [];
          const getDocumentSpy = jest
            .spyOn(FirebaseFirestore, 'getDocument')
            .mockImplementation(
              ({ reference }) =>
                new Promise((resolve) =>
                  pending.push(() =>
                    resolve({
                      snapshot: { data: { displayName: reference } },
                    } as any),
                  ),
                ),
            );

          const result = service.fetchFollowersWithDetails('user-id-123');
          for (let i = 0; i < 5; i++) {
            await Promise.resolve();
          }

          // Both reads are out before either has answered.
          expect(getDocumentSpy).toHaveBeenCalledTimes(2);

          pending[1](undefined);
          pending[0](undefined);

          expect(await result).toEqual([
            { displayName: 'users/slow', userId: 'slow' },
            { displayName: 'users/fast', userId: 'fast' },
          ]);
        },
      ));
    });

    describe('given no followers found', () => {
      it('should return empty array', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const fetchFollowersSpy = jest
            .spyOn(service, 'fetchFollowers')
            .mockResolvedValue([]);

          const getDocumentSpy = jest
            .spyOn(FirebaseFirestore, 'getDocument')
            .mockImplementation();

          const result = await service.fetchFollowersWithDetails('user-id-123');

          expect(fetchFollowersSpy).toHaveBeenCalledWith('user-id-123');
          expect(getDocumentSpy).not.toHaveBeenCalled();
          expect(result).toEqual([]);
        },
      ));
    });

    describe('given an error occurs', () => {
      it('should handle the error and return empty array', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const consoleErrorSpy = jest
            .spyOn(console, 'error')
            .mockImplementation();

          jest
            .spyOn(service, 'fetchFollowers')
            .mockRejectedValue(new Error('Failed to fetch followers'));

          const result = await service.fetchFollowersWithDetails('user-id-123');

          expect(consoleErrorSpy).toHaveBeenCalledWith(
            'Error fetching followers with details:',
            expect.any(Error),
          );
          expect(result).toEqual([]);
        },
      ));
    });
  });

  describe('fetchFollowingWithDetails', () => {
    beforeEach(() => {
      jest.resetAllMocks();
    });

    describe('given followings found', () => {
      describe('with data', () => {
        it('should fetch following and their user details', inject(
          [ProfileApiService],
          async (service: ProfileApiService) => {
            const mockedFollowing = [
              { data: { followedUid: 'following1', name: 'User following1' } },
              { data: { followedUid: 'following2', name: 'User following2' } },
            ] as any;

            const fetchFollowingSpy = jest
              .spyOn(service, 'fetchFollowing')
              .mockResolvedValue(mockedFollowing);

            const getDocumentSpy = jest
              .spyOn(FirebaseFirestore, 'getDocument')
              .mockImplementation(({ reference }) => {
                const userId = reference.split('/')[1];
                const { followedUid, ...rest } = mockedFollowing.find(
                  (f: any) => f.data.followedUid === userId,
                ).data;
                return Promise.resolve({
                  snapshot: {
                    id: userId,
                    data: {
                      ...rest,
                      id: followedUid,
                    },
                  },
                } as any);
              });

            const result =
              await service.fetchFollowingWithDetails('user-id-123');

            expect(fetchFollowingSpy).toHaveBeenCalledWith('user-id-123');
            expect(getDocumentSpy).toHaveBeenCalledTimes(2);
            expect(result).toEqual([
              {
                id: 'following1',
                name: 'User following1',
                userId: 'following1',
              },
              {
                id: 'following2',
                name: 'User following2',
                userId: 'following2',
              },
            ]);
          },
        ));
      });

      describe('with no data', () => {
        it('should skip following without data', inject(
          [ProfileApiService],
          async (service: ProfileApiService) => {
            const mockedFollowing = [
              { data: { followedUid: 'following1', name: 'User following1' } },
              { data: null },
            ] as any;

            const fetchFollowingSpy = jest
              .spyOn(service, 'fetchFollowing')
              .mockResolvedValue(mockedFollowing);

            const getDocumentSpy = jest
              .spyOn(FirebaseFirestore, 'getDocument')
              .mockImplementation(({ reference }) => {
                const userId = reference.split('/')[1];
                const { followedUid, ...rest } = mockedFollowing.find(
                  (f: any) => f.data && f.data.followedUid === userId,
                ).data;
                return Promise.resolve({
                  snapshot: {
                    id: userId,
                    data: {
                      ...rest,
                      id: followedUid,
                    },
                  },
                } as any);
              });

            const result =
              await service.fetchFollowingWithDetails('user-id-123');

            expect(fetchFollowingSpy).toHaveBeenCalledWith('user-id-123');
            expect(getDocumentSpy).toHaveBeenCalledTimes(1);
            expect(result).toEqual([
              {
                id: 'following1',
                name: 'User following1',
                userId: 'following1',
              },
            ]);
          },
        ));
      });
    });

    describe('given no followings found', () => {
      it('should return empty array', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const fetchFollowingSpy = jest
            .spyOn(service, 'fetchFollowing')
            .mockResolvedValue([]);

          const getDocumentSpy = jest
            .spyOn(FirebaseFirestore, 'getDocument')
            .mockImplementation();

          const result = await service.fetchFollowingWithDetails('user-id-123');

          expect(fetchFollowingSpy).toHaveBeenCalledWith('user-id-123');
          expect(getDocumentSpy).not.toHaveBeenCalled();
          expect(result).toEqual([]);
        },
      ));
    });

    describe('given an error occurs', () => {
      it('should handle the error and return empty array', inject(
        [ProfileApiService],
        async (service: ProfileApiService) => {
          const consoleErrorSpy = jest
            .spyOn(console, 'error')
            .mockImplementation();

          jest
            .spyOn(service, 'fetchFollowing')
            .mockRejectedValue(new Error('Failed to fetch following'));

          const result = await service.fetchFollowingWithDetails('user-id-123');

          expect(consoleErrorSpy).toHaveBeenCalledWith(
            'Error fetching following with details:',
            expect.any(Error),
          );
          expect(result).toEqual([]);
        },
      ));
    });
  });

  describe('saveProfile (issue #1953)', () => {
    const written = (): Record<string, unknown> => {
      const calls = jest.mocked(FirebaseFirestore.updateDocument).mock.calls;

      return calls[calls.length - 1][0].data as Record<string, unknown>;
    };

    beforeEach(() => {
      jest.spyOn(FirebaseFirestore, 'updateDocument').mockResolvedValue();
    });

    it('marks the photo pending and keeps the current one on show', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        const result = await service.saveProfile(
          { userId: '123', photoUrl: 'current-url' } as PublicUser,
          1700000000000,
        );

        expect(written()).toMatchObject({
          photoStatus: 'pending',
          photoUploadStartedAtTimestamp: 1700000000000,
        });
        // The trigger alone writes the photo (issue #2140).
        expect(written()).not.toHaveProperty('photoUrl');
        expect(result).toMatchObject({
          photoUrl: 'current-url',
          photoStatus: 'pending',
        });
      },
    ));

    it('leaves the photo status alone without an upload', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        await service.saveProfile({
          userId: '123',
          photoUrl: 'current-url',
        } as PublicUser);

        expect(written()).not.toHaveProperty('photoStatus');
      },
    ));

    it('lets a failed write through', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest
          .spyOn(FirebaseFirestore, 'updateDocument')
          .mockRejectedValue(new Error('denied'));

        await expect(
          service.saveProfile({ userId: '123' } as PublicUser),
        ).rejects.toThrow('denied');
      },
    ));
  });

  describe('uploadProfilePhoto', () => {
    it('uploads into the user folder and reports through the callback', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        const callbackFn = jest.fn();
        (uploadBase64ToFirebaseStorage as jest.Mock).mockResolvedValue('path');

        await service.uploadProfilePhoto('123', 'data:photo', callbackFn);

        expect(uploadBase64ToFirebaseStorage).toHaveBeenCalledWith({
          base64: 'data:photo',
          docId: '123',
          collection: 'users',
          callbackFn,
        });
      },
    ));
  });

  describe('findLocalProfilePhoto', () => {
    it('reads the local copy back as a data URL', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest
          .mocked(findLocalUploadedImage)
          .mockResolvedValue({ name: 'users_123.jpg', uri: 'file://copy' });
        jest.mocked(readLocalImageAsDataUrl).mockResolvedValue('data:copy');

        await expect(service.findLocalProfilePhoto('123')).resolves.toBe(
          'data:copy',
        );
        expect(findLocalUploadedImage).toHaveBeenCalledWith('users', '123');
      },
    ));

    it('answers undefined when there is no copy', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest.mocked(findLocalUploadedImage).mockResolvedValue(undefined);

        await expect(
          service.findLocalProfilePhoto('123'),
        ).resolves.toBeUndefined();
      },
    ));
  });

  describe('setProfilePhotoStatus', () => {
    it('writes the status and the start time', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        jest.spyOn(FirebaseFirestore, 'updateDocument').mockResolvedValue();

        await service.setProfilePhotoStatus('123', 'pending', 42);

        expect(FirebaseFirestore.updateDocument).toHaveBeenCalledWith({
          reference: 'users/123',
          data: { photoStatus: 'pending', photoUploadStartedAtTimestamp: 42 },
        });
      },
    ));

    it('reports a failed write instead of throwing', inject(
      [ProfileApiService],
      async (service: ProfileApiService) => {
        const error = new Error('offline');
        jest
          .spyOn(FirebaseFirestore, 'updateDocument')
          .mockRejectedValue(error);

        await service.setProfilePhotoStatus('123', 'failed');

        expect(MockedErrorHandler.handleError).toHaveBeenCalledWith(error);
      },
    ));
  });
});
