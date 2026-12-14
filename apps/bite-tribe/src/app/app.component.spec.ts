import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AppComponent } from './app.component';
import { provideRouter, Router } from '@angular/router';
import { SplashScreen } from '@capacitor/splash-screen';
import { App } from '@capacitor/app';
import { AppForegroundService } from 'bite-tribe/shell';
import { provideMockStore } from '@ngrx/store/testing';
import { of } from 'rxjs';
import { TranslocoService } from '@jsverse/transloco';
import { Network } from '@capacitor/network';
import { Preferences } from '@capacitor/preferences';
import { AnalyticsService, fromAuth } from 'ta-firestore';
import { NetworkStatusService } from 'common/networkstatus';
import type { Mock } from 'vitest';

vi.mock('@capacitor/app', () => ({
  App: {
    addListener: vi.fn(),
    exitApp: vi.fn(),
    minimizeApp: vi.fn(),
    removeAllListeners: vi.fn(),
  },
}));

vi.mock('@capacitor/splash-screen', () => ({
  SplashScreen: {
    hide: vi.fn(),
  },
}));

vi.mock('@capacitor/network', () => ({
  Network: {
    addListener: vi.fn(),
    getStatus: vi.fn(() => of({})),
  },
}));

vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: (): ReturnType<typeof Preferences.get> =>
      Promise.resolve({ value: null }),
  },
}));

const MockTranslocoService = {
  translate: vi.fn((key: string): string => key),
  config: {
    reRenderOnLangChange: vi.fn(),
  },
  langChanges$: of(),
  setActiveLang: vi.fn(),
};

const MockAnalyticsService = { logEvent: vi.fn() };

const MockAppForegroundService = {
  handleAppStateChange: vi.fn(),
  handleNetworkStatusChange: vi.fn(),
};

