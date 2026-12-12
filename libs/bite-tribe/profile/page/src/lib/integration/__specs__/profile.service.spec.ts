import { VendorSharingService } from 'bite-tribe/vendor-sharing-data-access';
import { ContentRefusedError } from 'utils';
import { TestBed } from '@angular/core/testing';
import { provideMockStore } from '@ngrx/store/testing';
import { TranslocoService } from '@jsverse/transloco';
import { ProfileService } from '../profile.service';
import { ProfileDataAccessService } from 'bite-tribe/profile-data-access';
import { BiteDataAccessService } from 'bite-tribe/bite-data-access';
import { LocalImagePickerService } from 'bite-tribe-common/bite';
import { NavController } from '@ionic/angular/standalone';
import { ToastService } from 'toast';
import { EmailVerificationService } from 'bite-tribe/email-verification-data-access';
import { Bite, PublicUser } from 'model';
import { AnalyticsService } from 'ta-firestore';
import { provideRouter, Router } from '@angular/router';
import { Location } from '@angular/common';
import { signal } from '@angular/core';

const logEvent = jest.fn();

const emailVerificationMock = {
  promptVisible: jest.fn(() => false),
  resendRunning: jest.fn(() => false),
  trackPromptShown: jest.fn(),
  resend: jest.fn().mockResolvedValue(undefined),
};

const toastPresent = jest.fn().mockResolvedValue(undefined);
const toastServiceMock = { present: toastPresent };

class Mock {
  logout = jest.fn();
  navigateForward = jest.fn();
  submitLikeClick = jest.fn();
  submitFollowClick = jest.fn();
  savePublicProfile = jest.fn().mockResolvedValue(undefined);
  retryProfilePhotoUpload = jest.fn().mockResolvedValue(true);
  submitUnfollowClick = jest.fn();
  submitWithdrawFollowRequestClick = jest.fn();
  reportUser = jest.fn();
  claimDisplayName = jest.fn().mockResolvedValue({
    displayName: '',
    normalizedDisplayName: '',
  });
  myUser = jest.fn((): PublicUser | undefined => undefined);
  isAuthenticated = jest.fn(() => false);
  pendingFollowRequests = { reload: jest.fn() };
  pendingFollowRequestCount = jest.fn(() => 0);
}

const mockBiteDataAccessService = {
  findLocalImageForBite: jest.fn().mockResolvedValue(undefined),
  retryImageUpload: jest.fn().mockResolvedValue(undefined),
};

const mockLocalImagePicker = {
  pick: jest.fn().mockResolvedValue(undefined),
};

const vendorSharingMock = {
  mobileVendors: signal([]),
  sharing: signal(undefined),
  starting: signal(undefined),
  problem: signal(undefined),
  stalled: signal(false),
  background: signal(false),
  backgroundStarting: signal(false),
  reloadMobileVendors: jest.fn(),
  setBackground: jest.fn().mockResolvedValue(undefined),
  start: jest.fn().mockResolvedValue(undefined),
  stop: jest.fn().mockResolvedValue(undefined),
};

