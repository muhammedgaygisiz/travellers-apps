import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnDestroy,
  OnInit,
} from '@angular/core';
import {
  IonApp,
  IonRouterOutlet,
  NavController,
  Platform,
} from '@ionic/angular/standalone';
import {
  AnalyticsService,
  AppCheckGateComponent,
  AuthStorageGateComponent,
  AuthStorageHealthService,
  AppCheckReadinessService,
  StageRibbonComponent,
} from 'ta-firestore';
import {
  addNecessaryIcons,
  AppForegroundService,
  logBlogPostArrival,
  logCityPageArrival,
  VendorSharingSlot,
} from 'bite-tribe/shell';
import { SplashScreen } from '@capacitor/splash-screen';
import { App } from '@capacitor/app';
import { Router } from '@angular/router';
import { PATH } from 'utils';
import { ConnectionStatus, Network } from '@capacitor/network';
import { NetworkStatusService } from 'common/networkstatus';

@Component({
  selector: 'bt-root',
  template: `
    <ion-app>
      @if (appCheckReadiness.isBlocked()) {
        <bite-app-check-gate />
      } @else if (authStorageHealth.isStuck()) {
        <bite-auth-storage-gate />
      } @else {
        <bt-vendor-sharing-slot />
        <ion-router-outlet />
      }
      <bite-stage-ribbon />
    </ion-app>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IonApp,
    IonRouterOutlet,
    AppCheckGateComponent,
    AuthStorageGateComponent,
    StageRibbonComponent,
    VendorSharingSlot,
  ],
})
export class AppComponent implements OnInit, OnDestroy {
  title = 'bite-tribe';

  readonly appCheckReadiness = inject(AppCheckReadinessService);
  readonly authStorageHealth = inject(AuthStorageHealthService);
  platform = inject(Platform);
  navController = inject(NavController);
  private readonly router = inject(Router);
  private readonly appForegroundService = inject(AppForegroundService);
  private readonly networkStatusService = inject(NetworkStatusService);
  private readonly analytics = inject(AnalyticsService);

  backButtonHandler = ({ canGoBack }: { canGoBack: boolean }): void =>
    this.handleBackButton(canGoBack);

  constructor() {
    addNecessaryIcons();

    this.initBackbuttonHandler();

    this.initAppUrlOpenHandler();

    this.initAppStateChangeHandler();
    this.initNetworkStatusHandler();
  }

  ngOnInit(): void {
    this.platform.ready().then(() => {
      void SplashScreen.hide();
    });
  }

  ngOnDestroy(): void {
    void App.removeAllListeners();
  }

  private initBackbuttonHandler(): void {
    void App.addListener('backButton', this.backButtonHandler.bind(this));
  }

  private handleBackButton(canGoBack: boolean): void {
    const isOnHomeView = this.router.url === `/${PATH.HOME}`;

    if (!canGoBack || isOnHomeView) {
      void App.minimizeApp();
    } else {
      window.history.back();
    }
  }

  private initAppUrlOpenHandler(): void {
    void App.addListener('appUrlOpen', (data) => {
      const url = new URL(data.url);
      const path = url.pathname;

      if (path.startsWith('/s/bite/')) {
        const biteId = path.split('/s/bite/')[1];
        void this.navController.navigateForward(['bite', biteId]);

        // A city landing page links its Bites here so that the app opens them
        // (GitHub issue #2101), and the web start-up that records the
        // arrival never runs for a link the app handles.
        const arrival = {
          pathname: `/${PATH.BITE}/${biteId}`,
          search: url.search,
        };
        logCityPageArrival(this.analytics, arrival);
        // A blog post's Bite blocks link here too (issue #2399).
        logBlogPostArrival(this.analytics, arrival);

        return;
      }

      // A scanned table QR code (GitHub issue #1101). The sticker carries
      // `https://bitetribe.app/t/{token}`, so a guest with the app installed
      // opens it here rather than in a browser tab - and lands on the same
      // public screen either way. `navigateRoot` and not `navigateForward`: the
      // guest arrived by pointing a camera at a table, so there is no history
      // behind them and a back button offering one would be offering a page
      // they never visited.
      const tablePrefix = `/${PATH.TABLE_SCAN}/`;

      if (path.startsWith(tablePrefix)) {
        const token = path.slice(tablePrefix.length);

        if (token) {
          void this.navController.navigateRoot([PATH.TABLE_SCAN, token]);
        }

        return;
      }

      // A scanned menu QR code (GitHub issue #370). The code a restaurant
      // prints for its window or its menu card carries
      // `https://bitetribe.app/m/{restaurantId}`, and it is one address for
      // everybody who points a camera at it: the route's own guard is what
      // decides whether this member reads the app's menu page or the public
      // one, so nothing about that belongs here.
      //
      // `navigateRoot` for the same reason the table code uses it - somebody
      // who arrived by pointing a camera at a sticker has no history behind
      // them, and a back button offering some would be offering a page they
      // never visited.
      const menuPrefix = `/${PATH.PUBLIC_MENU}/`;

      if (path.startsWith(menuPrefix)) {
        const restaurantId = path.slice(menuPrefix.length);

        if (restaurantId) {
          void this.navController.navigateRoot([
            PATH.PUBLIC_MENU,
            restaurantId,
          ]);
        }
      }
    });
  }

  private initAppStateChangeHandler(): void {
    void App.addListener('appStateChange', ({ isActive }) => {
      this.appForegroundService.handleAppStateChange(isActive);
    });
  }

  private initNetworkStatusHandler(): void {
    void Network.addListener(
      'networkStatusChange',
      (event: ConnectionStatus) => {
        this.networkStatusService.setNetworkStatus(event);
        this.appForegroundService.handleNetworkStatusChange(event);
      },
    );
  }
}