describe(AppComponent.name, () => {
  let fixture: ComponentFixture<AppComponent>;
  let component: AppComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideMockStore({
          selectors: [
            { selector: fromAuth.selectIsAuthenticated, value: false },
          ],
        }),
        { provide: TranslocoService, useValue: MockTranslocoService },
        { provide: AppForegroundService, useValue: MockAppForegroundService },
        { provide: AnalyticsService, useValue: MockAnalyticsService },
      ],
      imports: [AppComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(AppComponent);
    component = fixture.debugElement.componentInstance;
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should create component', () => {
    expect(component).toBeDefined();
  });

  describe('App Check gate', () => {
    it('should not be blocked by default', () => {
      expect(component.appCheckReadiness.isBlocked()).toBe(false);
    });

    it('should reflect the blocked state from the readiness service', () => {
      component.appCheckReadiness.markBlocked();

      expect(component.appCheckReadiness.isBlocked()).toBe(true);
    });
  });

  describe('backButtonHandler', () => {
    it('should call handleBackButton with correct canGoBack value', () => {
      const minimizeAppSpy = vi.spyOn(App, 'minimizeApp');

      const testCanGoBack = false;
      component.backButtonHandler({ canGoBack: testCanGoBack });

      expect(minimizeAppSpy).toHaveBeenCalled();
    });
  });

  describe('constructor', () => {
    it('should initialize back button handler', () => {
      const appAddListenerSpy = vi.spyOn(App, 'addListener');

      component['initBackbuttonHandler']();

      expect(appAddListenerSpy).toHaveBeenCalledWith(
        'backButton',
        expect.any(Function),
      );
    });

    it('should initialize app state change handler', () => {
      const appAddListenerSpy = vi.spyOn(App, 'addListener');

      component['initAppStateChangeHandler']();

      expect(appAddListenerSpy).toHaveBeenCalledWith(
        'appStateChange',
        expect.any(Function),
      );
    });
  });

  describe('ngOnInit', () => {
    it('should call platform.ready and SplashScreen.hide', async () => {
      const platformReadySpy = vi
        .spyOn(component.platform, 'ready')
        .mockResolvedValue('');
      const splashScreenHideSpy = vi.spyOn(SplashScreen, 'hide');

      await component.ngOnInit();
      expect(platformReadySpy).toHaveBeenCalled();
      // Wait for the promise in ngOnInit to resolve
      await platformReadySpy.mock.results[0].value;
      expect(splashScreenHideSpy).toHaveBeenCalled();
    });
  });

  describe('ngOnDestroy', () => {
    it('should call App.removeAllListeners', () => {
      const appRemoveAllListenersSpy = vi.spyOn(App, 'removeAllListeners');

      component.ngOnDestroy();

      expect(appRemoveAllListenersSpy).toHaveBeenCalled();
    });
  });

  describe('handleBackButton', () => {
    it('should call App.minimizeApp if canGoBack is false', () => {
      const appMinimizeAppSpy = vi.spyOn(App, 'minimizeApp');

      component['handleBackButton'](false);

      expect(appMinimizeAppSpy).toHaveBeenCalled();
    });

    it('should call App.minimizeApp if current route is home view', () => {
      const appMinimizeAppSpy = vi.spyOn(App, 'minimizeApp');
      vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/home');

      component['handleBackButton'](true);

      expect(appMinimizeAppSpy).toHaveBeenCalled();
    });

    it('should call window.history.back if canGoBack is true and not on home view', () => {
      const windowHistoryBackSpy = vi.spyOn(window.history, 'back');
      vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue(
        '/bite/123',
      );

      component['handleBackButton'](true);

      expect(windowHistoryBackSpy).toHaveBeenCalled();
    });
  });

  describe('appUrlOpen Handler', () => {
    describe('given a shared link', () => {
      it('should navigate to the correct bite', () => {
        const navControllerNavigateForwardSpy = vi
          .spyOn(component.navController, 'navigateForward')
          .mockImplementation(() => undefined);

        const testUrl = 'https://example.com/s/bite/123';
        const addListenerCalls = (App.addListener as Mock).mock.calls;
        const whereAppUrlOpen = ([event]: [string]): boolean =>
          event === 'appUrlOpen';
        const appUrlOpenListener = addListenerCalls.find(whereAppUrlOpen)[1];
        appUrlOpenListener({ url: testUrl });

        expect(navControllerNavigateForwardSpy).toHaveBeenCalledWith([
          'bite',
          '123',
        ]);
        expect(MockAnalyticsService.logEvent).not.toHaveBeenCalled();
      });

      it('should record the city page a city page link came from', () => {
        vi.spyOn(component.navController, 'navigateForward').mockImplementation(
          () => undefined,
        );

        const addListenerCalls = (App.addListener as Mock).mock.calls;
        const whereAppUrlOpen = ([event]: [string]): boolean =>
          event === 'appUrlOpen';
        const appUrlOpenListener = addListenerCalls.find(whereAppUrlOpen)[1];
        appUrlOpenListener({
          url: 'https://bite-tribe.web.app/s/bite/123?city_page=berlin',
        });

        expect(MockAnalyticsService.logEvent).toHaveBeenCalledWith(
          'city_page_arrived',
          { city_page: 'berlin', destination: 'bite' },
        );
      });

      it('should record the blog post a blog post link came from', () => {
        vi.spyOn(component.navController, 'navigateForward').mockImplementation(
          () => undefined,
        );

        const addListenerCalls = (App.addListener as Mock).mock.calls;
        const whereAppUrlOpen = ([event]: [string]): boolean =>
          event === 'appUrlOpen';
        const appUrlOpenListener = addListenerCalls.find(whereAppUrlOpen)[1];
        appUrlOpenListener({
          url: 'https://bite-tribe.web.app/s/bite/123?blog_post=hanoi',
        });

        expect(MockAnalyticsService.logEvent).toHaveBeenCalledWith(
          'blog_post_arrived',
          { blog_post: 'hanoi', destination: 'bite' },
        );
        expect(MockAnalyticsService.logEvent).not.toHaveBeenCalledWith(
          'city_page_arrived',
          expect.anything(),
        );
      });
    });

    describe('given a scanned table code', () => {
      /**
       * The sticker glued to a restaurant table carries
       * `https://bitetribe.app/t/{token}` (issue #1087), so a guest with the
       * app installed opens it here rather than in a browser tab - and has to
       * land on the same public screen either way (issue #1101).
       *
       * `navigateRoot` and not `navigateForward`: the guest arrived by pointing
       * a camera at a table, so there is no history behind them, and a back
       * button would offer a page they never visited.
       */
      it('should open the table session at the root', () => {
        const navigateRootSpy = vi
          .spyOn(component.navController, 'navigateRoot')
          .mockImplementation(() => undefined);

        const testUrl = 'https://bitetribe.app/t/ABCDEFGHJKMNPQRSTVWXYZ0123';
        const addListenerCalls = (App.addListener as Mock).mock.calls;
        const whereAppUrlOpen = ([event]: [string]): boolean =>
          event === 'appUrlOpen';
        const appUrlOpenListener = addListenerCalls.find(whereAppUrlOpen)[1];
        appUrlOpenListener({ url: testUrl });

        expect(navigateRootSpy).toHaveBeenCalledWith([
          't',
          'ABCDEFGHJKMNPQRSTVWXYZ0123',
        ]);
      });

      /**
       * The prefix without a token is the route's own address, which resolves
       * to nothing. Navigating to `/t/` would land on the app's unknown-route
       * handling, which is worse than staying put.
       */
      it('should ignore the prefix with no token behind it', () => {
        const navigateRootSpy = vi
          .spyOn(component.navController, 'navigateRoot')
          .mockImplementation(() => undefined);

        const addListenerCalls = (App.addListener as Mock).mock.calls;
        const whereAppUrlOpen = ([event]: [string]): boolean =>
          event === 'appUrlOpen';
        const appUrlOpenListener = addListenerCalls.find(whereAppUrlOpen)[1];
        appUrlOpenListener({ url: 'https://bitetribe.app/t/' });

        expect(navigateRootSpy).not.toHaveBeenCalled();
      });
    });

    /**
     * A restaurant's menu QR code carries `https://bitetribe.app/m/{restaurantId}`
     * (issue #370). The route's own guard picks the app's or the public menu
     * page, so the link only has to land on it, at the root like a table code.
     */
    describe('given a scanned menu code', () => {
      const openUrl = (url: string): void => {
        const addListenerCalls = (App.addListener as Mock).mock.calls;
        const whereAppUrlOpen = ([event]: [string]): boolean =>
          event === 'appUrlOpen';
        const appUrlOpenListener = addListenerCalls.find(whereAppUrlOpen)[1];
        appUrlOpenListener({ url });
      };

      it('should open the restaurant menu at the root', () => {
        const navigateRootSpy = vi
          .spyOn(component.navController, 'navigateRoot')
          .mockImplementation(() => undefined);

        openUrl('https://bitetribe.app/m/restaurant-1');

        expect(navigateRootSpy).toHaveBeenCalledWith(['m', 'restaurant-1']);
      });

      it('should ignore the prefix with no restaurant behind it', () => {
        const navigateRootSpy = vi
          .spyOn(component.navController, 'navigateRoot')
          .mockImplementation(() => undefined);

        openUrl('https://bitetribe.app/m/');

        expect(navigateRootSpy).not.toHaveBeenCalled();
      });
    });

    describe('given another link', () => {
      it('should not navigate', () => {
        const navControllerNavigateForwardSpy = vi
          .spyOn(component.navController, 'navigateForward')
          .mockImplementation(() => undefined);

        const testUrl = 'https://example.com/other/path';
        const addListenerCalls = (App.addListener as Mock).mock.calls;
        const whereAppUrlOpen = ([event]: [string]): boolean =>
          event === 'appUrlOpen';
        const appUrlOpenListener = addListenerCalls.find(whereAppUrlOpen)[1];
        appUrlOpenListener({ url: testUrl });

        expect(navControllerNavigateForwardSpy).not.toHaveBeenCalled();
      });
    });
  });

  describe('appStateChange Handler', () => {
    it('should delegate to AppForegroundService.handleAppStateChange', () => {
      const appForegroundService = TestBed.inject(AppForegroundService);
      const handleAppStateChangeSpy = vi.spyOn(
        appForegroundService,
        'handleAppStateChange',
      );

      const addListenerCalls = (App.addListener as Mock).mock.calls;
      const whereAppStateChange = ([event]: [string]): boolean =>
        event === 'appStateChange';
      const appStateChangeListener =
        addListenerCalls.find(whereAppStateChange)[1];
      appStateChangeListener({ isActive: true });

      expect(handleAppStateChangeSpy).toHaveBeenCalledWith(true);
    });
  });

  describe('initNetworkStatusHandler', () => {
    it('should call setNetworkStatus when listeners callback is called', () => {
      const addListenerCalls = (Network.addListener as Mock).mock.calls;

      const setNetworkStatusSpy = vi.spyOn(
        TestBed.inject(NetworkStatusService),
        'setNetworkStatus',
      );
      addListenerCalls.find(([event]) => event === 'networkStatusChange')[1]({
        connected: true,
      });

      expect(setNetworkStatusSpy).toHaveBeenCalledWith({ connected: true });
    });

    it('should delegate to AppForegroundService.handleNetworkStatusChange', () => {
      // Reconnecting is what has to bring the feed back after an offline save,
      // and only the foreground service can ask for that (issue #1230).
      const addListenerCalls = (Network.addListener as Mock).mock.calls;

      addListenerCalls.find(([event]) => event === 'networkStatusChange')[1]({
        connected: true,
      });

      expect(
        MockAppForegroundService.handleNetworkStatusChange,
      ).toHaveBeenCalledWith({ connected: true });
    });
  });
});
