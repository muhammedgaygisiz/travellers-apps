import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { NavController } from '@ionic/angular/standalone';
import { BiteTrailsDataAccessService } from 'bite-tribe-creator/bite-trails-data-access';
import { BiteTrailsService } from '../bite-trails.service';
import { BiteTrailsContainer } from '../bite-trails-container';
import { ToastService } from 'toast';

jest.mock('bite-tribe-creator/bite-trails-data-access', () => ({
  BiteTrailsDataAccessService: class BiteTrailsDataAccessService {},
}));

describe(BiteTrailsService.name, () => {
  const dataAccess = {
    biteTrails: { reload: jest.fn() },
    biteTrailsValue: signal([]),
    isAuthenticated: signal(true),
    logout: jest.fn(),
    deleteBiteTrail: jest.fn(),
  };
  const navController = { navigateForward: jest.fn() };
  const toast = { present: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: BiteTrailsDataAccessService, useValue: dataAccess },
        { provide: NavController, useValue: navController },
        { provide: ToastService, useValue: toast },
      ],
    });
  });

  it('opens the create page', () => {
    TestBed.inject(BiteTrailsService).createBiteTrailClicked();

    expect(navController.navigateForward).toHaveBeenCalledWith([
      'create-bite-trail',
    ]);
  });

  it('opens a trail in edit mode (issue #2372)', () => {
    TestBed.inject(BiteTrailsService).editBiteTrailClicked('trail-1');

    expect(navController.navigateForward).toHaveBeenCalledWith([
      'edit-bite-trail',
      'trail-1',
    ]);
  });

  it('signs out through the data access', () => {
    TestBed.inject(BiteTrailsService).logout();

    expect(dataAccess.logout).toHaveBeenCalled();
  });

  // The page stays alive under the create page, so a trail just made has to
  // be read again on the way back.
  it('re-reads the trails each time the page is entered', () => {
    const container = TestBed.runInInjectionContext(
      () => new BiteTrailsContainer(),
    );

    container.ionViewWillEnter();

    expect(dataAccess.biteTrails.reload).toHaveBeenCalled();
  });

  describe('deleting a trail (issue #2373)', () => {
    it('deletes the trail, re-reads the list and says so', async () => {
      dataAccess.deleteBiteTrail.mockResolvedValue(undefined);

      await TestBed.inject(BiteTrailsService).deleteBiteTrail('trail-1');

      expect(dataAccess.deleteBiteTrail).toHaveBeenCalledWith('trail-1');
      expect(dataAccess.biteTrails.reload).toHaveBeenCalled();
      expect(toast.present).toHaveBeenCalledWith({
        messageKey: 'bite-trail-deleted',
        outcome: 'success',
      });
    });

    it('says the delete failed and keeps the list as it is', async () => {
      dataAccess.deleteBiteTrail.mockRejectedValue(new Error('denied'));

      await TestBed.inject(BiteTrailsService).deleteBiteTrail('trail-1');

      expect(dataAccess.biteTrails.reload).not.toHaveBeenCalled();
      expect(toast.present).toHaveBeenCalledWith({
        messageKey: 'something-went-wrong-please-try-again',
        outcome: 'failure',
      });
    });
  });
});
