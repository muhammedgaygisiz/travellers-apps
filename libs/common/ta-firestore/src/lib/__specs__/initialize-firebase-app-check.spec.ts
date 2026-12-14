import { Capacitor } from '@capacitor/core';
import { Device } from '@capacitor/device';
import { FirebaseAppCheck } from '@capacitor-firebase/app-check';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import {
  CustomProvider,
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
} from 'firebase/app-check';
import { FirebaseApp } from 'firebase/app';

import {
  initializeFirebaseAppCheck,
  isAppCheckRefusal,
  isFirebaseAppCheckEnforced,
  onFirebaseAppCheckTokenChanged,
  refreshFirebaseAppCheckReadiness,
  reportFirebaseAppCheckRecovered,
  resetFirebaseAppCheckInitializationForTesting,
} from '../initialize-firebase-app-check';
import { Analytics, logEvent } from 'firebase/analytics';
import type { Mock } from 'vitest';

vi.mock('@capacitor/core');
vi.mock('@capacitor/device', () => ({
  Device: {
    getInfo: vi.fn().mockResolvedValue({ isVirtual: false }),
  },
}));
vi.mock('@capacitor-firebase/app-check', () => ({
  FirebaseAppCheck: {
    initialize: vi.fn().mockResolvedValue(undefined),
    getToken: vi.fn().mockResolvedValue({
      token: 'native-token',
      expireTimeMillis: 123,
    }),
    setTokenAutoRefreshEnabled: vi.fn().mockResolvedValue(undefined),
    addListener: vi.fn(),
  },
}));
vi.mock('@capacitor-firebase/analytics', () => ({
  FirebaseAnalytics: {
    logEvent: vi.fn().mockResolvedValue(undefined),
  },
}));
vi.mock('firebase/app-check', () => ({
  CustomProvider: vi.fn().mockImplementation(function (options) {
    return {
      getToken: options.getToken,
    };
  }),
  initializeAppCheck: vi.fn(),
  ReCaptchaEnterpriseProvider: vi.fn().mockImplementation(function (siteKey) {
    return {
      siteKey,
    };
  }),
}));
vi.mock('firebase/analytics', () => ({
  logEvent: vi.fn(),
}));

