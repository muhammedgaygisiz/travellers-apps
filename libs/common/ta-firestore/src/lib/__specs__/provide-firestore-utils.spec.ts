import {
  createFirebaseAppCheckInitializer,
  createFirebaseStartupInitializer,
  FIREBASE_APP,
  FIREBASE_AUTH,
  FIREBASE_FIRESTORE,
  provideFirestoreUtils,
} from '../provide-firestore-utils';
import { EnvironmentProviders, ErrorHandler, Provider } from '@angular/core';
import { FirebaseErrorHandlerService } from '../analytics/firebase-error-handler.service';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import * as storageUtils from 'firebase/storage';
import * as simulatorUtils from '../provide-firestore-simulator';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentSingleTabManager,
} from 'firebase/firestore';
import { Capacitor } from '@capacitor/core';
import * as appCheckUtils from '../initialize-firebase-app-check';
import { preloadFirestoreWebPlugin } from '../preload-firestore-web-plugin';
import { FirebaseApp, FirebaseOptions, initializeApp } from 'firebase/app';
import { Firestore } from 'firebase/firestore';
import { Analytics } from 'firebase/analytics';
import { Emulators } from 'utils';
import { FIREBASE_ANALYTICS } from '../analytics/provide-firestore-analytics';
import type { Mock, MockInstance } from 'vitest';

vi.mock('firebase/app');
vi.mock('firebase/firestore');
vi.mock('firebase/auth');
vi.mock('firebase/storage', () => ({
  getStorage: vi.fn(),
}));

const READY: appCheckUtils.AppCheckReadiness = {
  ready: true,
  enforced: false,
  status: 'completed',
  provider: 'recaptcha_enterprise',
  platform: 'web',
};

const BLOCKED: appCheckUtils.AppCheckReadiness = {
  ready: false,
  enforced: true,
  status: 'failed',
  provider: 'recaptcha_enterprise',
  platform: 'web',
  reason: 'initialization_error',
};

vi.mock('../initialize-firebase-app-check', () => ({
  initializeFirebaseAppCheck: vi.fn(),
  onFirebaseAppCheckTokenChanged: vi.fn(),
  refreshFirebaseAppCheckReadiness: vi.fn(),
  reportFirebaseAppCheckRecovered: vi.fn(),
}));

vi.mock('../provide-firestore-simulator', () => ({
  provideFirestoreSimulator: vi.fn().mockResolvedValue([]),
}));

vi.mock('@capacitor/core');
vi.mock('../preload-firestore-web-plugin', () => ({
  preloadFirestoreWebPlugin: vi.fn(async () => undefined),
}));

