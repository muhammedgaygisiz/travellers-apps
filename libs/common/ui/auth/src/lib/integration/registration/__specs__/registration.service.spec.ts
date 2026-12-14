import { RegistrationService } from '../registration.service';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { AnalyticsEvent, AnalyticsService, AuthService } from 'ta-firestore';
import {
  AlertController,
  LoadingController,
  NavController,
} from '@ionic/angular';
import { ToastService } from 'toast';
import type { MockInstance } from 'vitest';

const translations: Record<string, string> = {
  ok: 'OK',
  'registration-in-progress': 'Creating your account...',
  'registration-timeout-try-again':
    'Registration is taking longer than expected. Please check your connection and try again. If your account was created, sign in instead.',
  'registration-error-try-again':
    'An error occurred during registration. Please try again.',
  'registration-success-check-your-email-to-verify-account':
    'Registration successful! Please check your email to verify your account.',
  'registration-unknown-error-try-again':
    'An unknown error occurred during registration. Please try again.',
};

const MockedAuthService = {
  registerWithUsernameAndPassword: vi.fn(),
  sendEmailVerification: vi.fn(),
  rememberedTable: vi.fn(),
  signInAndClaimTableVisit: vi.fn(),
};

const MockedNavController = {
  navigateBack: vi.fn(),
  navigateRoot: vi.fn(),
};

const MockedAnalyticsService = {
  logEvent: vi.fn(),
};

const MockedToastService = {
  present: vi.fn().mockResolvedValue(undefined),
};

const loadingOverlay = {
  present: vi.fn().mockResolvedValue(undefined),
  dismiss: vi.fn().mockResolvedValue(undefined),
};

const MockedLoadingController = {
  create: vi.fn().mockResolvedValue(loadingOverlay),
};

/**
 * The alert that offers to bring the table order along (issue #1658). The
 * handler is what the spec drives: presenting it is Ionic's job, and tapping
 * the button is what this service has to get right.
 */
interface AlertButton {
  text: string;
  role?: string;
  handler?: () => boolean;
}

let alertButtons: AlertButton[] = [];

const alertOverlay = {
  present: vi.fn().mockResolvedValue(undefined),
};

const MockedAlertController = {
  create: vi.fn(async (options: { buttons: AlertButton[] }) => {
    alertButtons = options.buttons;

    return alertOverlay;
  }),
};

const confirmTheOffer = async (): Promise<void> => {
  alertButtons.find((button) => button.role !== 'cancel')?.handler?.();

  // The handler starts the sign-in and returns so Ionic can close the alert.
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
};

const MockedTranslocoService = {
  translate: vi.fn(
    (key: string): string => translations[key] ?? `missing-translation:${key}`,
  ),
  getActiveLang: vi.fn((): string => 'en'),
};