describe(initializeFirebaseAppCheck.name, () => {
  const firebaseApp = { name: 'bite-tribe' } as FirebaseApp;
  const analytics = { app: firebaseApp } as unknown as Analytics;
  const originalSiteKey = process.env['NX_APP_BITE_TRIBE_APP_CHECK_SITE_KEY'];
  const originalDebugToken =
    process.env['NX_APP_BITE_TRIBE_APP_CHECK_DEBUG_TOKEN'];
  const originalIsDev = process.env['NX_APP_BITE_TRIBE_IS_DEV'];
  const originalEnforced = process.env['NX_APP_BITE_TRIBE_APP_CHECK_ENFORCED'];

  beforeEach(() => {
    resetFirebaseAppCheckInitializationForTesting();
    vi.clearAllMocks();
    vi.spyOn(FirebaseAppCheck, 'initialize').mockResolvedValue(undefined);
    vi.spyOn(FirebaseAppCheck, 'getToken').mockResolvedValue({
      token: 'native-token',
      expireTimeMillis: 123,
    });
    vi.spyOn(FirebaseAnalytics, 'logEvent').mockResolvedValue(undefined);
    vi.mocked(Device.getInfo).mockResolvedValue({
      isVirtual: false,
    } as Awaited<ReturnType<typeof Device.getInfo>>);
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('web');
    delete process.env['NX_APP_BITE_TRIBE_APP_CHECK_SITE_KEY'];
    delete process.env['NX_APP_BITE_TRIBE_APP_CHECK_DEBUG_TOKEN'];
    delete process.env['NX_APP_BITE_TRIBE_IS_DEV'];
    delete process.env['NX_APP_BITE_TRIBE_APP_CHECK_ENFORCED'];
  });

  afterAll(() => {
    if (originalSiteKey === undefined) {
      delete process.env['NX_APP_BITE_TRIBE_APP_CHECK_SITE_KEY'];
    } else {
      process.env['NX_APP_BITE_TRIBE_APP_CHECK_SITE_KEY'] = originalSiteKey;
    }

    if (originalDebugToken === undefined) {
      delete process.env['NX_APP_BITE_TRIBE_APP_CHECK_DEBUG_TOKEN'];
    } else {
      process.env['NX_APP_BITE_TRIBE_APP_CHECK_DEBUG_TOKEN'] =
        originalDebugToken;
    }

    if (originalIsDev === undefined) {
      delete process.env['NX_APP_BITE_TRIBE_IS_DEV'];
    } else {
      process.env['NX_APP_BITE_TRIBE_IS_DEV'] = originalIsDev;
    }

    if (originalEnforced === undefined) {
      delete process.env['NX_APP_BITE_TRIBE_APP_CHECK_ENFORCED'];
    } else {
      process.env['NX_APP_BITE_TRIBE_APP_CHECK_ENFORCED'] = originalEnforced;
    }
  });

  it('should initialize Firebase App Check on web with reCAPTCHA Enterprise', async () => {
    process.env['NX_APP_BITE_TRIBE_APP_CHECK_SITE_KEY'] = 'site-key';

    await initializeFirebaseAppCheck(firebaseApp, {
      analytics,
      runtimeMode: 'production',
    });

    expect(ReCaptchaEnterpriseProvider).toHaveBeenCalledWith('site-key');
    expect(FirebaseAppCheck.initialize).toHaveBeenCalledWith({
      provider: { siteKey: 'site-key' },
      isTokenAutoRefreshEnabled: true,
    });
    expect(logEvent).toHaveBeenCalledWith(
      analytics,
      'app_check_startup_started',
      {
        device_class: 'unknown',
        has_debug_token: false,
        has_site_key: true,
        runtime_mode: 'production',
      },
    );
    expect(logEvent).toHaveBeenCalledWith(
      analytics,
      'app_check_startup_completed',
      expect.objectContaining({
        duration_ms: expect.any(Number),
        has_debug_token: false,
        has_site_key: true,
        platform: 'web',
        provider: 'recaptcha_enterprise',
        runtime_mode: 'production',
      }),
    );
  });

  it('should not write App Check console logs in production mode', async () => {
    const consoleInfoSpy = vi
      .spyOn(console, 'info')
      .mockImplementation(() => undefined);
    const consoleWarnSpy = vi
      .spyOn(console, 'warn')
      .mockImplementation(() => undefined);
    process.env['NX_APP_BITE_TRIBE_APP_CHECK_SITE_KEY'] = 'site-key';

    await initializeFirebaseAppCheck(firebaseApp, {
      analytics,
      runtimeMode: 'production',
    });

    expect(consoleInfoSpy).not.toHaveBeenCalled();
    expect(consoleWarnSpy).not.toHaveBeenCalled();
    expect(logEvent).toHaveBeenCalledWith(
      analytics,
      'app_check_startup_completed',
      expect.anything(),
    );

    consoleInfoSpy.mockRestore();
    consoleWarnSpy.mockRestore();
  });

  it('should warn when local production Firebase runs without a debug token', async () => {
    const consoleWarnSpy = vi
      .spyOn(console, 'warn')
      .mockImplementation(() => undefined);
    process.env['NX_APP_BITE_TRIBE_IS_DEV'] = 'false';
    process.env['NX_APP_BITE_TRIBE_APP_CHECK_SITE_KEY'] = 'site-key';

    await initializeFirebaseAppCheck(firebaseApp, {
      analytics,
      runtimeMode: 'local_prod_firebase',
    });

    expect(consoleWarnSpy).toHaveBeenCalledWith(
      '[AppCheck] NX_APP_BITE_TRIBE_IS_DEV is false but NX_APP_BITE_TRIBE_APP_CHECK_DEBUG_TOKEN is not configured. Localhost production-Firebase testing may fail App Check token exchange.',
    );
    expect(FirebaseAppCheck.initialize).toHaveBeenCalledWith({
      provider: { siteKey: 'site-key' },
      isTokenAutoRefreshEnabled: true,
    });

    consoleWarnSpy.mockRestore();
  });

  it('should pass the configured debug token when present', async () => {
    process.env['NX_APP_BITE_TRIBE_IS_DEV'] = 'false';
    process.env['NX_APP_BITE_TRIBE_APP_CHECK_SITE_KEY'] = 'site-key';
    process.env['NX_APP_BITE_TRIBE_APP_CHECK_DEBUG_TOKEN'] = 'debug-token';

    await initializeFirebaseAppCheck(firebaseApp, {
      analytics,
      runtimeMode: 'local_prod_firebase',
    });

    expect(FirebaseAppCheck.initialize).toHaveBeenCalledWith({
      provider: { siteKey: 'site-key' },
      isTokenAutoRefreshEnabled: true,
      debugToken: 'debug-token',
    });
  });

  it('should skip initialization when the site key is not configured', async () => {
    const consoleWarnSpy = vi
      .spyOn(console, 'warn')
      .mockImplementation(() => undefined);

    await initializeFirebaseAppCheck(firebaseApp, {
      analytics,
      runtimeMode: 'local_prod_firebase',
    });

    expect(FirebaseAppCheck.initialize).not.toHaveBeenCalled();
    expect(consoleWarnSpy).toHaveBeenCalledWith(
      '[AppCheck] Skipping Firebase App Check because NX_APP_BITE_TRIBE_APP_CHECK_SITE_KEY is not configured. NX_APP_BITE_TRIBE_APP_CHECK_DEBUG_TOKEN does not replace the site key.',
    );
    expect(logEvent).toHaveBeenCalledWith(
      analytics,
      'app_check_skipped',
      expect.objectContaining({
        has_debug_token: false,
        has_site_key: false,
        platform: 'web',
        provider: 'none',
        reason: 'missing_site_key',
        runtime_mode: 'local_prod_firebase',
      }),
    );

    consoleWarnSpy.mockRestore();
  });

  it('should skip initialization quietly when the client connects to simulators', async () => {
    const consoleInfoSpy = vi
      .spyOn(console, 'info')
      .mockImplementation(() => undefined);
    process.env['NX_APP_BITE_TRIBE_IS_DEV'] = 'true';
    process.env['NX_APP_BITE_TRIBE_APP_CHECK_SITE_KEY'] = 'site-key';
    process.env['NX_APP_BITE_TRIBE_APP_CHECK_DEBUG_TOKEN'] = 'debug-token';

    await initializeFirebaseAppCheck(firebaseApp, {
      analytics,
      runtimeMode: 'dev_simulator',
    });

    expect(FirebaseAppCheck.initialize).not.toHaveBeenCalled();
    expect(consoleInfoSpy).not.toHaveBeenCalled();
    expect(logEvent).not.toHaveBeenCalled();
    expect(FirebaseAnalytics.logEvent).not.toHaveBeenCalled();

    consoleInfoSpy.mockRestore();
  });

  it('should initialize the iOS Firebase JS SDK bridge with native tokens', async () => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('ios');

    await initializeFirebaseAppCheck(firebaseApp, {
      analytics,
      runtimeMode: 'local_prod_firebase',
    });

    expect(FirebaseAppCheck.setTokenAutoRefreshEnabled).toHaveBeenCalledWith({
      enabled: true,
    });
    expect(CustomProvider).toHaveBeenCalledWith({
      getToken: expect.any(Function),
    });
    expect(initializeAppCheck).toHaveBeenCalledWith(firebaseApp, {
      provider: { getToken: expect.any(Function) },
      isTokenAutoRefreshEnabled: true,
    });

    const customProviderOptions = (CustomProvider as Mock).mock.calls[0][0];

    await expect(customProviderOptions.getToken()).resolves.toEqual({
      token: 'native-token',
      expireTimeMillis: 123,
    });
    expect(FirebaseAppCheck.getToken).toHaveBeenCalledWith({
      forceRefresh: false,
    });
    expect(FirebaseAnalytics.logEvent).toHaveBeenCalledWith({
      name: 'app_check_startup_started',
      params: {
        device_class: 'physical',
        has_debug_token: false,
        has_site_key: false,
        runtime_mode: 'local_prod_firebase',
      },
    });
    expect(FirebaseAnalytics.logEvent).toHaveBeenCalledWith({
      name: 'app_check_startup_completed',
      params: expect.objectContaining({
        duration_ms: expect.any(Number),
        has_debug_token: false,
        has_site_key: false,
        platform: 'ios',
        provider: 'native_bridge',
        runtime_mode: 'local_prod_firebase',
      }),
    });
    expect(logEvent).not.toHaveBeenCalled();
  });

  it('should initialize the Android Firebase JS SDK bridge with native tokens', async () => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');

    await initializeFirebaseAppCheck(firebaseApp, {
      analytics,
      runtimeMode: 'local_prod_firebase',
    });

    expect(FirebaseAppCheck.setTokenAutoRefreshEnabled).toHaveBeenCalledWith({
      enabled: true,
    });
    expect(CustomProvider).toHaveBeenCalledWith({
      getToken: expect.any(Function),
    });
    expect(initializeAppCheck).toHaveBeenCalledWith(firebaseApp, {
      provider: { getToken: expect.any(Function) },
      isTokenAutoRefreshEnabled: true,
    });

    const customProviderOptions = (CustomProvider as Mock).mock.calls[0][0];

    await expect(customProviderOptions.getToken()).resolves.toEqual({
      token: 'native-token',
      expireTimeMillis: 123,
    });
    expect(FirebaseAppCheck.getToken).toHaveBeenCalledWith({
      forceRefresh: false,
    });
    expect(FirebaseAppCheck.initialize).not.toHaveBeenCalled();
    expect(FirebaseAnalytics.logEvent).toHaveBeenCalledWith({
      name: 'app_check_startup_completed',
      params: expect.objectContaining({
        platform: 'android',
        provider: 'native_bridge',
        runtime_mode: 'local_prod_firebase',
      }),
    });
    expect(logEvent).not.toHaveBeenCalled();
  });

  it('should add a short expiry fallback when native token expiry is unavailable', async () => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('ios');
    const dateNowSpy = vi.spyOn(Date, 'now').mockReturnValue(1_000);
    // The startup preflight now spends a `getToken` of its own before the
    // CustomProvider is ever asked, so this fixture answers every call.
    vi.spyOn(FirebaseAppCheck, 'getToken').mockResolvedValue({
      token: 'native-token-without-expiry',
    });

    await initializeFirebaseAppCheck(firebaseApp, {
      analytics,
      runtimeMode: 'local_prod_firebase',
    });

    const customProviderOptions = (CustomProvider as Mock).mock.calls[0][0];

    await expect(customProviderOptions.getToken()).resolves.toEqual({
      token: 'native-token-without-expiry',
      expireTimeMillis: 301_000,
    });

    dateNowSpy.mockRestore();
  });

  it('should skip initialization on unsupported native platforms', async () => {
    const consoleInfoSpy = vi
      .spyOn(console, 'info')
      .mockImplementation(() => undefined);
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue(
      'electron' as ReturnType<typeof Capacitor.getPlatform>,
    );

    await initializeFirebaseAppCheck(firebaseApp, {
      analytics,
      runtimeMode: 'local_prod_firebase',
    });

    expect(initializeAppCheck).not.toHaveBeenCalled();
    expect(FirebaseAppCheck.initialize).not.toHaveBeenCalled();
    expect(consoleInfoSpy).toHaveBeenCalledWith(
      '[AppCheck] Skipping Firebase App Check on unsupported platform: other',
    );

    consoleInfoSpy.mockRestore();
  });

  it('should initialize App Check only once', async () => {
    process.env['NX_APP_BITE_TRIBE_APP_CHECK_SITE_KEY'] = 'site-key';

    await initializeFirebaseAppCheck(firebaseApp);
    await initializeFirebaseAppCheck(firebaseApp);

    expect(FirebaseAppCheck.initialize).toHaveBeenCalledTimes(1);
  });

  it('should initialize native App Check bridge only once', async () => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');

    await initializeFirebaseAppCheck(firebaseApp);
    await initializeFirebaseAppCheck(firebaseApp);

    expect(FirebaseAppCheck.setTokenAutoRefreshEnabled).toHaveBeenCalledTimes(
      1,
    );
    expect(initializeAppCheck).toHaveBeenCalledTimes(1);
  });

  it('should log initialization failures without throwing', async () => {
    const consoleWarnSpy = vi
      .spyOn(console, 'warn')
      .mockImplementation(() => undefined);
    const error = new Error('App Check failed');
    vi.spyOn(FirebaseAppCheck, 'initialize').mockRejectedValueOnce(error);
    process.env['NX_APP_BITE_TRIBE_APP_CHECK_SITE_KEY'] = 'site-key';

    await expect(
      initializeFirebaseAppCheck(firebaseApp, {
        analytics,
        runtimeMode: 'local_prod_firebase',
      }),
    ).resolves.toMatchObject({
      ready: true,
      enforced: false,
      status: 'failed',
    });

    expect(consoleWarnSpy).toHaveBeenCalledWith(
      '[AppCheck] Firebase App Check initialization failed; continuing under transitional policy',
      error,
    );
    expect(logEvent).toHaveBeenCalledWith(
      analytics,
      'app_check_initialization_failed',
      expect.objectContaining({
        platform: 'web',
        provider: 'recaptcha_enterprise',
        reason: 'initialization_error',
        runtime_mode: 'local_prod_firebase',
        transitional_policy: 'continue_after_failure',
      }),
    );

    consoleWarnSpy.mockRestore();
  });

  it('should log native bridge initialization failures without throwing', async () => {
    const consoleWarnSpy = vi
      .spyOn(console, 'warn')
      .mockImplementation(() => undefined);
    const error = new Error('Native App Check failed');
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    vi.spyOn(
      FirebaseAppCheck,
      'setTokenAutoRefreshEnabled',
    ).mockRejectedValueOnce(error);

    await expect(
      initializeFirebaseAppCheck(firebaseApp, {
        analytics,
        runtimeMode: 'local_prod_firebase',
      }),
    ).resolves.toMatchObject({
      ready: true,
      enforced: false,
      status: 'failed',
    });

    expect(consoleWarnSpy).toHaveBeenCalledWith(
      '[AppCheck] Android Firebase App Check bridge initialization failed; continuing under transitional policy',
      error,
    );
    expect(initializeAppCheck).not.toHaveBeenCalled();

    consoleWarnSpy.mockRestore();
  });

  it.each(['ios', 'android'] as const)(
    'should not log native App Check token values on %s',
    async (platform) => {
      const consoleInfoSpy = vi
        .spyOn(console, 'info')
        .mockImplementation(() => undefined);
      const consoleWarnSpy = vi
        .spyOn(console, 'warn')
        .mockImplementation(() => undefined);
      vi.spyOn(Capacitor, 'getPlatform').mockReturnValue(platform);

      await initializeFirebaseAppCheck(firebaseApp);

      const loggedValues = [
        ...consoleInfoSpy.mock.calls.flat(),
        ...consoleWarnSpy.mock.calls.flat(),
      ];

      expect(loggedValues).not.toContain('native-token');

      consoleInfoSpy.mockRestore();
      consoleWarnSpy.mockRestore();
    },
  );

  describe('enforced mode', () => {
    it('should report enforcement from the environment flag', () => {
      expect(isFirebaseAppCheckEnforced()).toBe(false);

      process.env['NX_APP_BITE_TRIBE_APP_CHECK_ENFORCED'] = 'true';
      expect(isFirebaseAppCheckEnforced()).toBe(true);
    });

    it('should be ready when the provider registers and a token is obtained', async () => {
      process.env['NX_APP_BITE_TRIBE_APP_CHECK_ENFORCED'] = 'true';
      process.env['NX_APP_BITE_TRIBE_APP_CHECK_SITE_KEY'] = 'site-key';

      const readiness = await initializeFirebaseAppCheck(firebaseApp, {
        analytics,
        runtimeMode: 'production',
      });

      expect(FirebaseAppCheck.getToken).toHaveBeenCalledWith({
        forceRefresh: false,
      });
      expect(readiness).toMatchObject({
        ready: true,
        enforced: true,
        status: 'completed',
      });
    });

    it('should block when the token preflight returns no token', async () => {
      process.env['NX_APP_BITE_TRIBE_APP_CHECK_ENFORCED'] = 'true';
      process.env['NX_APP_BITE_TRIBE_APP_CHECK_SITE_KEY'] = 'site-key';
      vi.spyOn(FirebaseAppCheck, 'getToken').mockResolvedValueOnce({
        token: '',
        expireTimeMillis: 0,
      });

      const readiness = await initializeFirebaseAppCheck(firebaseApp, {
        analytics,
        runtimeMode: 'production',
      });

      expect(readiness.ready).toBe(false);
      expect(logEvent).toHaveBeenCalledWith(
        analytics,
        'app_check_enforced_blocked',
        expect.objectContaining({ platform: 'web' }),
      );
    });

    it('should block when the token preflight throws', async () => {
      const consoleWarnSpy = vi
        .spyOn(console, 'warn')
        .mockImplementation(() => undefined);
      process.env['NX_APP_BITE_TRIBE_APP_CHECK_ENFORCED'] = 'true';
      process.env['NX_APP_BITE_TRIBE_IS_DEV'] = 'false';
      process.env['NX_APP_BITE_TRIBE_APP_CHECK_SITE_KEY'] = 'site-key';
      vi.spyOn(FirebaseAppCheck, 'getToken').mockRejectedValueOnce(
        new Error('no token'),
      );

      const readiness = await initializeFirebaseAppCheck(firebaseApp, {
        analytics,
        runtimeMode: 'local_prod_firebase',
      });

      expect(readiness.ready).toBe(false);
      consoleWarnSpy.mockRestore();
    });

    it('should fail closed when the site key is missing under enforcement', async () => {
      const consoleWarnSpy = vi
        .spyOn(console, 'warn')
        .mockImplementation(() => undefined);
      process.env['NX_APP_BITE_TRIBE_APP_CHECK_ENFORCED'] = 'true';

      const readiness = await initializeFirebaseAppCheck(firebaseApp, {
        analytics,
        runtimeMode: 'production',
      });

      expect(FirebaseAppCheck.getToken).not.toHaveBeenCalled();
      expect(readiness).toMatchObject({
        ready: false,
        enforced: true,
        status: 'skipped',
        reason: 'missing_site_key',
      });
      consoleWarnSpy.mockRestore();
    });

    it('should stay ready in dev simulator mode even when enforced', async () => {
      process.env['NX_APP_BITE_TRIBE_APP_CHECK_ENFORCED'] = 'true';
      process.env['NX_APP_BITE_TRIBE_IS_DEV'] = 'true';

      const readiness = await initializeFirebaseAppCheck(firebaseApp, {
        analytics,
        runtimeMode: 'dev_simulator',
      });

      expect(readiness).toMatchObject({ ready: true, status: 'skipped' });
    });
  });

  describe('token preflight', () => {
    const flushPendingPreflight = (): Promise<void> =>
      new Promise((resolve) => setTimeout(resolve, 0));

    it('should preflight a token and report the outcome when enforcement is off', async () => {
      vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('ios');

      await initializeFirebaseAppCheck(firebaseApp, {
        analytics,
        runtimeMode: 'production',
      });
      await flushPendingPreflight();

      expect(FirebaseAppCheck.getToken).toHaveBeenCalledWith({
        forceRefresh: false,
      });
      expect(FirebaseAnalytics.logEvent).toHaveBeenCalledWith({
        name: 'app_check_token_preflight',
        params: expect.objectContaining({
          device_class: 'physical',
          runtime_mode: 'production',
          succeeded: true,
          trigger: 'startup',
        }),
      });
    });

    it('should report a failed preflight without blocking a non-enforced startup', async () => {
      vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('ios');
      vi.spyOn(FirebaseAppCheck, 'getToken').mockRejectedValue(
        new Error('App Attest is not supported'),
      );

      const readiness = await initializeFirebaseAppCheck(firebaseApp, {
        analytics,
        runtimeMode: 'production',
      });
      await flushPendingPreflight();

      // The whole point of issue #1221: attestation failed, startup is still
      // allowed to continue, and telemetry says so.
      expect(readiness.ready).toBe(true);
      expect(FirebaseAnalytics.logEvent).toHaveBeenCalledWith({
        name: 'app_check_token_preflight',
        params: expect.objectContaining({
          reason: 'token_request_failed',
          succeeded: false,
          trigger: 'startup',
        }),
      });
    });

    it('should report an empty token as a failed preflight', async () => {
      vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('ios');
      vi.spyOn(FirebaseAppCheck, 'getToken').mockResolvedValue({
        token: '',
        expireTimeMillis: 123,
      });

      await initializeFirebaseAppCheck(firebaseApp, {
        analytics,
        runtimeMode: 'production',
      });
      await flushPendingPreflight();

      expect(FirebaseAnalytics.logEvent).toHaveBeenCalledWith({
        name: 'app_check_token_preflight',
        params: expect.objectContaining({
          reason: 'empty_token',
          succeeded: false,
        }),
      });
    });

    it('should not preflight when no provider was registered', async () => {
      process.env['NX_APP_BITE_TRIBE_IS_DEV'] = 'true';

      await initializeFirebaseAppCheck(firebaseApp, {
        analytics,
        runtimeMode: 'production',
      });
      await flushPendingPreflight();

      expect(FirebaseAppCheck.getToken).not.toHaveBeenCalled();
    });

    it('should block an enforced startup when the preflight fails', async () => {
      process.env['NX_APP_BITE_TRIBE_APP_CHECK_ENFORCED'] = 'true';
      vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('ios');
      vi.spyOn(FirebaseAppCheck, 'getToken').mockRejectedValue(
        new Error('App Attest is not supported'),
      );

      const readiness = await initializeFirebaseAppCheck(firebaseApp, {
        analytics,
        runtimeMode: 'production',
      });

      expect(readiness.ready).toBe(false);
      expect(FirebaseAnalytics.logEvent).toHaveBeenCalledWith({
        name: 'app_check_token_preflight',
        params: expect.objectContaining({
          succeeded: false,
          trigger: 'startup',
        }),
      });
    });
  });

  describe('device class attribution', () => {
    it.each([
      ['ios' as const, true, 'virtual'],
      ['ios' as const, false, 'physical'],
      ['android' as const, true, 'virtual'],
    ])(
      'should report a %s client with isVirtual %s as %s',
      async (platform, isVirtual, deviceClass) => {
        vi.spyOn(Capacitor, 'getPlatform').mockReturnValue(platform);
        vi.mocked(Device.getInfo).mockResolvedValue({ isVirtual } as Awaited<
          ReturnType<typeof Device.getInfo>
        >);

        await initializeFirebaseAppCheck(firebaseApp, {
          analytics,
          runtimeMode: 'production',
        });

        expect(FirebaseAnalytics.logEvent).toHaveBeenCalledWith({
          name: 'app_check_startup_completed',
          params: expect.objectContaining({ device_class: deviceClass }),
        });
      },
    );

    it('should report a web client as unknown rather than as physical hardware', async () => {
      process.env['NX_APP_BITE_TRIBE_APP_CHECK_SITE_KEY'] = 'site-key';

      await initializeFirebaseAppCheck(firebaseApp, {
        analytics,
        runtimeMode: 'production',
      });

      expect(Device.getInfo).not.toHaveBeenCalled();
      expect(logEvent).toHaveBeenCalledWith(
        analytics,
        'app_check_startup_completed',
        expect.objectContaining({ device_class: 'unknown' }),
      );
    });

    it('should fall back to unknown when the device lookup fails', async () => {
      vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('ios');
      vi.mocked(Device.getInfo).mockRejectedValue(
        new Error('plugin unavailable'),
      );

      const readiness = await initializeFirebaseAppCheck(firebaseApp, {
        analytics,
        runtimeMode: 'production',
      });

      expect(readiness.ready).toBe(true);
      expect(FirebaseAnalytics.logEvent).toHaveBeenCalledWith({
        name: 'app_check_startup_completed',
        params: expect.objectContaining({ device_class: 'unknown' }),
      });
    });
  });

  describe('refreshFirebaseAppCheckReadiness', () => {
    it('should always be ready when enforcement is off', async () => {
      const readiness = await refreshFirebaseAppCheckReadiness();

      expect(readiness.ready).toBe(true);
      expect(FirebaseAppCheck.getToken).not.toHaveBeenCalled();
    });

    // Issue #1621: a re-check runs after a token request has just failed, so
    // the cached answer it would otherwise get back is the one that failed.
    it('should force a token refresh rather than re-issue the failed call', async () => {
      process.env['NX_APP_BITE_TRIBE_APP_CHECK_ENFORCED'] = 'true';

      const readiness = await refreshFirebaseAppCheckReadiness({
        analytics,
        runtimeMode: 'production',
      });

      expect(FirebaseAppCheck.getToken).toHaveBeenCalledWith({
        forceRefresh: true,
      });
      expect(readiness.ready).toBe(true);
    });

    it('should stay blocked when enforced and the token is still unavailable', async () => {
      process.env['NX_APP_BITE_TRIBE_APP_CHECK_ENFORCED'] = 'true';
      vi.spyOn(FirebaseAppCheck, 'getToken').mockRejectedValueOnce(
        new Error('still no token'),
      );

      const readiness = await refreshFirebaseAppCheckReadiness({
        analytics,
        runtimeMode: 'production',
      });

      expect(readiness.ready).toBe(false);
    });

    it('should report the retry preflight outcome', async () => {
      process.env['NX_APP_BITE_TRIBE_APP_CHECK_ENFORCED'] = 'true';

      await refreshFirebaseAppCheckReadiness({
        analytics,
        runtimeMode: 'production',
      });

      expect(logEvent).toHaveBeenCalledWith(
        analytics,
        'app_check_token_preflight',
        expect.objectContaining({ succeeded: true, trigger: 'retry' }),
      );
    });

    it('should report the recovery preflight under its own trigger', async () => {
      process.env['NX_APP_BITE_TRIBE_APP_CHECK_ENFORCED'] = 'true';

      await refreshFirebaseAppCheckReadiness({
        analytics,
        runtimeMode: 'production',
        trigger: 'recovery',
      });

      expect(logEvent).toHaveBeenCalledWith(
        analytics,
        'app_check_token_preflight',
        expect.objectContaining({ succeeded: true, trigger: 'recovery' }),
      );
    });

    // Issue #1621: the flag says what this build does about App Check, not what
    // the Console enforces, and a recovery runs only after the Console has
    // already refused a request. Trusting the flag there reports a page healthy
    // that cannot reach Firebase.
    it('should check the token on a recovery even when the flag is off', async () => {
      const readiness = await refreshFirebaseAppCheckReadiness({
        analytics,
        runtimeMode: 'production',
        trigger: 'recovery',
      });

      expect(FirebaseAppCheck.getToken).toHaveBeenCalledWith({
        forceRefresh: true,
      });
      expect(readiness.ready).toBe(true);
    });

    it('should report a recovery as blocked when the token is still refused', async () => {
      vi.spyOn(FirebaseAppCheck, 'getToken').mockRejectedValueOnce(
        new Error('still no token'),
      );

      const readiness = await refreshFirebaseAppCheckReadiness({
        analytics,
        runtimeMode: 'production',
        trigger: 'recovery',
      });

      expect(readiness.ready).toBe(false);
      expect(readiness.reason).toBe('token_request_failed');
    });

    // Issue #1465: the re-checks run by themselves now, four to a wait, and
    // `app_check_enforced_blocked` counts clients rather than attempts.
    describe('reporting a failed re-check as blocked', () => {
      const failRecheck = async (options: {
        trigger: 'recovery' | 'retry';
        attempt?: number;
      }): Promise<void> => {
        process.env['NX_APP_BITE_TRIBE_APP_CHECK_ENFORCED'] = 'true';
        vi.spyOn(FirebaseAppCheck, 'getToken').mockRejectedValueOnce(
          new Error('still no token'),
        );

        await refreshFirebaseAppCheckReadiness({
          analytics,
          runtimeMode: 'production',
          ...options,
        });
      };

      const blockedEvents = (): unknown[] =>
        vi
          .mocked(logEvent)
          .mock.calls.filter(
            ([, eventName]) => eventName === 'app_check_enforced_blocked',
          );

      it('should stay quiet on an automatic cold-start attempt, which startup already reported', async () => {
        await failRecheck({ trigger: 'retry', attempt: 1 });

        expect(blockedEvents()).toHaveLength(0);
        expect(logEvent).toHaveBeenCalledWith(
          analytics,
          'app_check_token_preflight',
          expect.objectContaining({ succeeded: false, trigger: 'retry' }),
        );
      });

      it('should announce a mid-session loss on its first attempt', async () => {
        await failRecheck({ trigger: 'recovery', attempt: 1 });

        expect(blockedEvents()).toHaveLength(1);
      });

      it('should stay quiet on the later attempts of a mid-session recovery', async () => {
        await failRecheck({ trigger: 'recovery', attempt: 2 });

        expect(blockedEvents()).toHaveLength(0);
      });

      it('should report a tapped retry that failed', async () => {
        await failRecheck({ trigger: 'retry' });

        expect(blockedEvents()).toHaveLength(1);
      });
    });

    it('should not ask for a token in dev mode', async () => {
      process.env['NX_APP_BITE_TRIBE_IS_DEV'] = 'true';

      const readiness = await refreshFirebaseAppCheckReadiness({
        analytics,
        runtimeMode: 'dev_simulator',
        trigger: 'recovery',
      });

      expect(readiness.ready).toBe(true);
      expect(readiness.reason).toBe('dev_mode');
      expect(FirebaseAppCheck.getToken).not.toHaveBeenCalled();
    });

    // The SDK's own one-day backoff after a 403. No wait inside the page
    // outlives it, so it is told apart from an ordinary failed request and
    // reported, rather than counted with it (issue #1621).
    it('should report the SDK throttle as its own state', async () => {
      process.env['NX_APP_BITE_TRIBE_APP_CHECK_ENFORCED'] = 'true';
      vi.spyOn(FirebaseAppCheck, 'getToken').mockRejectedValueOnce(
        Object.assign(
          new Error('AppCheck: Requests throttled due to previous 403 error.'),
          {
            code: 'appCheck/throttled',
          },
        ),
      );

      const readiness = await refreshFirebaseAppCheckReadiness({
        analytics,
        runtimeMode: 'production',
        trigger: 'recovery',
      });

      expect(readiness.ready).toBe(false);
      expect(readiness.reason).toBe('token_throttled');
      expect(logEvent).toHaveBeenCalledWith(
        analytics,
        'app_check_throttled',
        expect.objectContaining({ platform: 'web', trigger: 'recovery' }),
      );
    });
  });

  describe(reportFirebaseAppCheckRecovered.name, () => {
    it('should emit the recovery with what ended the block', async () => {
      await reportFirebaseAppCheckRecovered({
        analytics,
        runtimeMode: 'production',
        trigger: 'retry',
        attempt: 3,
      });

      expect(logEvent).toHaveBeenCalledWith(
        analytics,
        'app_check_recovered',
        expect.objectContaining({
          attempt: 3,
          platform: 'web',
          trigger: 'retry',
        }),
      );
    });
  });

  describe(onFirebaseAppCheckTokenChanged.name, () => {
    type TokenChanged = (event: { token: string }) => void;

    const subscribe = async (
      listener: () => void,
    ): Promise<{ emit: TokenChanged; stop: () => void; remove: Mock }> => {
      const remove = vi.fn().mockResolvedValue(undefined);
      vi.mocked(FirebaseAppCheck.addListener).mockResolvedValueOnce({
        remove,
      } as never);

      const stop = await onFirebaseAppCheckTokenChanged(listener);
      const emit = vi.mocked(FirebaseAppCheck.addListener).mock
        .calls[0][1] as unknown as TokenChanged;

      return { emit, stop, remove };
    };

    it('should call back when the SDK holds a new token', async () => {
      const listener = vi.fn();
      const { emit } = await subscribe(listener);

      emit({ token: 'fresh-token' });

      expect(FirebaseAppCheck.addListener).toHaveBeenCalledWith(
        'tokenChanged',
        expect.any(Function),
      );
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('should not call back for an empty token', async () => {
      const listener = vi.fn();
      const { emit } = await subscribe(listener);

      emit({ token: '' });

      expect(listener).not.toHaveBeenCalled();
    });

    it('should stop listening through the returned function', async () => {
      const { stop, remove } = await subscribe(vi.fn());

      stop();

      expect(remove).toHaveBeenCalledTimes(1);
    });

    // The listener is a shortcut. Losing it must not take startup with it.
    it('should survive a plugin that cannot subscribe', async () => {
      vi.mocked(FirebaseAppCheck.addListener).mockRejectedValueOnce(
        new Error('not implemented'),
      );

      const stop = await onFirebaseAppCheckTokenChanged(vi.fn());

      expect(() => stop()).not.toThrow();
    });
  });

  describe(isAppCheckRefusal.name, () => {
    it.each([
      ['Firebase App Check token is invalid.'],
      ['AppCheck: Requests throttled due to previous 403 error.'],
      ['Error while retrieving App Check token'],
    ])('should recognize %s as an App Check refusal', (message) => {
      expect(isAppCheckRefusal(new Error(message))).toBe(true);
    });

    it('should recognize a refusal carried on the error code', () => {
      expect(isAppCheckRefusal({ code: 'appCheck/fetch-status-error' })).toBe(
        true,
      );
    });

    it.each([
      [new Error('The password is invalid.')],
      [{ code: 'auth/wrong-password' }],
      [undefined],
      [null],
    ])('should not mistake %s for an App Check refusal', (error) => {
      expect(isAppCheckRefusal(error)).toBe(false);
    });
  });
});