describe(provideFirestoreUtils.name, () => {
  const firebaseApp = { name: 'bite-tribe' } as unknown as FirebaseApp;
  const firestore = { app: firebaseApp } as unknown as Firestore;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(initializeApp).mockReturnValue(firebaseApp);
    vi.mocked(initializeFirestore).mockReturnValue(firestore);
    vi.mocked(appCheckUtils.initializeFirebaseAppCheck).mockResolvedValue(
      READY,
    );
    vi.mocked(appCheckUtils.onFirebaseAppCheckTokenChanged).mockResolvedValue(
      () => undefined,
    );
    vi.mocked(appCheckUtils.reportFirebaseAppCheckRecovered).mockResolvedValue(
      undefined,
    );
    vi.mocked(appCheckUtils.refreshFirebaseAppCheckReadiness).mockResolvedValue(
      READY,
    );
  });

  // The runtime mode is derived from `NX_APP_BITE_TRIBE_IS_DEV`, which Nx reads
  // out of a developer's local `.env` and puts into the task environment. Both
  // branches are pinned here: inheriting the ambient value made the expectation
  // depend on the machine the suite runs on, so it passed in CI and failed on a
  // workstation configured for the emulators.
  describe('the App Check startup initializer', () => {
    const originalIsDev = process.env['NX_APP_BITE_TRIBE_IS_DEV'];

    const setIsDev = (value: string | undefined): void => {
      if (value === undefined) {
        delete process.env['NX_APP_BITE_TRIBE_IS_DEV'];

        return;
      }

      process.env['NX_APP_BITE_TRIBE_IS_DEV'] = value;
    };

    afterEach(() => {
      setIsDev(originalIsDev);
    });

    it('is created without calling App Check during provider construction', async () => {
      setIsDev('false');

      const initializeAppCheckSpy = vi.spyOn(
        appCheckUtils,
        'initializeFirebaseAppCheck',
      );

      provideFirestoreUtils({} as FirebaseOptions);

      expect(initializeAppCheckSpy).not.toHaveBeenCalled();

      const analytics = {} as unknown as Analytics;
      const initializer = createFirebaseAppCheckInitializer(
        firebaseApp,
        { production: true },
        analytics,
      );

      await initializer();

      expect(initializeAppCheckSpy).toHaveBeenCalledWith(firebaseApp, {
        analytics,
        runtimeMode: 'production',
      });
    });

    it('reports the simulator runtime mode when the app runs against the emulators', async () => {
      setIsDev('true');

      const analytics = {} as unknown as Analytics;

      await createFirebaseAppCheckInitializer(
        firebaseApp,
        { production: true },
        analytics,
      )();

      expect(appCheckUtils.initializeFirebaseAppCheck).toHaveBeenCalledWith(
        firebaseApp,
        {
          analytics,
          runtimeMode: 'dev_simulator',
        },
      );
    });
  });

  /**
   * A gate that keeps the one piece of state the initializer reads back:
   * whether the shell is blocked. Starting a recovery blocks it and marking it
   * ready lifts it, as the real service does.
   */
  const createGate = (): {
    readiness: {
      isBlocked: Mock;
      markReady: Mock;
      registerRetryHandler: Mock;
      startRecovery: Mock;
    };
    startNavigation: Mock;
    state: { blocked: boolean };
  } => {
    const state = { blocked: false };

    return {
      readiness: {
        isBlocked: vi.fn(() => state.blocked),
        markReady: vi.fn(() => {
          state.blocked = false;
        }),
        registerRetryHandler: vi.fn(),
        startRecovery: vi.fn(async () => {
          state.blocked = true;
        }),
      },
      startNavigation: vi.fn(),
      state,
    };
  };

  /** The callback the initializer handed to the token listener. */
  const tokenListener = (): (() => void) =>
    vi.mocked(appCheckUtils.onFirebaseAppCheckTokenChanged).mock.calls[0][0];

  it('should initialize App Check, then auth, then start navigation when ready', async () => {
    const calls: string[] = [];
    vi.mocked(appCheckUtils.initializeFirebaseAppCheck).mockImplementationOnce(
      async () => {
        calls.push('app-check');
        return READY;
      },
    );
    const authService = {
      initialize: vi.fn(async () => {
        calls.push('auth');
      }),
    };
    const gate = createGate();
    gate.startNavigation.mockImplementation(() => calls.push('nav'));
    vi.mocked(preloadFirestoreWebPlugin).mockImplementationOnce(async () => {
      calls.push('firestore');
    });

    const initializer = createFirebaseStartupInitializer(
      firebaseApp,
      { production: true },
      {} as unknown as Analytics,
      authService,
      gate,
    );

    await initializer();

    // The Firestore web plugin is loaded before sign-in starts its listeners
    // (issue #1835).
    expect(calls).toEqual(['app-check', 'firestore', 'auth', 'nav']);
    expect(gate.readiness.markReady).toHaveBeenCalled();
    expect(gate.readiness.startRecovery).not.toHaveBeenCalled();
  });

  // Issue #1465: a blocked start waits for its token by itself. It used to
  // mark itself blocked once and sit behind a button.
  it('should start the recovery and hold auth/navigation when App Check is not ready', async () => {
    vi.mocked(appCheckUtils.initializeFirebaseAppCheck).mockResolvedValueOnce(
      BLOCKED,
    );
    const authService = { initialize: vi.fn() };
    const gate = createGate();

    const initializer = createFirebaseStartupInitializer(
      firebaseApp,
      { production: true },
      null,
      authService,
      gate,
    );

    await initializer();

    expect(gate.readiness.startRecovery).toHaveBeenCalledTimes(1);
    expect(gate.readiness.registerRetryHandler).toHaveBeenCalledWith(
      expect.any(Function),
    );
    expect(authService.initialize).not.toHaveBeenCalled();
    expect(gate.startNavigation).not.toHaveBeenCalled();
    expect(gate.readiness.markReady).not.toHaveBeenCalled();
  });

  it('should resume auth and navigation when a retry proves readiness', async () => {
    vi.mocked(appCheckUtils.initializeFirebaseAppCheck).mockResolvedValueOnce(
      BLOCKED,
    );
    vi.mocked(
      appCheckUtils.refreshFirebaseAppCheckReadiness,
    ).mockResolvedValueOnce(READY);
    const authService = { initialize: vi.fn() };
    const gate = createGate();

    const initializer = createFirebaseStartupInitializer(
      firebaseApp,
      { production: true },
      null,
      authService,
      gate,
    );
    await initializer();

    const retryHandler = gate.readiness.registerRetryHandler.mock
      .calls[0][0] as (context?: { requireToken: boolean }) => Promise<void>;
    await retryHandler();

    expect(appCheckUtils.refreshFirebaseAppCheckReadiness).toHaveBeenCalled();
    expect(gate.readiness.markReady).toHaveBeenCalled();
    expect(authService.initialize).toHaveBeenCalled();
    expect(gate.startNavigation).toHaveBeenCalled();
  });

  // Issue #1465: the recovery has to be countable, or a client that got
  // through and one that gave up look the same.
  it('should report a recovery with the attempt that ended the block', async () => {
    vi.mocked(appCheckUtils.initializeFirebaseAppCheck).mockResolvedValueOnce(
      BLOCKED,
    );
    vi.mocked(
      appCheckUtils.refreshFirebaseAppCheckReadiness,
    ).mockResolvedValueOnce(READY);
    const gate = createGate();

    await createFirebaseStartupInitializer(
      firebaseApp,
      { production: true },
      null,
      { initialize: vi.fn() },
      gate,
    )();

    const retryHandler = gate.readiness.registerRetryHandler.mock
      .calls[0][0] as (context: {
      requireToken: boolean;
      attempt?: number;
    }) => Promise<void>;
    await retryHandler({ requireToken: false, attempt: 2 });

    expect(appCheckUtils.refreshFirebaseAppCheckReadiness).toHaveBeenCalledWith(
      expect.objectContaining({ trigger: 'retry', attempt: 2 }),
    );
    expect(appCheckUtils.reportFirebaseAppCheckRecovered).toHaveBeenCalledWith(
      expect.objectContaining({ trigger: 'retry', attempt: 2 }),
    );
  });

  // Issue #1465: auto-refresh is on, so the SDK can hand over a token before
  // the next re-check asks for one. That token starts the app.
  it('should resume startup when the SDK delivers a token on its own', async () => {
    vi.mocked(appCheckUtils.initializeFirebaseAppCheck).mockResolvedValueOnce(
      BLOCKED,
    );
    const authService = { initialize: vi.fn() };
    const gate = createGate();

    await createFirebaseStartupInitializer(
      firebaseApp,
      { production: true },
      null,
      authService,
      gate,
    )();

    tokenListener()();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(
      appCheckUtils.refreshFirebaseAppCheckReadiness,
    ).not.toHaveBeenCalled();
    expect(appCheckUtils.reportFirebaseAppCheckRecovered).toHaveBeenCalledWith(
      expect.objectContaining({ trigger: 'token_listener' }),
    );
    expect(gate.readiness.markReady).toHaveBeenCalledTimes(1);
    expect(authService.initialize).toHaveBeenCalledTimes(1);
    expect(gate.startNavigation).toHaveBeenCalledTimes(1);
  });

  // Every token refresh on a healthy page reaches the listener too.
  it('should ignore a token that arrives while nothing is blocked', async () => {
    const authService = { initialize: vi.fn() };
    const gate = createGate();

    await createFirebaseStartupInitializer(
      firebaseApp,
      { production: true },
      null,
      authService,
      gate,
    )();

    tokenListener()();
    await Promise.resolve();

    expect(
      appCheckUtils.reportFirebaseAppCheckRecovered,
    ).not.toHaveBeenCalled();
    expect(gate.readiness.markReady).toHaveBeenCalledTimes(1);
    expect(authService.initialize).toHaveBeenCalledTimes(1);
  });

  // A re-check and the listener can find the same token in the same moment.
  it('should count a recovery once when a re-check and the listener both find the token', async () => {
    vi.mocked(appCheckUtils.initializeFirebaseAppCheck).mockResolvedValueOnce(
      BLOCKED,
    );
    vi.mocked(
      appCheckUtils.refreshFirebaseAppCheckReadiness,
    ).mockResolvedValueOnce(READY);
    const authService = { initialize: vi.fn() };
    const gate = createGate();

    await createFirebaseStartupInitializer(
      firebaseApp,
      { production: true },
      null,
      authService,
      gate,
    )();

    const retryHandler = gate.readiness.registerRetryHandler.mock
      .calls[0][0] as (context: { requireToken: boolean }) => Promise<void>;
    await retryHandler({ requireToken: false });
    tokenListener()();
    await Promise.resolve();

    expect(appCheckUtils.reportFirebaseAppCheckRecovered).toHaveBeenCalledTimes(
      1,
    );
    expect(authService.initialize).toHaveBeenCalledTimes(1);
    expect(gate.startNavigation).toHaveBeenCalledTimes(1);
  });

  // Issue #1621: the handler used to be registered only on the failure branch,
  // so a page that started successfully and lost its token afterwards called
  // `retry()` into nothing and a reload was the only way back.
  it('should register a retry handler on a startup that succeeded', async () => {
    const authService = { initialize: vi.fn() };
    const gate = createGate();

    const initializer = createFirebaseStartupInitializer(
      firebaseApp,
      { production: true },
      null,
      authService,
      gate,
    );
    await initializer();

    expect(gate.readiness.registerRetryHandler).toHaveBeenCalledWith(
      expect.any(Function),
    );
  });

  it('should lift the gate on a mid-session recovery without restarting the app', async () => {
    const authService = { initialize: vi.fn() };
    const gate = createGate();

    const initializer = createFirebaseStartupInitializer(
      firebaseApp,
      { production: true },
      null,
      authService,
      gate,
    );
    await initializer();

    expect(authService.initialize).toHaveBeenCalledTimes(1);
    expect(gate.startNavigation).toHaveBeenCalledTimes(1);

    const retryHandler = gate.readiness.registerRetryHandler.mock
      .calls[0][0] as (context: { requireToken: boolean }) => Promise<void>;
    // What `reportTokenLost` does to the real service before it re-checks.
    gate.state.blocked = true;
    await retryHandler({ requireToken: true });

    expect(appCheckUtils.refreshFirebaseAppCheckReadiness).toHaveBeenCalledWith(
      expect.objectContaining({ trigger: 'recovery' }),
    );
    expect(gate.readiness.markReady).toHaveBeenCalledTimes(2);
    // A second auth initialize would register a second `authStateChange`
    // listener, and a second initial navigation would move the operator off the
    // page they were on.
    expect(authService.initialize).toHaveBeenCalledTimes(1);
    expect(gate.startNavigation).toHaveBeenCalledTimes(1);
  });

  it('should re-check under the retry trigger when nothing proved a token missing', async () => {
    vi.mocked(appCheckUtils.initializeFirebaseAppCheck).mockResolvedValueOnce(
      BLOCKED,
    );
    const authService = { initialize: vi.fn() };
    const gate = createGate();

    const initializer = createFirebaseStartupInitializer(
      firebaseApp,
      { production: true },
      null,
      authService,
      gate,
    );
    await initializer();

    const retryHandler = gate.readiness.registerRetryHandler.mock
      .calls[0][0] as (context?: { requireToken: boolean }) => Promise<void>;
    await retryHandler({ requireToken: false });

    expect(appCheckUtils.refreshFirebaseAppCheckReadiness).toHaveBeenCalledWith(
      expect.objectContaining({ trigger: 'retry' }),
    );
  });

  it('should stay blocked when a retry still fails', async () => {
    vi.mocked(appCheckUtils.initializeFirebaseAppCheck).mockResolvedValueOnce(
      BLOCKED,
    );
    vi.mocked(
      appCheckUtils.refreshFirebaseAppCheckReadiness,
    ).mockResolvedValueOnce(BLOCKED);
    const authService = { initialize: vi.fn() };
    const gate = createGate();

    const initializer = createFirebaseStartupInitializer(
      firebaseApp,
      { production: true },
      null,
      authService,
      gate,
    );
    await initializer();

    const retryHandler = gate.readiness.registerRetryHandler.mock
      .calls[0][0] as (context?: { requireToken: boolean }) => Promise<void>;
    await retryHandler();

    expect(gate.readiness.markReady).not.toHaveBeenCalled();
    expect(authService.initialize).not.toHaveBeenCalled();
    expect(gate.startNavigation).not.toHaveBeenCalled();
  });

  describe('given prod mode', () => {
    beforeAll(() => {
      process.env['NX_APP_BITE_TRIBE_IS_DEV'] = 'false';
    });

    afterAll(() => {
      process.env['NX_APP_BITE_TRIBE_IS_DEV'] = undefined;
    });

    // Native Firebase Analytics persists the collection flag (Android
    // SharedPreferences, iOS user defaults), so the DEV-only disable outlives
    // the build that made the call. Production must re-assert it or a device
    // that once ran a dev build stays silent forever (issue #1387).
    describe('the native analytics collection flag', () => {
      it('should be re-enabled on a native platform', () => {
        vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
        vi.mocked(FirebaseAnalytics.setEnabled).mockResolvedValue(undefined);

        provideFirestoreUtils({} as FirebaseOptions, true, undefined, {
          production: true,
        });

        expect(FirebaseAnalytics.setEnabled).toHaveBeenCalledWith({
          enabled: true,
        });
      });

      it('should not be touched on the web, where nothing persists it', () => {
        vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false);

        provideFirestoreUtils({} as FirebaseOptions, true, undefined, {
          production: true,
        });

        expect(FirebaseAnalytics.setEnabled).not.toHaveBeenCalled();
      });
    });

    describe('without analytics', () => {
      it('should initialize firestore utils without connecting to emulators', () => {
        const FIREBASE_OPTIONS = {};
        const WITHOUT_ANALYTICS = false;
        const EMULATORS = {
          auth: { host: 'localhost', port: 9099 },
          firestore: { host: 'localhost', port: 8080 },
          storage: { host: 'localhost', port: 9199 },
        } as unknown as Emulators;

        const providers = provideFirestoreUtils(
          FIREBASE_OPTIONS,
          WITHOUT_ANALYTICS,
          EMULATORS,
          { production: true },
        );

        expect(getRegularProviders(providers)).toEqual([
          {
            provide: FIREBASE_APP,
            useFactory: expect.anything(),
          },
          {
            provide: FIREBASE_FIRESTORE,
            useFactory: expect.anything(),
          },
          {
            provide: FIREBASE_AUTH,
            useFactory: expect.anything(),
          },
        ]);
      });
    });

    describe('with analytics', () => {
      it('should initialize firestore utils without connecting to emulators', () => {
        const FIREBASE_OPTIONS = {};
        const WITH_ANALYTICS = true;
        const EMULATORS = {
          auth: { host: 'localhost', port: 9099 },
          firestore: { host: 'localhost', port: 8080 },
          storage: { host: 'localhost', port: 9199 },
        } as unknown as Emulators;

        const providers = provideFirestoreUtils(
          FIREBASE_OPTIONS,
          WITH_ANALYTICS,
          EMULATORS,
          { production: true },
        );

        expect(getRegularProviders(providers)).toEqual([
          {
            provide: FIREBASE_APP,
            useFactory: expect.anything(),
          },
          {
            provide: FIREBASE_FIRESTORE,
            useFactory: expect.anything(),
          },
          {
            provide: FIREBASE_AUTH,
            useFactory: expect.anything(),
          },
          {
            provide: FIREBASE_ANALYTICS,
            useFactory: expect.anything(),
          },
          {
            provide: ErrorHandler,
            useClass: FirebaseErrorHandlerService,
          },
        ]);
      });
    });
  });

  describe('given dev mode', () => {
    let analyticsSetEnablesSpy: MockInstance;
    let getStorageSpy: MockInstance;
    let provideFirestoreSimulatorSpy: MockInstance;

    beforeAll(() => {
      process.env['NX_APP_BITE_TRIBE_IS_DEV'] = 'true';

      analyticsSetEnablesSpy = vi.spyOn(FirebaseAnalytics, 'setEnabled');
      getStorageSpy = vi.spyOn(storageUtils, 'getStorage');
      provideFirestoreSimulatorSpy = vi
        .spyOn(simulatorUtils, 'provideFirestoreSimulator')
        .mockReturnValue([]);
    });

    afterAll(() => {
      process.env['NX_APP_BITE_TRIBE_IS_DEV'] = undefined;
    });

    it('should initialize firestore utils connecting to emulators', () => {
      const FIREBASE_OPTIONS = {};
      const WITHOUT_ANALYTICS = false;
      const EMULATORS = {
        auth: { host: 'localhost', port: 9099 },
        firestore: { host: 'localhost', port: 8080 },
        storage: { host: 'localhost', port: 9199 },
      } as unknown as Emulators;

      const providers = provideFirestoreUtils(
        FIREBASE_OPTIONS,
        WITHOUT_ANALYTICS,
        EMULATORS,
      );

      expect(analyticsSetEnablesSpy).toHaveBeenCalledWith({ enabled: false });
      expect(getStorageSpy).toHaveBeenCalled();
      expect(provideFirestoreSimulatorSpy).toHaveBeenCalledWith(
        {
          auth: { host: 'localhost', port: 9099 },
          firestore: { host: 'localhost', port: 8080 },
          storage: { host: 'localhost', port: 9199 },
        },
        firebaseApp,
        firestore,
        undefined,
      );

      expect(getRegularProviders(providers)).toEqual([]);
    });

    it('should fall back to standard initialization when no emulators provided', () => {
      const consoleWarnSpy = vi
        .spyOn(console, 'warn')
        .mockImplementation(() => {
          // Mock implementation
        });

      const FIREBASE_OPTIONS = {};
      const WITHOUT_ANALYTICS = false;

      const providers = provideFirestoreUtils(
        FIREBASE_OPTIONS,
        WITHOUT_ANALYTICS,
      );

      expect(analyticsSetEnablesSpy).toHaveBeenCalledWith({ enabled: false });
      // The fallback returns the standard providers, but it is still dev: the
      // production re-enable must not run behind the disable (issue #1387).
      expect(analyticsSetEnablesSpy).not.toHaveBeenCalledWith({
        enabled: true,
      });
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        'DEV ENVIRONMENT - NX_APP_BITE_TRIBE_IS_DEV is true, but no emulators configuration was provided. Falling back to standard Firestore initialization.',
      );

      expect(getRegularProviders(providers)).toEqual(
        expect.arrayContaining([
          {
            provide: FIREBASE_APP,
            useFactory: expect.anything(),
          },
          {
            provide: FIREBASE_FIRESTORE,
            useFactory: expect.anything(),
          },
          {
            provide: FIREBASE_AUTH,
            useFactory: expect.anything(),
          },
        ]),
      );

      consoleWarnSpy.mockRestore();
    });
  });

  // GitHub issue #1902: with the multi-tab cache, one tab sent every tab's
  // reads, so a tab with a dead App Check token got all of them refused.
  describe('the Firestore cache', () => {
    const originalIsDev = process.env['NX_APP_BITE_TRIBE_IS_DEV'];
    const SINGLE_TAB_MANAGER = { kind: 'persistentSingleTab' };
    const PERSISTENT_CACHE = { kind: 'persistent' };
    const EMULATORS = {
      host: 'localhost',
      firestorePort: 8080,
      functionsPort: 5001,
      storagePort: 9199,
      authUrl: 'http://localhost:9099',
    } as unknown as Emulators;

    beforeEach(() => {
      vi.mocked(persistentSingleTabManager).mockReturnValue(
        SINGLE_TAB_MANAGER as unknown as ReturnType<
          typeof persistentSingleTabManager
        >,
      );
      vi.mocked(persistentLocalCache).mockReturnValue(
        PERSISTENT_CACHE as unknown as ReturnType<typeof persistentLocalCache>,
      );
      vi.spyOn(simulatorUtils, 'provideFirestoreSimulator').mockReturnValue([]);
    });

    afterEach(() => {
      process.env['NX_APP_BITE_TRIBE_IS_DEV'] = originalIsDev;
    });

    it('is a persistent cache owned by a single tab in production', () => {
      process.env['NX_APP_BITE_TRIBE_IS_DEV'] = 'false';

      provideFirestoreUtils({}, false);

      expect(persistentLocalCache).toHaveBeenCalledWith({
        tabManager: SINGLE_TAB_MANAGER,
      });
      expect(initializeFirestore).toHaveBeenCalledWith(firebaseApp, {
        localCache: PERSISTENT_CACHE,
      });
    });

    it('is the persistent single-tab cache in dev mode without emulators', () => {
      process.env['NX_APP_BITE_TRIBE_IS_DEV'] = 'true';

      provideFirestoreUtils({}, false);

      expect(initializeFirestore).toHaveBeenCalledWith(firebaseApp, {
        localCache: PERSISTENT_CACHE,
      });
    });

    it('is left to the SDK default against the emulators', () => {
      process.env['NX_APP_BITE_TRIBE_IS_DEV'] = 'true';

      provideFirestoreUtils({}, false, EMULATORS);

      expect(persistentLocalCache).not.toHaveBeenCalled();
      expect(initializeFirestore).toHaveBeenCalledWith(firebaseApp, {});
    });
  });

  describe('native platform check', () => {
    beforeAll(() => {
      process.env['NX_APP_BITE_TRIBE_IS_DEV'] = 'false';
    });

    it('should use initializeAuth when on native platform', () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);

      const FIREBASE_OPTIONS = {};
      const WITHOUT_ANALYTICS = false;

      const providers = provideFirestoreUtils(
        FIREBASE_OPTIONS,
        WITHOUT_ANALYTICS,
      );

      expect(getRegularProviders(providers)).toEqual(
        expect.arrayContaining([
          {
            provide: FIREBASE_AUTH,
            useFactory: expect.anything(),
          },
        ]),
      );
    });

    it('should use getAuth when not on native platform', () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);

      const FIREBASE_OPTIONS = {};
      const WITHOUT_ANALYTICS = false;

      const providers = provideFirestoreUtils(
        FIREBASE_OPTIONS,
        WITHOUT_ANALYTICS,
      );

      expect(getRegularProviders(providers)).toEqual(
        expect.arrayContaining([
          {
            provide: FIREBASE_AUTH,
            useFactory: expect.anything(),
          },
        ]),
      );
    });
  });
});

const getRegularProviders = (
  providers: (EnvironmentProviders | Provider)[],
): (EnvironmentProviders | Provider)[] =>
  providers.filter((provider) => 'provide' in provider);
