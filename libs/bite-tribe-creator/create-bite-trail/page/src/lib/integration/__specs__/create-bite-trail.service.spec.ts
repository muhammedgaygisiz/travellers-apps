import { TestBed } from '@angular/core/testing';
import { CreateBiteTrailService } from '../create-bite-trail.service';
import { CreateBiteTrailDataAccessService } from 'bite-tribe-creator/create-bite-trail-data-access';
import { LoadingController, NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { BiteTrail } from 'model';
import { ToastService } from 'toast';
import type { Mock, Mocked } from 'vitest';

vi.mock('bite-tribe-creator/create-bite-trail-data-access');

describe('CreateBiteTrailService', () => {
  let service: CreateBiteTrailService;
  let dataAccessMock: Mocked<CreateBiteTrailDataAccessService>;
  let navControllerMock: { navigateBack: Mock };
  let toastMock: { present: Mock };
  let loading: { present: Mock; dismiss: Mock };

  beforeEach(() => {
    const mockResource = { value: vi.fn().mockReturnValue(undefined) };

    dataAccessMock = {
      bites: mockResource,
      owner: mockResource,
      createBiteTrail: vi.fn().mockResolvedValue(undefined),
      updateBiteTrail: vi.fn().mockResolvedValue(undefined),
      editedBiteTrailId: { set: vi.fn() },
    } as unknown as Mocked<CreateBiteTrailDataAccessService>;

    navControllerMock = { navigateBack: vi.fn() };

    toastMock = { present: vi.fn().mockResolvedValue(undefined) };
    loading = {
      present: vi.fn().mockResolvedValue(undefined),
      dismiss: vi.fn().mockResolvedValue(true),
    };

    TestBed.configureTestingModule({
      providers: [
        CreateBiteTrailService,
        {
          provide: CreateBiteTrailDataAccessService,
          useValue: dataAccessMock,
        },
        {
          provide: NavController,
          useValue: navControllerMock,
        },
        {
          provide: ToastService,
          useValue: toastMock,
        },
        {
          provide: LoadingController,
          useValue: { create: vi.fn().mockResolvedValue(loading) },
        },
        {
          provide: TranslocoService,
          useValue: { translate: (key: string): string => `[${key}]` },
        },
      ],
    });

    service = TestBed.inject(CreateBiteTrailService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('bites', () => {
    it('should expose bites from dataAccess', () => {
      expect(service.bites).toBe(dataAccessMock.bites);
    });
  });

  describe('owner', () => {
    it('should expose owner from dataAccess', () => {
      expect(service.owner).toBe(dataAccessMock.owner);
    });
  });

  describe('submitBiteTrail', () => {
    const trailData: Omit<
      BiteTrail,
      | 'id'
      | 'createdAt'
      | 'createdAtTimestamp'
      | 'updatedAt'
      | 'updatedAtTimestamp'
    > = {
      ownerId: 'org-1',
      ownerName: 'My Org',
      ownerImagePath: 'photo.jpg',
      name: 'My Trail',
      biteIds: ['bite-1'],
      imagePath: '',
      location: 'Berlin',
      description: 'A trail',
      price: 0,
      currency: 'EUR',
    };

    it('should call dataAccess.createBiteTrail with the trail data', async () => {
      await service.submitBiteTrail(trailData);

      expect(dataAccessMock.createBiteTrail).toHaveBeenCalledWith(trailData);
    });

    it('should navigate back after creating bite trail', async () => {
      await service.submitBiteTrail(trailData);

      expect(navControllerMock.navigateBack).toHaveBeenCalledWith([
        '/bite-trails',
      ]);
    });

    it('should show success toast after creating bite trail', async () => {
      await service.submitBiteTrail(trailData);

      expect(toastMock.present).toHaveBeenCalledWith({
        messageKey: 'bite-trail-created',
        outcome: 'success',
      });
    });

    it('holds a modal while it saves, and lets go of it afterwards', async () => {
      await service.submitBiteTrail(trailData);

      expect(loading.present).toHaveBeenCalled();
      expect(loading.dismiss).toHaveBeenCalled();
    });

    it('ignores a second submit while the first is saving', async () => {
      let finish: (value: undefined) => void = () => undefined;
      dataAccessMock.createBiteTrail.mockImplementation(
        () => new Promise((resolve) => (finish = resolve)),
      );

      const first = service.submitBiteTrail(trailData);
      await service.submitBiteTrail(trailData);
      await Promise.resolve();
      await Promise.resolve();
      finish(undefined);
      await first;

      expect(dataAccessMock.createBiteTrail).toHaveBeenCalledTimes(1);
    });

    // GitHub issue #2141: only the image check publishes the photo.
    describe('with a photo', () => {
      const withPhoto = { ...trailData, image: 'data:image/png;base64,abc' };

      it('says the photo is still being checked when the check has not answered', async () => {
        dataAccessMock.createBiteTrail = vi.fn().mockResolvedValue(undefined);

        await service.submitBiteTrail(withPhoto);

        expect(toastMock.present).toHaveBeenCalledWith({
          messageKey: 'bite-trail-created-photo-checking',
          outcome: 'success',
        });
      });

      it('says the trail was created when the check passed its photo', async () => {
        dataAccessMock.createBiteTrail = vi.fn().mockResolvedValue({
          imageStatus: 'uploaded',
          imagePath: 'https://example.test/trail.jpg',
        });

        await service.submitBiteTrail(withPhoto);

        expect(toastMock.present).toHaveBeenCalledWith({
          messageKey: 'bite-trail-created',
          outcome: 'success',
        });
      });

      it('says why the check refused the photo', async () => {
        dataAccessMock.createBiteTrail = vi.fn().mockResolvedValue({
          imageStatus: 'refused',
          imageRefusalCategory: 'violence',
        });

        await service.submitBiteTrail(withPhoto);

        expect(toastMock.present).toHaveBeenCalledWith({
          message:
            '[bite-trail-created-photo-refused] [photo-refused-reason-violence]',
          outcome: 'failure',
        });
        expect(navControllerMock.navigateBack).toHaveBeenCalled();
      });
    });

    it('should show error toast and not navigate when createBiteTrail fails', async () => {
      dataAccessMock.createBiteTrail = vi
        .fn()
        .mockRejectedValue(new Error('Firebase error'));

      await service.submitBiteTrail(trailData);

      expect(toastMock.present).toHaveBeenCalledWith({
        messageKey: 'something-went-wrong-please-try-again',
        outcome: 'failure',
      });
      expect(navControllerMock.navigateBack).not.toHaveBeenCalled();
      expect(loading.dismiss).toHaveBeenCalled();
    });
  });

  describe('submitBiteTrailEdit (issue #2372)', () => {
    const edit = {
      name: 'Renamed',
      description: '',
      location: 'Munich',
      price: 0,
      currency: 'EUR',
      biteIds: ['bite-2', 'bite-1'],
    };

    it('points the edit page at a trail', () => {
      service.editBiteTrail('trail-1');

      expect(dataAccessMock.editedBiteTrailId.set).toHaveBeenCalledWith(
        'trail-1',
      );
    });

    it('saves the edit, says so and goes back to the list', async () => {
      await service.submitBiteTrailEdit('trail-1', edit, undefined);

      expect(dataAccessMock.updateBiteTrail).toHaveBeenCalledWith(
        'trail-1',
        edit,
        undefined,
      );
      expect(toastMock.present).toHaveBeenCalledWith({
        messageKey: 'bite-trail-updated',
        outcome: 'success',
      });
      expect(navControllerMock.navigateBack).toHaveBeenCalledWith([
        '/bite-trails',
      ]);
      expect(loading.dismiss).toHaveBeenCalled();
    });

    it('says a replacement photo is still being checked', async () => {
      await service.submitBiteTrailEdit('trail-1', edit, 'data:image/png;x');

      expect(toastMock.present).toHaveBeenCalledWith({
        messageKey: 'bite-trail-updated-photo-checking',
        outcome: 'success',
      });
    });

    it('says why a replacement photo was refused', async () => {
      dataAccessMock.updateBiteTrail = vi.fn().mockResolvedValue({
        imageStatus: 'refused',
        imageRefusalCategory: 'violence',
      });

      await service.submitBiteTrailEdit('trail-1', edit, 'data:image/png;x');

      expect(toastMock.present).toHaveBeenCalledWith({
        message:
          '[bite-trail-updated-photo-refused] [photo-refused-reason-violence]',
        outcome: 'failure',
      });
    });

    it('ignores a second save while the first is saving', async () => {
      let finish: (value: undefined) => void = () => undefined;
      dataAccessMock.updateBiteTrail = vi.fn(
        () => new Promise<undefined>((resolve) => (finish = resolve)),
      );

      const first = service.submitBiteTrailEdit('trail-1', edit, undefined);
      await service.submitBiteTrailEdit('trail-1', edit, undefined);
      await Promise.resolve();
      await Promise.resolve();
      finish(undefined);
      await first;

      expect(dataAccessMock.updateBiteTrail).toHaveBeenCalledTimes(1);
    });

    it('says the save failed and stays on the form', async () => {
      dataAccessMock.updateBiteTrail = vi
        .fn()
        .mockRejectedValue(new Error('denied'));

      await service.submitBiteTrailEdit('trail-1', edit, undefined);

      expect(toastMock.present).toHaveBeenCalledWith({
        messageKey: 'something-went-wrong-please-try-again',
        outcome: 'failure',
      });
      expect(navControllerMock.navigateBack).not.toHaveBeenCalled();
      expect(loading.dismiss).toHaveBeenCalled();
    });
  });
});