describe(ProfileService.name, () => {
  let service: ProfileService;
  let profileDataAccessService: ProfileDataAccessService;

  beforeEach(() => {
    emailVerificationMock.promptVisible.mockReturnValue(false);
    emailVerificationMock.trackPromptShown.mockReset();
    emailVerificationMock.resend.mockReset().mockResolvedValue(undefined);
    toastPresent.mockClear();

    TestBed.configureTestingModule({
      providers: [
        {
          provide: BiteDataAccessService,
          useValue: mockBiteDataAccessService,
        },
        {
          provide: LocalImagePickerService,
          useValue: mockLocalImagePicker,
        },
        ProfileService,
        NavController,
        { provide: ProfileDataAccessService, useClass: Mock },
        { provide: EmailVerificationService, useValue: emailVerificationMock },
        { provide: ToastService, useValue: toastServiceMock },
        { provide: AnalyticsService, useValue: { logEvent } },
        { provide: VendorSharingService, useValue: vendorSharingMock },
        {
          provide: TranslocoService,
          useValue: { translate: jest.fn((key: string): string => key) },
        },
        provideMockStore(),
        provideRouter([]),
      ],
    }).compileComponents();
    service = TestBed.inject(ProfileService);
    profileDataAccessService = TestBed.inject(ProfileDataAccessService);
    // A save ends in a navigation, which an empty router cannot resolve.
    jest
      .spyOn(service['navController'], 'navigateBack')
      .mockResolvedValue(true);
  });

  it('should create the service', () => {
    expect(service).toBeTruthy();
  });

  describe('isMyProfileLoading', () => {
    it('should be loading while an authenticated user has no profile yet', () => {
      (profileDataAccessService.isAuthenticated as jest.Mock).mockReturnValue(
        true,
      );
      (profileDataAccessService.myUser as jest.Mock).mockReturnValue(undefined);

      expect(service.isMyProfileLoading()).toBe(true);
    });

    it('should not be loading once the profile arrived', () => {
      (profileDataAccessService.isAuthenticated as jest.Mock).mockReturnValue(
        true,
      );
      (profileDataAccessService.myUser as jest.Mock).mockReturnValue({
        displayName: 'Mo',
      } as PublicUser);

      expect(service.isMyProfileLoading()).toBe(false);
    });

    it('should not be loading when the user is not authenticated', () => {
      (profileDataAccessService.isAuthenticated as jest.Mock).mockReturnValue(
        false,
      );
      (profileDataAccessService.myUser as jest.Mock).mockReturnValue(undefined);

      expect(service.isMyProfileLoading()).toBe(false);
    });
  });

  describe('logout', () => {
    it('should call logout on dataAccess', () => {
      const logoutSpy = jest.spyOn(profileDataAccessService, 'logout');
      service.logout();
      expect(logoutSpy).toHaveBeenCalled();
    });
  });

  describe('goToSettings', () => {
    it('should navigate to settings', () => {
      const navigateSpy = jest
        .spyOn(service['navController'], 'navigateForward')
        .mockImplementation();
      service.gotoSettings();
      expect(navigateSpy).toHaveBeenCalledWith(['settings']);
    });
  });

  describe('gotoMyBucketlists', () => {
    it('should navigate to my-bucketlists', () => {
      const navigateSpy = jest
        .spyOn(service['navController'], 'navigateForward')
        .mockImplementation();
      service.gotoMyBucketlists();
      expect(navigateSpy).toHaveBeenCalledWith(['my-bucketlists']);
    });
  });

  describe('gotoMyBites', () => {
    it('should navigate to my-bites', () => {
      const navigateSpy = jest
        .spyOn(service['navController'], 'navigateForward')
        .mockImplementation();
      service.gotoMyBites();
      expect(navigateSpy).toHaveBeenCalledWith(['my-bites']);
    });
  });

  // GitHub issue #2165.
  describe('follow requests', () => {
    it('opens the follow requests page', () => {
      const navigateSpy = jest
        .spyOn(service['navController'], 'navigateForward')
        .mockImplementation();
      service.gotoFollowRequests();
      expect(navigateSpy).toHaveBeenCalledWith(['follow-requests']);
    });

    it('counts the pending requests again', () => {
      service.refreshPendingFollowRequests();
      expect(
        profileDataAccessService.pendingFollowRequests.reload,
      ).toHaveBeenCalled();
    });
  });

  describe('gotoEditProfile', () => {
    it('should navigate to edit-profile', () => {
      const navigateSpy = jest
        .spyOn(service['navController'], 'navigateForward')
        .mockImplementation();
      service.gotoEditProfile();
      expect(navigateSpy).toHaveBeenCalledWith(['edit-profile']);
    });
  });

  describe('gotoMyProfileClicked', () => {
    it('should navigate to my-profile', () => {
      const navigateSpy = jest
        .spyOn(service['navController'], 'navigateForward')
        .mockImplementation();
      service.gotoMyProfileClicked();
      expect(navigateSpy).toHaveBeenCalledWith(['my-profile']);
    });
  });

  describe('likeButtonClicked', () => {
    it('should call submitLikeClick on dataAccess with correct parameters', () => {
      const likeClick = { likeType: 'like', biteId: '123' };
      const submitLikeClickSpy = jest.spyOn(
        profileDataAccessService,
        'submitLikeClick',
      );
      service.likeButtonClicked(likeClick);
      expect(submitLikeClickSpy).toHaveBeenCalledWith(likeClick);
    });
  });

  describe('biteClicked', () => {
    it('should navigate to the correct bite', () => {
      const bite = { id: 'bite123' } as unknown as Bite;
      const navigateSpy = jest
        .spyOn(service['navController'], 'navigateForward')
        .mockImplementation();
      service.biteClicked(bite);
      expect(navigateSpy).toHaveBeenCalledWith(['bite', 'bite123']);
    });
  });

  describe('saveProfile', () => {
    it('should save the profile without claiming when the display name is unchanged', async () => {
      const publicUser = { id: 'user123' } as unknown as PublicUser;
      const savePublicProfileSpy = jest.spyOn(
        profileDataAccessService,
        'savePublicProfile',
      );
      const claimSpy = jest.spyOn(profileDataAccessService, 'claimDisplayName');

      await service.saveProfile(publicUser);

      expect(claimSpy).not.toHaveBeenCalled();
      expect(savePublicProfileSpy).toHaveBeenCalledWith(publicUser);
    });

    it('should claim a changed display name before saving', async () => {
      const publicUser = { displayName: 'NewName' } as unknown as PublicUser;
      const savePublicProfileSpy = jest.spyOn(
        profileDataAccessService,
        'savePublicProfile',
      );
      const claimSpy = jest.spyOn(profileDataAccessService, 'claimDisplayName');

      await service.saveProfile(publicUser);

      expect(claimSpy).toHaveBeenCalledWith('NewName');
      expect(savePublicProfileSpy).toHaveBeenCalledWith(publicUser);
    });

    it('should show a localized error and not save when the display name is taken', async () => {
      const publicUser = { displayName: 'Taken' } as unknown as PublicUser;
      jest
        .spyOn(profileDataAccessService, 'claimDisplayName')
        .mockRejectedValueOnce({ message: 'display_name_taken' });
      const savePublicProfileSpy = jest.spyOn(
        profileDataAccessService,
        'savePublicProfile',
      );

      await service.saveProfile(publicUser);

      expect(savePublicProfileSpy).not.toHaveBeenCalled();
      expect(toastPresent).toHaveBeenCalledWith({
        messageKey: 'display-name-already-taken',
        outcome: 'failure',
      });
    });

    /** Issue #1610: refused text says so rather than "could not be saved". */
    it('says a refused display name broke the guidelines, and saves nothing', async () => {
      const publicUser = { displayName: 'Bad' } as unknown as PublicUser;
      jest
        .spyOn(profileDataAccessService, 'claimDisplayName')
        .mockRejectedValueOnce({ message: 'display_name_refused' });
      const savePublicProfileSpy = jest.spyOn(
        profileDataAccessService,
        'savePublicProfile',
      );

      await service.saveProfile(publicUser);

      expect(savePublicProfileSpy).not.toHaveBeenCalled();
      expect(toastPresent).toHaveBeenCalledWith({
        messageKey: 'content-refused',
        outcome: 'failure',
      });
    });

    it('says refused profile text broke the guidelines', async () => {
      jest
        .spyOn(profileDataAccessService, 'savePublicProfile')
        .mockRejectedValueOnce(new ContentRefusedError('about'));

      await service.saveProfile({ userId: 'user123' } as PublicUser);

      expect(toastPresent).toHaveBeenCalledWith({
        messageKey: 'content-refused',
        outcome: 'failure',
      });
    });

    /** GitHub issue #1953. */
    describe('leaving Edit Profile', () => {
      const givenPreviousNavigation = (hasPrevious: boolean): void => {
        const router = TestBed.inject(Router);
        jest
          .spyOn(router, 'lastSuccessfulNavigation', 'get')
          .mockReturnValue(
            signal(
              hasPrevious
                ? ({ previousNavigation: {} } as never)
                : ({ previousNavigation: null } as never),
            ),
          );
      };

      it('goes back once the profile is written', async () => {
        givenPreviousNavigation(true);
        const backSpy = jest
          .spyOn(TestBed.inject(Location), 'back')
          .mockImplementation();

        await service.saveProfile({ userId: 'user123' } as PublicUser);

        expect(backSpy).toHaveBeenCalled();
      });

      it('opens the own profile when Edit Profile was the first page', async () => {
        givenPreviousNavigation(false);
        const backSpy = jest
          .spyOn(TestBed.inject(Location), 'back')
          .mockImplementation();
        const navigateBackSpy = jest
          .spyOn(service['navController'], 'navigateBack')
          .mockResolvedValue(true);

        await service.saveProfile({ userId: 'user123' } as PublicUser);

        expect(backSpy).not.toHaveBeenCalled();
        expect(navigateBackSpy).toHaveBeenCalledWith(['my-profile']);
      });

      it('stays on the form and says so when the write fails', async () => {
        jest
          .spyOn(profileDataAccessService, 'savePublicProfile')
          .mockRejectedValueOnce(new Error('denied'));
        const backSpy = jest
          .spyOn(TestBed.inject(Location), 'back')
          .mockImplementation();
        jest.spyOn(console, 'error').mockImplementation();

        await service.saveProfile({ userId: 'user123' } as PublicUser);

        expect(backSpy).not.toHaveBeenCalled();
        expect(toastPresent).toHaveBeenCalledWith({
          messageKey: 'profile-could-not-be-saved',
          outcome: 'failure',
        });
        expect(service.profileSaving()).toBe(false);
      });

      it('marks the save as running until it is written', async () => {
        givenPreviousNavigation(true);
        jest.spyOn(TestBed.inject(Location), 'back').mockImplementation();
        let finishWrite = (): void => undefined;
        jest
          .spyOn(profileDataAccessService, 'savePublicProfile')
          .mockReturnValueOnce(
            new Promise<void>((resolve) => (finishWrite = resolve)),
          );

        const saving = service.saveProfile({ userId: 'user123' } as PublicUser);
        await Promise.resolve();

        expect(service.profileSaving()).toBe(true);

        finishWrite();
        await saving;

        expect(service.profileSaving()).toBe(false);
      });
    });
  });

  /** GitHub issue #1953. */
  describe('retryProfilePhotoUpload', () => {
    it('sends the photo again', async () => {
      const navigateSpy = jest
        .spyOn(service['navController'], 'navigateForward')
        .mockImplementation();

      await service.retryProfilePhotoUpload();

      expect(
        profileDataAccessService.retryProfilePhotoUpload,
      ).toHaveBeenCalled();
      expect(navigateSpy).not.toHaveBeenCalled();
    });

    it('has the photo chosen again when this device no longer holds it', async () => {
      jest
        .spyOn(profileDataAccessService, 'retryProfilePhotoUpload')
        .mockResolvedValueOnce(false);
      const navigateSpy = jest
        .spyOn(service['navController'], 'navigateForward')
        .mockImplementation();

      await service.retryProfilePhotoUpload();

      expect(navigateSpy).toHaveBeenCalledWith(['edit-profile']);
    });

    /** GitHub issue #2140. */
    it('opens the photo picker for a photo the check refused', async () => {
      // The service holds the mock's `myUser` itself, so it is stubbed in
      // place rather than replaced.
      jest.mocked(profileDataAccessService.myUser).mockReturnValueOnce({
        userId: 'me',
        photoStatus: 'refused',
      } as PublicUser);
      jest
        .spyOn(profileDataAccessService, 'retryProfilePhotoUpload')
        .mockResolvedValueOnce(false);
      const navigateSpy = jest
        .spyOn(service['navController'], 'navigateForward')
        .mockImplementation();

      await service.retryProfilePhotoUpload();

      expect(navigateSpy).toHaveBeenCalledWith(['edit-profile'], {
        queryParams: { choosePhoto: 'true' },
      });
    });
  });

  describe('followButtonClicked', () => {
    it('should call submitFollowClick on dataAccess with correct parameters', () => {
      const user = { id: 'user123' } as unknown as PublicUser;
      const submitFollowClickSpy = jest.spyOn(
        profileDataAccessService,
        'submitFollowClick',
      );
      service.followButtonClicked(user);
      expect(submitFollowClickSpy).toHaveBeenCalledWith(user);
    });

    it('counts the follow as coming from a profile', () => {
      service.followButtonClicked({
        userId: 'user123',
        public: true,
      } as PublicUser);

      expect(logEvent).toHaveBeenCalledWith('user_followed', {
        entry_point: 'profile',
      });
    });

    // GitHub issue #2164.
    it('counts no follow for a request to a private profile', () => {
      logEvent.mockClear();

      service.followButtonClicked({
        userId: 'user123',
        public: false,
      } as PublicUser);

      expect(logEvent).not.toHaveBeenCalled();
    });
  });

  // GitHub issue #2164.
  describe('withdrawFollowRequestClicked', () => {
    it('hands the withdrawal to dataAccess', () => {
      const user = { userId: 'private-id', public: false } as PublicUser;
      const spy = jest.spyOn(
        profileDataAccessService,
        'submitWithdrawFollowRequestClick',
      );

      service.withdrawFollowRequestClicked(user);

      expect(spy).toHaveBeenCalledWith(user);
    });
  });

  describe('unfollowButtonClicked', () => {
    it('should call submitUnfollowClick on dataAccess with correct parameters', () => {
      const user = { id: 'user123' } as unknown as PublicUser;
      const submitUnfollowClickSpy = jest.spyOn(
        profileDataAccessService,
        'submitUnfollowClick',
      );
      service.unfollowButtonClicked(user);
      expect(submitUnfollowClickSpy).toHaveBeenCalledWith(user);
    });
  });

  /** GitHub issue #1829. */
  describe('reportUser', () => {
    const user = { userId: 'user123' } as PublicUser;

    it('reports the profile and says it was received', async () => {
      const reportSpy = jest
        .spyOn(profileDataAccessService, 'reportUser')
        .mockResolvedValue({ reported: true });

      await service.reportUser({ user, reason: 'impersonation' });

      expect(reportSpy).toHaveBeenCalledWith('user123', 'impersonation');
      expect(toastPresent).toHaveBeenCalledWith({
        messageKey: 'report-profile-sent',
        outcome: 'success',
      });
    });

    it('says a second report was already sent', async () => {
      jest
        .spyOn(profileDataAccessService, 'reportUser')
        .mockResolvedValue({ reported: false });

      await service.reportUser({ user, reason: 'spam' });

      expect(toastPresent).toHaveBeenCalledWith({
        messageKey: 'report-profile-already-sent',
        outcome: 'success',
      });
    });

    it('says the report was not sent when it failed', async () => {
      jest
        .spyOn(profileDataAccessService, 'reportUser')
        .mockRejectedValue(new Error('internal'));
      jest.spyOn(console, 'error').mockImplementation();

      await service.reportUser({ user, reason: 'spam' });

      expect(toastPresent).toHaveBeenCalledWith({
        messageKey: 'report-profile-failed',
        outcome: 'failure',
      });
    });
  });

  /** GitHub issue #1787. */
  describe('the world page', () => {
    beforeEach(() => logEvent.mockClear());

    it('should open the world page of the given profile', () => {
      const navigateSpy = jest
        .spyOn(service['navController'], 'navigateForward')
        .mockImplementation();

      service.gotoWorld('user123');

      expect(navigateSpy).toHaveBeenCalledWith(['world', 'user123']);
    });

    it('should log the page opening with whose profile it is', () => {
      service.trackWorldOpened(true);

      expect(logEvent).toHaveBeenCalledWith('world_globe_open', {
        own_profile: true,
      });
    });

    it('should log a country tap with its code and whether it has Bites', () => {
      service.trackWorldCountryTapped('TH', false, 'list');

      expect(logEvent).toHaveBeenCalledWith('world_globe_country_tap', {
        country_code: 'TH',
        has_bites: false,
        entry_point: 'list',
      });
    });

    it("should count the user's Bites per country", async () => {
      profileDataAccessService.loadBitesByUser = jest
        .fn()
        .mockResolvedValue([
          { countryCode: 'AT' },
          { countryCode: 'AT' },
          { countryCode: 'TH' },
        ]);

      await expect(service.biteCountsByCountry('user123')).resolves.toEqual({
        AT: 2,
        TH: 1,
      });
      expect(profileDataAccessService.loadBitesByUser).toHaveBeenCalledWith(
        'user123',
      );
    });

    it('should log a zoom with the control that made it', () => {
      service.trackWorldZoomed('gesture');

      expect(logEvent).toHaveBeenCalledWith('world_globe_zoom', {
        control: 'gesture',
      });
    });
  });

  describe('gotoFollowers', () => {
    it('should navigate to the correct followers page', () => {
      const userId = 'user123';
      const navigateSpy = jest
        .spyOn(service['navController'], 'navigateForward')
        .mockImplementation();
      service.gotoFollowers(userId);
      expect(navigateSpy).toHaveBeenCalledWith([
        'followers',
        userId,
        'followers',
      ]);
    });
  });

  describe('gotoFollowing', () => {
    it('should navigate to the correct following page', () => {
      const userId = 'user123';
      const navigateSpy = jest
        .spyOn(service['navController'], 'navigateForward')
        .mockImplementation();
      service.gotoFollowing(userId);
      expect(navigateSpy).toHaveBeenCalledWith([
        'followers',
        userId,
        'following',
      ]);
    });
  });

  describe('email verification', () => {
    it('should expose the shared prompt-visible signal', () => {
      expect(service.emailVerificationPromptVisible).toBe(
        emailVerificationMock.promptVisible,
      );
    });

    it('should expose the shared resend-running signal', () => {
      expect(service.emailVerificationResendRunning).toBe(
        emailVerificationMock.resendRunning,
      );
    });

    it('should delegate prompt tracking to the email verification service', () => {
      service.trackEmailVerificationPromptShown('profile_edit');

      expect(emailVerificationMock.trackPromptShown).toHaveBeenCalledWith(
        'profile_edit',
      );
    });

    it('should delegate resend to the email verification service', async () => {
      await service.resendEmailVerification('profile_edit');

      expect(emailVerificationMock.resend).toHaveBeenCalledWith('profile_edit');
    });
  });

  /** GitHub issues #1168 and #2139. */
  describe('retryBiteImageUpload', () => {
    const failedBite = { id: 'bite1', name: 'Pizza' } as Bite;

    beforeEach(() => {
      mockBiteDataAccessService.findLocalImageForBite.mockReset();
      mockBiteDataAccessService.retryImageUpload.mockReset();
      mockLocalImagePicker.pick.mockReset();
    });

    it('re-sends the local copy without asking when the bite still has one', async () => {
      mockBiteDataAccessService.findLocalImageForBite.mockResolvedValue({
        uri: 'file:///bites_bite1.jpg',
        name: 'bites_bite1.jpg',
      });

      await service.retryBiteImageUpload(failedBite);

      expect(
        mockBiteDataAccessService.findLocalImageForBite,
      ).toHaveBeenCalledWith(failedBite);
      expect(mockLocalImagePicker.pick).not.toHaveBeenCalled();
      expect(mockBiteDataAccessService.retryImageUpload).toHaveBeenCalledWith(
        failedBite,
        'file:///bites_bite1.jpg',
      );
    });

    it('asks the user to pick a photo when there is no local copy to re-send', async () => {
      mockBiteDataAccessService.findLocalImageForBite.mockResolvedValue(
        undefined,
      );
      mockLocalImagePicker.pick.mockResolvedValue({
        uri: 'file:///picked.jpg',
        name: 'picked.jpg',
        src: 'picked',
      });

      await service.retryBiteImageUpload(failedBite);

      expect(mockBiteDataAccessService.retryImageUpload).toHaveBeenCalledWith(
        failedBite,
        'file:///picked.jpg',
      );
    });

    it('uploads nothing when the user backs out of the picker', async () => {
      mockBiteDataAccessService.findLocalImageForBite.mockResolvedValue(
        undefined,
      );
      mockLocalImagePicker.pick.mockResolvedValue(undefined);

      await service.retryBiteImageUpload(failedBite);

      expect(mockBiteDataAccessService.retryImageUpload).not.toHaveBeenCalled();
    });
  });

  describe('vendor sharing (GitHub issue #2345)', () => {
    const vendor = { id: 'cart-1', name: 'Bánh Mì Cart' };

    it('should start sharing when the switch is flipped on', () => {
      service.changeVendorSharing({ vendor, share: true });

      expect(vendorSharingMock.start).toHaveBeenCalledWith(vendor);
    });

    it('should stop sharing when the switch is flipped off', () => {
      service.changeVendorSharing({ vendor, share: false });

      expect(vendorSharingMock.stop).toHaveBeenCalled();
    });

    it('should keep sharing in the background with the notification words', () => {
      service.changeVendorBackground({ vendor, share: true });

      expect(vendorSharingMock.setBackground).toHaveBeenCalledWith(true, {
        title: expect.any(String),
        message: expect.any(String),
        stopLabel: expect.any(String),
      });
    });

    it('should switch background sharing off', () => {
      service.changeVendorBackground({ vendor, share: false });

      expect(vendorSharingMock.setBackground).toHaveBeenCalledWith(
        false,
        expect.anything(),
      );
    });

    it('should read the held vendors again on entry', () => {
      service.refreshMobileVendors();

      expect(vendorSharingMock.reloadMobileVendors).toHaveBeenCalled();
    });
  });
});