describe(RegistrationService.name, () => {
  let service: RegistrationService;

  beforeEach(() => {
    vi.clearAllMocks();
    MockedAuthService.registerWithUsernameAndPassword.mockResolvedValue(
      undefined,
    );
    MockedAuthService.sendEmailVerification.mockResolvedValue(undefined);
    MockedTranslocoService.getActiveLang.mockReturnValue('en');
    MockedNavController.navigateBack.mockResolvedValue(true);
    MockedLoadingController.create.mockResolvedValue(loadingOverlay);
    MockedToastService.present.mockResolvedValue(undefined);
    MockedAuthService.rememberedTable.mockReturnValue(null);
    MockedNavController.navigateRoot.mockResolvedValue(true);
    alertButtons = [];

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: MockedAuthService },
        { provide: AnalyticsService, useValue: MockedAnalyticsService },
        { provide: NavController, useValue: MockedNavController },
        { provide: ToastService, useValue: MockedToastService },
        { provide: LoadingController, useValue: MockedLoadingController },
        { provide: AlertController, useValue: MockedAlertController },
        { provide: TranslocoService, useValue: MockedTranslocoService },
      ],
    });
    service = TestBed.inject(RegistrationService);
  });

  it('should create', () => {
    expect(service).toBeTruthy();
  });

  describe('register', () => {
    let registerWithUsernameAndPasswordSpy: MockInstance;
    let navigateBackSpy: MockInstance;

    beforeEach(() => {
      registerWithUsernameAndPasswordSpy = vi.spyOn(
        MockedAuthService,
        'registerWithUsernameAndPassword',
      );
      navigateBackSpy = vi.spyOn(MockedNavController, 'navigateBack');
    });

    describe('given a successful registration', () => {
      let sendEmailVerificationSpy: MockInstance;

      beforeEach(() => {
        sendEmailVerificationSpy = vi.spyOn(
          MockedAuthService,
          'sendEmailVerification',
        );
      });

      it('should delegate to auth service, send verification email and navigate to login', async () => {
        await service.register({
          email: 'q@q.de',
          password: '12345678',
        });

        expect(registerWithUsernameAndPasswordSpy).toHaveBeenCalledWith({
          email: 'q@q.de',
          password: '12345678',
        });
        expect(sendEmailVerificationSpy).toHaveBeenCalled();
        expect(navigateBackSpy).toHaveBeenCalledWith(['/home']);
      });

      it('should request the verification mail in the language on screen', async () => {
        // The mail comes from the Firebase email templates, which only follow
        // the language the auth instance was given (issue #1264).
        MockedTranslocoService.getActiveLang.mockReturnValue('de');

        await service.register({
          email: 'q@q.de',
          password: '12345678',
        });

        expect(sendEmailVerificationSpy).toHaveBeenCalledWith('de');
      });

      it('should log the sign_up analytics event', async () => {
        await service.register({
          email: 'q@q.de',
          password: '12345678',
        });

        expect(MockedAnalyticsService.logEvent).toHaveBeenCalledWith(
          AnalyticsEvent.SignUp,
          { method: 'password' },
        );
      });
    });

    describe('given a AuthErrorCodes.EMAIL_EXISTS is thrown', () => {
      beforeEach(() => {
        registerWithUsernameAndPasswordSpy.mockImplementation(() => {
          throw Object.assign(new Error('Email already exists'), {
            code: 'auth/email-already-in-use',
          }) as Error & { code: string };
        });
      });

      it('should show a generic error message', async () => {
        await service.register({
          email: 'q@q.de',
          password: '12345678',
        });

        expect(MockedToastService.present).toHaveBeenCalledWith({
          messageKey: 'registration-error-try-again',
          outcome: 'failure',
        });
      });
    });

    /**
     * The guest at a table whose email already has an account (issue #1657).
     * Firebase refuses to link a credential that belongs to somebody else, so
     * this arrives instead of a registration - and the guest is still signed
     * in anonymously with their order open, which is what the message has to
     * account for. Moving the meal onto the account they sign into is #1658.
     */
    describe('given the credential already belongs to an account', () => {
      beforeEach(() => {
        registerWithUsernameAndPasswordSpy.mockImplementation(() => {
          throw Object.assign(new Error('Credential already in use'), {
            code: 'auth/credential-already-in-use',
          }) as Error & { code: string };
        });
      });

      it('tells the guest they already have an account and can keep ordering', async () => {
        await service.register({
          email: 'q@q.de',
          password: '12345678',
        });

        expect(MockedToastService.present).toHaveBeenCalledWith({
          messageKey: 'registration-account-exists-sign-in',
          outcome: 'failure',
        });
      });
    });

    /**
     * The same refusal, for a guest with a meal to move (issue #1658). The
     * offer is an alert rather than a toast because it asks a question, and
     * the answer decides whether anything happens at all.
     */
    describe('given the guest is sitting at a remembered table', () => {
      const TABLE = {
        restaurantId: 'restaurant-1',
        tableId: 'table-12',
        token: 'TESTTESTTESTTESTTESTTEST22',
      };

      beforeEach(() => {
        MockedAuthService.rememberedTable.mockReturnValue(TABLE);
        registerWithUsernameAndPasswordSpy.mockImplementation(() => {
          throw Object.assign(new Error('Credential already in use'), {
            code: 'auth/credential-already-in-use',
          }) as Error & { code: string };
        });
      });

      it('offers to sign in and bring the order rather than refusing', async () => {
        await service.register({ email: 'q@q.de', password: '12345678' });

        expect(MockedAlertController.create).toHaveBeenCalled();
        expect(MockedToastService.present).not.toHaveBeenCalled();
      });

      it('signs in with the typed credentials and reopens the table', async () => {
        MockedAuthService.signInAndClaimTableVisit.mockResolvedValue({
          claimed: true,
          table: TABLE,
          movedOrders: 1,
        });

        await service.register({ email: 'q@q.de', password: '12345678' });
        await confirmTheOffer();

        expect(MockedAuthService.signInAndClaimTableVisit).toHaveBeenCalledWith(
          {
            email: 'q@q.de',
            password: '12345678',
          },
        );
        expect(MockedToastService.present).toHaveBeenCalledWith({
          messageKey: 'table-claim-moved',
          outcome: 'success',
        });
        expect(MockedNavController.navigateRoot).toHaveBeenCalledWith([
          '/',
          't',
          TABLE.token,
          'order',
        ]);
      });

      /**
       * Signed in, and the meal did not follow. Saying so is the point: the
       * orders are still under the anonymous session on this phone, and a
       * guest who believes otherwise stops watching their own order.
       */
      it('says so when the sign-in worked and the meal did not move', async () => {
        MockedAuthService.signInAndClaimTableVisit.mockResolvedValue({
          claimed: false,
        });

        await service.register({ email: 'q@q.de', password: '12345678' });
        await confirmTheOffer();

        expect(MockedToastService.present).toHaveBeenCalledWith({
          messageKey: 'table-claim-failed',
          outcome: 'failure',
        });
        expect(MockedNavController.navigateRoot).not.toHaveBeenCalled();
      });

      /** The password belonged to the form rather than to the account. */
      it('reports a failed sign-in and moves nothing', async () => {
        MockedAuthService.signInAndClaimTableVisit.mockRejectedValue(
          Object.assign(new Error('wrong password'), {
            code: 'auth/invalid-credential',
          }),
        );
        const warn = vi
          .spyOn(console, 'warn')
          .mockImplementation(() => undefined);

        await service.register({ email: 'q@q.de', password: '12345678' });
        await confirmTheOffer();

        expect(MockedToastService.present).toHaveBeenCalledWith({
          messageKey: 'table-claim-sign-in-failed',
          outcome: 'failure',
        });

        warn.mockRestore();
      });

      it('leaves the guest ordering when the offer is declined', async () => {
        await service.register({ email: 'q@q.de', password: '12345678' });

        expect(
          MockedAuthService.signInAndClaimTableVisit,
        ).not.toHaveBeenCalled();
      });
    });

    describe('given any other error from AuthErrorCodes is thrown', () => {
      beforeEach(() => {
        registerWithUsernameAndPasswordSpy.mockImplementation(() => {
          throw Object.assign(new Error('Some unknown error'), {
            code: 'auth/some-unknown-error',
            errorMessage: 'This is an unknown error',
          }) as Error & { code: string; errorMessage: string };
        });
      });

      // Firebase's message is not a translation key, so it goes through the
      // toast service as already-resolved text.
      it('should show the error message from the thrown error', async () => {
        await service.register({
          email: 'q@q.de',
          password: '12345678',
        });

        expect(MockedToastService.present).toHaveBeenCalledWith({
          message: 'This is an unknown error',
          outcome: 'failure',
        });
      });
    });

    describe('given an unknown error without error message is thrown', () => {
      beforeEach(() => {
        registerWithUsernameAndPasswordSpy.mockImplementation(() => {
          const error = new Error('Some unknown error');

          Object.assign(error, {
            code: 'auth/some-unknown-error',
          });

          throw error;
        });
      });

      it('should show the translated fallback error message', async () => {
        await service.register({
          email: 'q@q.de',
          password: '12345678',
        });

        expect(MockedToastService.present).toHaveBeenCalledWith({
          messageKey: 'registration-unknown-error-try-again',
          outcome: 'failure',
        });
      });
    });

    // Issue #1185: the sign-up, verification mail and onboarding gate are three
    // round-trips, and without a blocking overlay the form looked untouched.
    describe('given the transition into onboarding is slow', () => {
      let resolveRegistration: (() => void) | undefined;

      /**
       * Lets the overlay creation settle so registration is parked on the
       * pending auth call, without completing it.
       */
      const settleOverlay = async (): Promise<void> => {
        for (let tick = 0; tick < 50; tick++) {
          if (resolveRegistration) {
            return;
          }

          await Promise.resolve();
        }
      };

      beforeEach(() => {
        resolveRegistration = undefined;
        registerWithUsernameAndPasswordSpy.mockImplementation(
          () =>
            new Promise<void>((resolve) => {
              resolveRegistration = resolve;
            }),
        );
      });

      it('should present a non-dismissible loading overlay before the first round-trip', async () => {
        const pending = service.register({
          email: 'q@q.de',
          password: '12345678',
        });
        await settleOverlay();

        expect(MockedLoadingController.create).toHaveBeenCalledWith({
          message: 'Creating your account...',
          backdropDismiss: false,
        });
        expect(loadingOverlay.present).toHaveBeenCalled();
        expect(loadingOverlay.present.mock.invocationCallOrder[0]).toBeLessThan(
          registerWithUsernameAndPasswordSpy.mock.invocationCallOrder[0],
        );

        resolveRegistration?.();
        await pending;
      });

      it('should report progress until the navigation into onboarding resolves', async () => {
        const pending = service.register({
          email: 'q@q.de',
          password: '12345678',
        });
        await settleOverlay();

        expect(service.registering()).toBe(true);
        expect(loadingOverlay.dismiss).not.toHaveBeenCalled();

        resolveRegistration?.();
        await pending;

        expect(navigateBackSpy).toHaveBeenCalledWith(['/home']);
        expect(loadingOverlay.dismiss).toHaveBeenCalled();
        expect(
          loadingOverlay.dismiss.mock.invocationCallOrder[0],
        ).toBeGreaterThan(navigateBackSpy.mock.invocationCallOrder[0]);
        expect(service.registering()).toBe(false);
      });

      it('should ignore a second submit while registration is in flight', async () => {
        const pending = service.register({
          email: 'q@q.de',
          password: '12345678',
        });
        await settleOverlay();

        await service.register({ email: 'q@q.de', password: '12345678' });

        expect(registerWithUsernameAndPasswordSpy).toHaveBeenCalledTimes(1);
        expect(MockedLoadingController.create).toHaveBeenCalledTimes(1);

        resolveRegistration?.();
        await pending;

        expect(navigateBackSpy).toHaveBeenCalledTimes(1);
      });
    });

    // Issue #1219: on iOS the overlay controller was resolved from the lazy
    // `@ionic/angular` entry point, so `create()` waited forever on an
    // `ion-loading` element that the standalone build never defines. The whole
    // registration was parked on that promise: no Auth user, no error, no way
    // out. Nothing in this flow may depend on a promise that never settles.
    describe('given a dependency never settles', () => {
      const neverSettles = <T>(): Promise<T> => new Promise<T>(() => undefined);

      /** Lets the flow run up to the call that hangs before timers advance. */
      const settleMicrotasks = async (): Promise<void> => {
        for (let tick = 0; tick < 5; tick++) {
          await Promise.resolve();
        }
      };

      beforeEach(() => {
        vi.useFakeTimers();
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      it('should register anyway when the loading overlay never appears', async () => {
        MockedLoadingController.create.mockReturnValue(neverSettles());

        const pending = service.register({
          email: 'q@q.de',
          password: '12345678',
        });
        await settleMicrotasks();
        await vi.advanceTimersByTimeAsync(2_000);
        await pending;

        expect(registerWithUsernameAndPasswordSpy).toHaveBeenCalledWith({
          email: 'q@q.de',
          password: '12345678',
        });
        expect(navigateBackSpy).toHaveBeenCalledWith(['/home']);
        expect(service.registering()).toBe(false);
      });

      it('should end the pending state with an actionable message when the auth round-trip never settles', async () => {
        registerWithUsernameAndPasswordSpy.mockImplementation(() =>
          neverSettles(),
        );

        const pending = service.register({
          email: 'q@q.de',
          password: '12345678',
        });
        await settleMicrotasks();
        await vi.advanceTimersByTimeAsync(30_000);
        await pending;

        expect(MockedToastService.present).toHaveBeenCalledWith({
          messageKey: 'registration-timeout-try-again',
          outcome: 'failure',
        });
        expect(loadingOverlay.dismiss).toHaveBeenCalled();
        expect(navigateBackSpy).not.toHaveBeenCalled();
        expect(service.registering()).toBe(false);
      });

      it('should allow a retry after a timed out attempt', async () => {
        registerWithUsernameAndPasswordSpy.mockImplementation(() =>
          neverSettles(),
        );

        const pending = service.register({
          email: 'q@q.de',
          password: '12345678',
        });
        await settleMicrotasks();
        await vi.advanceTimersByTimeAsync(30_000);
        await pending;

        registerWithUsernameAndPasswordSpy.mockResolvedValue(undefined);
        await service.register({ email: 'q@q.de', password: '12345678' });

        expect(registerWithUsernameAndPasswordSpy).toHaveBeenCalledTimes(2);
        expect(navigateBackSpy).toHaveBeenCalledWith(['/home']);
      });

      // The stalled-toast half of #1219 moved with the toast itself:
      // `ToastService` in `libs/common/toast` bounds `create()` and `present()`
      // and resolves rather than rejecting, and its spec covers both. This flow
      // holds the invariant through that contract, not through a guard here.
    });

    describe('given registration fails', () => {
      beforeEach(() => {
        registerWithUsernameAndPasswordSpy.mockRejectedValue(
          Object.assign(new Error('Email already exists'), {
            code: 'auth/email-already-in-use',
          }),
        );
      });

      it('should dismiss the loading overlay and leave the form usable', async () => {
        await service.register({
          email: 'q@q.de',
          password: '12345678',
        });

        expect(loadingOverlay.dismiss).toHaveBeenCalled();
        expect(service.registering()).toBe(false);
        expect(navigateBackSpy).not.toHaveBeenCalled();
      });

      it('should allow a retry after the failure', async () => {
        await service.register({ email: 'q@q.de', password: '12345678' });
        await service.register({ email: 'q@q.de', password: '12345678' });

        expect(registerWithUsernameAndPasswordSpy).toHaveBeenCalledTimes(2);
      });
    });
  });
});
