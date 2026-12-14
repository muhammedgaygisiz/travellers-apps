import { SettingsApiService } from '../settings-api.service';
import { TestBed, inject } from '@angular/core/testing';
import { AuthService } from 'ta-firestore';
import { of } from 'rxjs';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import * as loadFn from '../utils/load-settings-by-user-id';
import type { MockInstance } from 'vitest';

vi.mock('../utils/load-settings-by-user-id', () => ({
  loadSettingsByUserId: vi.fn(),
}));

const MockedAuthService = {
  getUser: (): any => ({ uid: '123' }),
  isLoggedIn$: of(false),
};

describe(SettingsApiService.name, () => {
  const mockDate = new Date('2024-03-15T12:00:00Z');

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(mockDate);
    TestBed.configureTestingModule({
      providers: [{ provide: AuthService, useValue: MockedAuthService }],
    });
  });

  it('should create', inject(
    [SettingsApiService],
    (service: SettingsApiService) => {
      expect(service).toBeTruthy();
    },
  ));

  describe('loadSettingsByUserId', () => {
    describe('given a user', () => {
      afterEach(() => {
        vi.clearAllMocks();
      });

      describe('with uid', () => {
        it('should call loadSettingsByUserId', inject(
          [SettingsApiService],
          async (service: SettingsApiService) => {
            const loadSettingsByUserIdSpy = vi
              .spyOn(loadFn, 'loadSettingsByUserId')
              .mockResolvedValue({ theme: 'dark' } as any);

            const settings = await service.loadSettingsByUserId();

            expect(loadSettingsByUserIdSpy).toHaveBeenCalledWith('123');
            expect(settings).toEqual({ theme: 'dark' });
          },
        ));
      });

      describe('without uid', () => {
        beforeEach(() => {
          vi.spyOn(MockedAuthService, 'getUser').mockReturnValue(null);
        });

        it('should return empty settings', inject(
          [SettingsApiService],
          async (service: SettingsApiService) => {
            const loadSettingsByUserIdSpy = vi.spyOn(
              loadFn,
              'loadSettingsByUserId',
            );

            const settings = await service.loadSettingsByUserId();

            expect(loadSettingsByUserIdSpy).not.toHaveBeenCalled();
            expect(settings).toEqual({} as any);
          },
        ));
      });
    });
  });

  describe('saveSettings', () => {
    describe('given a user', () => {
      describe('with uid', () => {
        let setDocumentSpy: MockInstance;

        beforeEach(() => {
          setDocumentSpy = vi
            .spyOn(FirebaseFirestore, 'setDocument')
            .mockResolvedValue();

          vi.spyOn(MockedAuthService, 'getUser').mockReturnValue({
            uid: '123',
          });
        });

        it('should call FirebaseFirestore.setDocument', inject(
          [SettingsApiService],
          async (service: SettingsApiService) => {
            const settingsToSave = {
              theme: 'light',
              notificationsEnabled: false,
            };

            await service.saveSettings(settingsToSave);

            expect(setDocumentSpy).toHaveBeenCalledWith({
              reference: 'settings/123',
              data: {
                theme: 'light',
                notificationsEnabled: false,
                updatedAt: mockDate.toISOString(),
              },
            });
          },
        ));
      });

      describe('without uid', () => {
        beforeEach(() => {
          vi.clearAllMocks();

          vi.spyOn(MockedAuthService, 'getUser').mockReturnValue(null);
        });

        it('should not call FirebaseFirestore.setDocument', inject(
          [SettingsApiService],
          async (service: SettingsApiService) => {
            const setDocumentSpy = vi.spyOn(FirebaseFirestore, 'setDocument');

            const settingsToSave = {
              theme: 'light',
              notificationsEnabled: false,
            };

            await service.saveSettings(settingsToSave);

            expect(setDocumentSpy).not.toHaveBeenCalled();
          },
        ));
      });
    });

    describe('given no user', () => {
      it('should not call FirebaseFirestore.setDocument', inject(
        [SettingsApiService],
        async (service: SettingsApiService) => {
          vi.spyOn(MockedAuthService, 'getUser').mockReturnValue(null);
          const setDocumentSpy = vi.spyOn(FirebaseFirestore, 'setDocument');

          const settingsToSave = {
            theme: 'light',
            notificationsEnabled: false,
          };

          await service.saveSettings(settingsToSave);

          expect(setDocumentSpy).not.toHaveBeenCalled();
        },
      ));
    });

    describe('given an error', () => {
      beforeEach(() => {
        vi.spyOn(FirebaseFirestore, 'setDocument').mockImplementation(() => {
          throw new Error('Firestore error');
        });

        vi.spyOn(MockedAuthService, 'getUser').mockReturnValue({ uid: '123' });
      });

      it('should handle the error', inject(
        [SettingsApiService],
        async (service: SettingsApiService) => {
          const consoleErrorSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => undefined);

          const settingsToSave = {
            theme: 'light',
            notificationsEnabled: false,
          };

          try {
            await service.saveSettings(settingsToSave);
          } catch {
            // Expected to throw
          }

          expect(consoleErrorSpy).toHaveBeenCalledWith(
            'Error saving settings:',
            expect.any(Error),
          );
        },
      ));
    });
  });

  describe('mergeSettings', () => {
    it('merges the given fields into the document instead of replacing it', inject(
      [SettingsApiService],
      async (service: SettingsApiService) => {
        const setDocumentSpy = vi
          .spyOn(FirebaseFirestore, 'setDocument')
          .mockResolvedValue();

        await service.mergeSettings({
          followSuggestionsDismissedAt: '2024-03-15T12:00:00.000Z',
        });

        expect(setDocumentSpy).toHaveBeenCalledWith({
          reference: 'settings/123',
          data: {
            followSuggestionsDismissedAt: '2024-03-15T12:00:00.000Z',
            updatedAt: '2024-03-15T12:00:00.000Z',
          },
          merge: true,
        });
      },
    ));

    describe('without a signed-in user', () => {
      beforeEach(() => {
        TestBed.overrideProvider(AuthService, {
          useValue: { ...MockedAuthService, getUser: (): unknown => undefined },
        });
      });

      it('writes nothing', inject(
        [SettingsApiService],
        async (service: SettingsApiService) => {
          const setDocumentSpy = vi
            .spyOn(FirebaseFirestore, 'setDocument')
            .mockClear();

          await service.mergeSettings({
            followSuggestionsDismissedAt: '2024-03-15T12:00:00.000Z',
          });

          expect(setDocumentSpy).not.toHaveBeenCalled();
        },
      ));
    });
  });
});
