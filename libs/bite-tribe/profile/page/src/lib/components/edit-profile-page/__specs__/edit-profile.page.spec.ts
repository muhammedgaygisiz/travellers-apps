import { EditProfilePage } from '../edit-profile.page';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ComponentRef, signal } from '@angular/core';
import { provideIonicAngular } from '@ionic/angular';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import type { PublicUser } from 'model';
import type { OverlayEventDetail } from '@ionic/core';
import { of } from 'rxjs';
import { TranslocoService } from '@jsverse/transloco';
import type { MockInstance } from 'vitest';

vi.mock('heic2any', () => ({}));

addNecessaryIcons();

const MockTranslocoService = {
  translate: vi.fn((key: string): string => key),
  config: {
    reRenderOnLangChange: vi.fn(),
  },
  langChanges$: of(),
};

describe(EditProfilePage.name, () => {
  let component: EditProfilePage;
  let fixture: ComponentFixture<EditProfilePage>;
  let compRef: ComponentRef<EditProfilePage>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(getIonicConfig()),
        { provide: TranslocoService, useValue: MockTranslocoService },
      ],
    });

    fixture = TestBed.createComponent(EditProfilePage);
    component = fixture.componentInstance;
    compRef = fixture.componentRef;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('Form initialization', () => {
    it('should initialize form with default values', () => {
      const formValue = component.profileForm.getRawValue();

      expect(formValue).toEqual({
        city: '',
        displayName: '',
        fullName: '',
        pronouns: '',
        about: '',
        email: '',
        photoUrl: '',
        public: false,
      });
    });

    it('should have about field in the form', () => {
      expect(component.profileForm.contains('about')).toBe(true);
    });
  });

  describe('About field', () => {
    it('should update form when about value changes', () => {
      const aboutText = 'This is my about section';
      component.profileForm.patchValue({ about: aboutText });

      expect(component.profileForm.value.about).toBe(aboutText);
    });

    it('should mark form as dirty when about is changed', () => {
      const aboutControl = component.profileForm.get('about');
      aboutControl?.setValue('Test about');
      aboutControl?.markAsDirty();

      expect(component.profileForm.dirty).toBe(true);
    });

    it('should patch about field from publicUser input', async () => {
      const publicUser: PublicUser = {
        displayName: 'Test User',
        fullName: 'Test Full Name',
        email: 'test@example.com',
        photoUrl: 'photo.jpg',
        userId: 'user123',
        city: 'Test City',
        about: 'About me text',
        public: true,
      };

      compRef.setInput('publicUser', publicUser);
      fixture.detectChanges();

      // Wait for afterRenderEffect to complete
      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(component.profileForm.value.about).toBe('About me text');
    });

    it('should handle empty about field', () => {
      component.profileForm.patchValue({ about: '' });

      expect(component.profileForm.value.about).toBe('');
    });
  });

  /** GitHub issue #2140. */
  describe('a refused photo', () => {
    const refused = {
      userId: 'me',
      displayName: 'Me',
      email: 'me@test.com',
      photoUrl: 'https://example.com/previous.jpg',
      photoStatus: 'refused',
      photoRefusalCategory: 'violence',
    } as PublicUser;

    const query = (testId: string): HTMLElement | null =>
      fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);

    it('says the photo was not allowed, and why', () => {
      compRef.setInput('publicUser', refused);
      fixture.detectChanges();

      expect(query('edit-profile-photo-refused')).not.toBeNull();
      expect(component.refusalReasonKey()).toBe(
        'photo-refused-reason-violence',
      );
    });

    it('says the previous photo stays while there is one', () => {
      compRef.setInput('publicUser', refused);
      fixture.detectChanges();

      expect(component.refusalNoticeKeys()).toEqual({
        title: 'profile-photo-refused',
        note: 'profile-photo-refused-not-shown',
      });
    });

    // GitHub issue #2143: the check of stored photos refuses the photo that
    // was shown, so the profile is left without one.
    it('says the profile has no photo when the refused one was shown', () => {
      compRef.setInput('publicUser', { ...refused, photoUrl: '' });
      fixture.detectChanges();

      expect(query('edit-profile-photo-refused')).not.toBeNull();
      expect(component.refusalNoticeKeys()).toEqual({
        title: 'profile-photo-refused-removed',
        note: 'profile-photo-refused-removed-not-shown',
      });
    });

    it('keeps the photo everybody else sees in the form', () => {
      compRef.setInput('publicUser', refused);
      fixture.detectChanges();
      TestBed.tick();

      expect(component.profileForm.value.photoUrl).toBe(
        'https://example.com/previous.jpg',
      );
    });

    it('opens the photo picker to choose a different one', () => {
      compRef.setInput('publicUser', refused);
      fixture.detectChanges();
      const open = vi.spyOn(component, 'openPhotoPicker');

      query('edit-profile-choose-different-photo')?.click();

      expect(open).toHaveBeenCalled();
    });

    it('goes away once a different photo is picked', () => {
      compRef.setInput('publicUser', refused);
      fixture.detectChanges();

      component.profileForm.patchValue({
        photoUrl: 'data:image/png;base64,iVBORw0KGgo=',
      });
      fixture.detectChanges();

      expect(component.photoRefused()).toBe(false);
      expect(query('edit-profile-photo-refused')).toBeNull();
    });

    it('presents the picker modal itself', () => {
      compRef.setInput('publicUser', refused);
      fixture.detectChanges();
      const modal = component.profileImageSelectionModal();
      if (!modal) throw new Error('the picker modal is not rendered');
      const present = vi.spyOn(modal, 'present').mockResolvedValue();

      component.openPhotoPicker();

      expect(present).toHaveBeenCalled();
    });

    it('reads a cleared photo field as no new photo picked', () => {
      compRef.setInput('publicUser', refused);
      component.profileForm.controls.photoUrl.setValue(null);

      expect(component.photoRefused()).toBe(true);
    });

    it('falls back to the generic reason without a profile', () => {
      expect(component.refusalReasonKey()).toBe('photo-refused-reason-other');
      expect(component.photoRefused()).toBe(false);
    });

    it('is not shown for a photo that was published', () => {
      compRef.setInput('publicUser', { ...refused, photoStatus: 'uploaded' });
      fixture.detectChanges();

      expect(query('edit-profile-photo-refused')).toBeNull();
    });
  });

  describe('setDisplayNameEffect', () => {
    it('should return "Anonymous" when no user or publicUser is provided', () => {
      compRef.setInput('publicUser', undefined);

      compRef.changeDetectorRef.detectChanges();

      expect(component.profileForm.controls['displayName'].value).toBe(
        'Anonymous',
      );
    });

    it('should return publicUser displayName when available', () => {
      const publicUser: PublicUser = {
        displayName: 'Public Name',
        fullName: 'Public Full Name',
        email: 'test@example.com',
        photoUrl: 'photo.jpg',
        userId: 'user123',
        public: true,
      };

      compRef.setInput('publicUser', publicUser);

      compRef.changeDetectorRef.detectChanges();

      expect(component.profileForm.controls['displayName'].value).toBe(
        'Public Name',
      );
    });
  });

  describe('profileEffect', () => {
    describe('given a public user', () => {
      it('should patch form values from publicUser input', () => {
        const publicUser: PublicUser = {
          displayName: 'Test User',
          fullName: 'Test Full Name',
          email: 'e@mail.com',
          photoUrl: 'photo.jpg',
          userId: 'user123',
          city: 'Test City',
          about: 'About me text',
          pronouns: 'they/them',
          public: true,
        };

        compRef.setInput('publicUser', publicUser);
        fixture.detectChanges(); // Wait for afterRenderEffect to complete

        expect(component.profileForm.value).toEqual({
          about: 'About me text',
          city: 'Test City',
          displayName: 'Test User',
          fullName: 'Test Full Name',
          pronouns: 'they/them',
          email: 'e@mail.com',
          photoUrl: 'photo.jpg',
          public: true,
        });
      });
    });

    /** GitHub issue #1953. */
    describe('given a new copy of the profile while the user is editing', () => {
      it('keeps what the user changed', () => {
        const publicUser = {
          displayName: 'Test User',
          email: 'e@mail.com',
          photoUrl: 'old.jpg',
          userId: 'user123',
        } as PublicUser;
        compRef.setInput('publicUser', publicUser);
        fixture.detectChanges();

        component.profileForm.controls.photoUrl.setValue('data:new');
        component.profileForm.markAsDirty();

        compRef.setInput('publicUser', {
          ...publicUser,
          emailVerified: false,
        });
        fixture.detectChanges();

        expect(component.profileForm.value.photoUrl).toBe('data:new');
        expect(component.profileForm.value.displayName).toBe('Test User');
      });
    });

    describe('given no public user', () => {
      it('should not modify form values', () => {
        compRef.setInput('publicUser', undefined);
        fixture.detectChanges(); // Wait for afterRenderEffect to complete

        expect(component.profileForm.value).toEqual({
          about: '',
          city: '',
          displayName: 'Anonymous',
          fullName: '',
          pronouns: '',
          email: '',
          photoUrl: '',
          public: false,
        });
      });
    });
  });

  describe('Form validation', () => {
    it('should be valid with about field populated', () => {
      component.profileForm.patchValue({ email: 'some@supermail.com' });

      expect(component.profileForm.valid).toBe(true);
    });
  });

  describe('profile image preview', () => {
    it('should show the fallback icon when the saved profile image fails to load', () => {
      component.profileForm.patchValue({
        photoUrl: 'https://example.com/missing-profile.jpg',
      });
      fixture.detectChanges();

      expect(
        component.shouldShowProfileImage(component.profileForm.value.photoUrl),
      ).toBe(true);

      component.handleProfileImageError(component.profileForm.value.photoUrl);
      fixture.detectChanges();

      expect(component.profileForm.value.photoUrl).toBe(
        'https://example.com/missing-profile.jpg',
      );
      expect(
        component.shouldShowProfileImage(component.profileForm.value.photoUrl),
      ).toBe(false);
      expect(fixture.nativeElement.querySelector('ion-icon')).not.toBeNull();
    });

    it('should show the profile image again after a different URL is selected', () => {
      component.handleProfileImageError(
        'https://example.com/missing-profile.jpg',
      );
      component.profileForm.patchValue({
        photoUrl: 'data:image/jpeg;base64,new-profile',
      });

      expect(
        component.shouldShowProfileImage(component.profileForm.value.photoUrl),
      ).toBe(true);
    });
  });

  describe('openConfirmationDialog', () => {
    it('should set isOpen to true', () => {
      component.openConfirmationDialog();

      expect(component.isOpen()).toBe(true);
    });
  });

  // The alert used to be bound to a boolean and therefore instantiated on
  // every visit to the form, whether or not the toggle was ever touched. See
  // GitHub issue #1343.
  describe('the go-private confirmation', () => {
    const queryAlerts = (): HTMLElement[] => [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll('ion-alert'),
    ];

    it('should not be created before the toggle is turned off', () => {
      fixture.detectChanges();

      expect(queryAlerts()).toHaveLength(0);
    });

    it('should be created once the toggle is turned off', () => {
      component.openConfirmationDialog();
      fixture.detectChanges();

      expect(queryAlerts()).toHaveLength(1);
    });

    it('should be dropped again once it is answered', () => {
      component.openConfirmationDialog();
      fixture.detectChanges();

      component.handleGoPrivateConfirmation({
        detail: { role: 'stay-public' },
      } as CustomEvent<OverlayEventDetail>);
      fixture.detectChanges();

      expect(queryAlerts()).toHaveLength(0);
    });
  });

  describe('handleGoPrivateConfirmation', () => {
    describe('given a confirmation', () => {
      it('should set public field to false', () => {
        component.profileForm.patchValue({ public: true });

        component.handleGoPrivateConfirmation({
          detail: { role: 'go-private' },
        } as CustomEvent<OverlayEventDetail>);

        expect(component.profileForm.value.public).toBe(false);
      });
    });

    describe('given a rejection', () => {
      it('should set public field to true', () => {
        component.profileForm.patchValue({ public: false });

        component.handleGoPrivateConfirmation({
          detail: { role: 'stay-public' },
        } as CustomEvent<OverlayEventDetail>);

        expect(component.profileForm.value.public).toBe(true);
      });
    });
  });

  describe('saveProfile', () => {
    let submitPublicUserEmitSpy: MockInstance;

    beforeEach(() => {
      const mockPublicUser: PublicUser = {
        displayName: 'Test User',
        fullName: 'Test Full Name',
        email: 'test@example.com',
        photoUrl: 'photo.jpg',
        userId: 'user123',
        public: true,
      };
      compRef.setInput('publicUser', mockPublicUser);

      submitPublicUserEmitSpy = vi.spyOn(component.submitPublicUser, 'emit');
    });

    it('should include about field when saving public user', () => {
      const aboutText = 'My bio';
      component.profileForm.patchValue({
        about: aboutText,
        city: 'Berlin',
        displayName: 'New Name',
        fullName: 'New Full Name',
      });

      let emittedPublicUser: PublicUser | undefined;
      component.submitPublicUser.subscribe((user) => {
        emittedPublicUser = user;
      });

      component.saveProfile();

      expect(emittedPublicUser).toBeDefined();
      expect(emittedPublicUser?.about).toBe(aboutText);
      expect(emittedPublicUser?.fullName).toBe('New Full Name');
    });

    it('should save empty string for fullName when not provided', () => {
      component.profileForm.patchValue({
        city: 'Berlin',
        fullName: '',
      });

      let emittedPublicUser: PublicUser | undefined;
      component.submitPublicUser.subscribe((user) => {
        emittedPublicUser = user;
      });

      component.saveProfile();

      expect(emittedPublicUser).toBeDefined();
      expect(emittedPublicUser?.fullName).toBe('');
    });

    it('should save empty string for about when not provided', () => {
      component.profileForm.patchValue({
        city: 'Berlin',
      });

      let emittedPublicUser: PublicUser | undefined;
      component.submitPublicUser.subscribe((user) => {
        emittedPublicUser = user;
      });

      component.saveProfile();

      expect(emittedPublicUser).toBeDefined();
      expect(emittedPublicUser?.about).toBe('');
    });

    describe('pronouns (issue #1826)', () => {
      const save = (pronouns: string): PublicUser | undefined => {
        let emitted: PublicUser | undefined;
        component.submitPublicUser.subscribe((user) => {
          emitted = user;
        });
        component.profileForm.patchValue({ pronouns });
        component.saveProfile();

        return emitted;
      };

      it('saves the pronouns trimmed', () => {
        expect(save('  they/them ')?.pronouns).toBe('they/them');
      });

      it('saves no pronouns when the field is cleared', () => {
        compRef.setInput('publicUser', {
          displayName: 'Test User',
          email: 'test@example.com',
          photoUrl: '',
          userId: 'user123',
          pronouns: 'she/her',
        });

        expect(save('   ')?.pronouns).toBeUndefined();
      });

      it('accepts 40 characters and refuses 41, saying why', () => {
        const control = component.profileForm.controls.pronouns;

        control.setValue('x'.repeat(40));
        expect(control.valid).toBe(true);

        control.setValue('x'.repeat(41));
        expect(control.hasError('maxlength')).toBe(true);
        expect(component.profileForm.invalid).toBe(true);
        // Touched at once, so Ionic shows the error text while typing.
        expect(control.touched).toBe(true);
      });

      it('offers the field on the edit form', () => {
        fixture.detectChanges();

        expect(
          fixture.nativeElement.querySelector(
            '[data-testid="edit-profile-pronouns"]',
          ),
        ).not.toBeNull();
      });
    });

    it('should not save if publicUser is not provided', () => {
      compRef.setInput('publicUser', undefined);

      component.saveProfile();

      expect(submitPublicUserEmitSpy).not.toHaveBeenCalled();
    });
  });

  describe('handlePubicChange', () => {
    describe('given change to unchecked', () => {
      it('should open confirmation dialog', () => {
        const openConfirmationDialogSpy = vi.spyOn(
          component,
          'openConfirmationDialog',
        );

        component.handlePubicChange({
          detail: { checked: false },
        } as unknown as Parameters<EditProfilePage['handlePubicChange']>[0]);

        expect(openConfirmationDialogSpy).toHaveBeenCalled();
      });
    });

    describe('given change to checked', () => {
      it('should not open confirmation dialog', () => {
        const openConfirmationDialogSpy = vi.spyOn(
          component,
          'openConfirmationDialog',
        );

        component.handlePubicChange({
          detail: { checked: true },
        } as unknown as Parameters<EditProfilePage['handlePubicChange']>[0]);

        expect(openConfirmationDialogSpy).not.toHaveBeenCalled();
      });
    });
  });

  // Making a private profile public accepts every pending follow request at
  // once, so the switch asks first while one is pending (GitHub issue #2168).
  describe('the go-public confirmation', () => {
    const privateUser = {
      displayName: 'Owner',
      email: 'owner@example.com',
      userId: 'owner-1',
      public: false,
    } as PublicUser;

    const togglePublic = (checked: boolean): void =>
      component.handlePubicChange({
        detail: { checked },
      } as unknown as Parameters<EditProfilePage['handlePubicChange']>[0]);

    const queryAlerts = (): HTMLElement[] => [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll('ion-alert'),
    ];

    it('asks before a private profile with pending requests turns public', () => {
      compRef.setInput('publicUser', privateUser);
      compRef.setInput('pendingFollowRequestCount', 3);
      component.profileForm.patchValue({ public: true });

      togglePublic(true);
      fixture.detectChanges();

      expect(component.isGoPublicOpen()).toBe(true);
      expect(queryAlerts()).toHaveLength(1);
      expect(
        (
          queryAlerts()[0] as unknown as { buttons: { role: string }[] }
        ).buttons.map((button) => button.role),
      ).toEqual(['keep-private', 'go-public']);
    });

    it('keeps the profile private when cancelled', () => {
      compRef.setInput('publicUser', privateUser);
      compRef.setInput('pendingFollowRequestCount', 3);
      component.profileForm.patchValue({ public: true });
      togglePublic(true);

      component.handleGoPublicConfirmation({
        detail: { role: 'keep-private' },
      } as CustomEvent<OverlayEventDetail>);

      expect(component.profileForm.value.public).toBe(false);
      expect(component.isGoPublicOpen()).toBe(false);
    });

    it('keeps the switch to public when confirmed', () => {
      compRef.setInput('publicUser', privateUser);
      compRef.setInput('pendingFollowRequestCount', 3);
      component.profileForm.patchValue({ public: true });
      togglePublic(true);

      component.handleGoPublicConfirmation({
        detail: { role: 'go-public' },
      } as CustomEvent<OverlayEventDetail>);

      expect(component.profileForm.value.public).toBe(true);
      expect(component.isGoPublicOpen()).toBe(false);
    });

    it('asks nothing when no request is pending', () => {
      compRef.setInput('publicUser', privateUser);
      compRef.setInput('pendingFollowRequestCount', 0);

      togglePublic(true);

      expect(component.isGoPublicOpen()).toBe(false);
    });

    it('asks nothing when the saved profile is already public', () => {
      compRef.setInput('publicUser', { ...privateUser, public: true });
      compRef.setInput('pendingFollowRequestCount', 3);

      togglePublic(true);

      expect(component.isGoPublicOpen()).toBe(false);
    });

    it('asks nothing about requests when switching to private', () => {
      compRef.setInput('publicUser', { ...privateUser, public: true });
      compRef.setInput('pendingFollowRequestCount', 3);

      togglePublic(false);

      expect(component.isGoPublicOpen()).toBe(false);
    });
  });

  describe('cancel', () => {
    describe('given modal is defined', () => {
      it('should dismiss profile image selection modal with cancel role', () => {
        const dismissSpy = vi.fn();
        component.profileImageSelectionModal = signal({
          dismiss: dismissSpy,
        }) as unknown as EditProfilePage['profileImageSelectionModal'];

        component.cancel();

        expect(dismissSpy).toHaveBeenCalledWith(null, 'cancel');
      });
    });

    describe('given modal is undefined', () => {
      it('should not throw when dismissing modal', () => {
        component.profileImageSelectionModal = signal(
          undefined,
        ) as unknown as EditProfilePage['profileImageSelectionModal'];

        expect(() => component.cancel()).not.toThrow();
      });
    });
  });

  describe('dismissImageModal', () => {
    describe('given modal is defined', () => {
      it('should dismiss profile image selection modal', () => {
        const dismissSpy = vi.fn();
        component.profileImageSelectionModal = signal({
          dismiss: dismissSpy,
        }) as unknown as EditProfilePage['profileImageSelectionModal'];

        component.dismissImageModal();

        expect(dismissSpy).toHaveBeenCalled();
      });
    });

    describe('given modal is undefined', () => {
      it('should not throw when dismissing modal', () => {
        component.profileImageSelectionModal = signal(
          undefined,
        ) as unknown as EditProfilePage['profileImageSelectionModal'];

        expect(() => component.dismissImageModal()).not.toThrow();
      });
    });
  });
  describe('email verification prompt', () => {
    const resendButton = (): (HTMLElement & { disabled?: boolean }) | null =>
      fixture.nativeElement.querySelector(
        '[data-testid="edit-profile-resend-verification-email"]',
      );

    const showPrompt = (resendRunning: boolean): void => {
      compRef.setInput('publicUser', {
        displayName: 'Test User',
        email: 'test@example.com',
        photoUrl: '',
        userId: 'user-1',
        public: true,
        emailVerified: false,
      } as PublicUser);
      compRef.setInput('showEmailVerificationPrompt', true);
      compRef.setInput('emailVerificationResendRunning', resendRunning);
      fixture.detectChanges();
    };

    it('should offer an enabled resend button while idle', () => {
      showPrompt(false);

      const button = resendButton();

      expect(button).not.toBeNull();
      expect(button?.disabled).toBe(false);
      expect(button?.querySelector('ion-spinner')).toBeNull();
    });

    it('should show progress and block another tap while resending', () => {
      showPrompt(true);

      const button = resendButton();

      expect(button?.disabled).toBe(true);
      expect(button?.querySelector('ion-spinner')).not.toBeNull();
    });

    it('should become actionable again once the resend settles', () => {
      // A recoverable failure releases the running flag, so the prompt has to
      // return to its tappable idle state.
      showPrompt(true);
      showPrompt(false);

      const button = resendButton();
      const resendSpy = vi.spyOn(component.resendEmailVerification, 'emit');

      expect(button?.disabled).toBe(false);
      expect(button?.querySelector('ion-spinner')).toBeNull();

      button?.click();

      expect(resendSpy).toHaveBeenCalledTimes(1);
    });
  });
});
