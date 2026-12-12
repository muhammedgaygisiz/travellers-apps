import {
  effect,
  ErrorHandler,
  inject,
  Injectable,
  InjectionToken,
  resource,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { App } from '@capacitor/app';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { lastValueFrom } from 'rxjs';
import { BiteTribeApiService } from 'bite-tribe/api';
import { BiteTribeStoreService } from 'bite-tribe/store';
import {
  getCurrentPosition,
  getLocationPermissionState,
  requestBackgroundLocationPermission,
  requestLocationPermission,
  watchPosition,
  watchPositionInBackground,
  type StopWatchingPosition,
} from 'geolocation';
import { currentPositionAt, type Restaurant } from 'model';
import { resourceValue } from 'utils';
import {
  isReportDue,
  MAX_FIX_AGE_MS,
  MIN_REPORT_GAP_MS,
  type TimedPosition,
} from './report-rule';
import { VendorSharingNotification } from './sharing-notification';

/**
 * Whether this build can share a vendor's position: the iOS and Android app
 * only. On the web a tab's location stops without warning (GitHub issue
 * #2345). A token so tests and stories can pin it.
 */
export const VENDOR_SHARING_SUPPORTED = new InjectionToken<boolean>(
  'VENDOR_SHARING_SUPPORTED',
  { providedIn: 'root', factory: (): boolean => Capacitor.isNativePlatform() },
);

/** The vendor whose position the phone is sharing. */
export interface SharedVendor {
  restaurantId: string;
  name: string;
}

/**
 * Why sharing did not start or did not end cleanly, for the card to say:
 * location access refused, no position found, the Stop write failed, which
 * leaves the last report showing until it goes stale, or background access
 * refused, which leaves sharing on while the app is open (GitHub issue #2347).
 */
export type VendorSharingProblemReason =
  'permission-denied' | 'no-fix' | 'stop-failed' | 'background-refused';

/**
 * The words of the notification Android shows while sharing in the
 * background, translated by the caller.
 */
export interface VendorSharingNotificationText {
  title: string;
  message: string;
  stopLabel: string;
}

export interface VendorSharingProblem {
  restaurantId: string;
  reason: VendorSharingProblemReason;
}

interface PositionLike {
  coords: { latitude: number; longitude: number };
  timestamp: number;
}

const toTimedPosition = ({
  coords,
  timestamp,
}: PositionLike): TimedPosition => ({
  latitude: coords.latitude,
  longitude: coords.longitude,
  at: timestamp,
});

/**
 * Shares a mobile vendor's position from the BiteTribe phone app while it is
 * open (GitHub issue #2345).
 *
 * Switching on writes a `tracked` position at once; later reports follow
 * {@link isReportDue}, each stale 15 minutes after it. The watch runs only in
 * the foreground: going to the background stops it, and coming back starts it
 * again while sharing is on. Sharing is held in memory, so it survives the
 * background and is off once the app is killed. Stop deletes the position, so
 * the vendor reads as unknown at once.
 *
 * One vendor at a time: switching on another stops the first.
 *
 * A watch that sends no fix for {@link MAX_FIX_AGE_MS} stops the reports, so
 * the owner is told through {@link stalled} and the watch is started again
 * (GitHub issue #2483).
 *
 * "Keep sharing in the background" ({@link background}, GitHub issue #2347)
 * swaps the watch for one that runs on with the app in the background and the
 * screen locked: a foreground service with a notification on Android, the
 * location indicator on iOS. The reports, the stale time and Stop are the same.
 * It asks for Always only when switched on; refused, sharing stays on in the
 * foreground.
 */
@Injectable({ providedIn: 'root' })
export class VendorSharingService {
  private readonly api = inject(BiteTribeApiService);
  private readonly storeService = inject(BiteTribeStoreService);
  private readonly errorHandler = inject(ErrorHandler);

  /** Whether this build offers sharing at all. */
  readonly supported = inject(VENDOR_SHARING_SUPPORTED);

  private readonly userId = toSignal(this.storeService.userId$, {
    initialValue: '',
  });

  /**
   * The mobile vendors the signed-in account holds. Never read on the web
   * build, which offers no sharing.
   */
  private readonly heldVendors = resource({
    params: () => ({ userId: this.supported ? this.userId() : '' }),
    loader: ({ params }): Promise<Restaurant[]> =>
      params.userId
        ? this.api.loadMobileVendorsHeldBy(params.userId)
        : Promise.resolve([]),
  });

  /** Read guarded: a failed read shows no card rather than breaking the page. */
  readonly mobileVendors = resourceValue(this.heldVendors, []);

  /**
   * Reads the held vendors again, so a restaurant marked mobile in the
   * business app meanwhile gets its card when the profile is opened.
   */
  reloadMobileVendors(): void {
    this.heldVendors.reload();
  }

  /** The vendor being shared, or none. */
  readonly sharing = signal<SharedVendor | undefined>(undefined);

  /** The restaurant whose sharing is being switched on, while it is. */
  readonly starting = signal<string | undefined>(undefined);

  /** The last thing that went wrong, until the next attempt. */
  readonly problem = signal<VendorSharingProblem | undefined>(undefined);

  /**
   * Whether sharing is on but no position reached the phone for
   * {@link MAX_FIX_AGE_MS}, so nothing is reported and guests see the last
   * report until it goes stale. Cleared by the next fix.
   */
  readonly stalled = signal(false);

  /**
   * "Keep sharing in the background" is on: the watch runs on with the app in
   * the background. Off again when sharing ends.
   */
  readonly background = signal(false);

  /** Background access is being asked for, while it is. */
  readonly backgroundStarting = signal(false);

  private sharedBy: string | undefined;
  private latestFix: TimedPosition | undefined;
  private lastReport: TimedPosition | undefined;
  private inFlight: Promise<void> | undefined;
  private stopWatching: StopWatchingPosition | undefined;
  /** When the watch started or last sent a fix, whichever is later. */
  private lastHeardAt = 0;
  private reportTimer: ReturnType<typeof setInterval> | undefined;
  private appStateListener: Promise<PluginListenerHandle> | undefined;
  private inForeground = true;
  private notification: VendorSharingNotificationText | undefined;
  private stopOffered = false;
  private stopRequestedListener: Promise<PluginListenerHandle> | undefined;

  constructor() {
    // Signed out, or signed in as somebody else: the account that shared can no
    // longer write, so sharing ends here and its last report goes stale.
    effect(() => {
      const userId = this.userId();

      untracked(() => {
        if (this.sharing() && userId !== this.sharedBy) {
          void this.endLocally();
        }
      });
    });
  }

  /** Switches sharing on for `vendor`, writing its position at once. */
  async start(vendor: Pick<Restaurant, 'id' | 'name'>): Promise<void> {
    if (!this.supported || this.starting()) {
      return;
    }

    this.problem.set(undefined);
    this.starting.set(vendor.id);

    try {
      if (this.sharing()) {
        await this.stop();
      }

      if (!(await this.hasPermission())) {
        this.problem.set({
          restaurantId: vendor.id,
          reason: 'permission-denied',
        });

        return;
      }

      let fix: TimedPosition;

      try {
        fix = toTimedPosition(await lastValueFrom(getCurrentPosition()));
      } catch (error) {
        console.warn('Vendor sharing found no position: ', error);
        this.problem.set({ restaurantId: vendor.id, reason: 'no-fix' });

        return;
      }

      this.sharing.set({ restaurantId: vendor.id, name: vendor.name });
      this.sharedBy = this.userId();
      this.lastReport = undefined;
      // The first report is written now, whenever the fix was taken.
      this.latestFix = { ...fix, at: Date.now() };
      this.listenToAppState();
      await this.report();
      await this.resume();
    } finally {
      this.starting.set(undefined);
    }
  }

  /**
   * Switches sharing off and deletes the current position, so the vendor
   * reads as unknown at once rather than 15 minutes later.
   */
  async stop(): Promise<void> {
    const shared = this.sharing();

    if (!shared) {
      return;
    }

    await this.endLocally();

    try {
      await this.api.saveCurrentPositionForRestaurant(
        shared.restaurantId,
        undefined,
      );
    } catch (error) {
      this.errorHandler.handleError(error);
      this.problem.set({
        restaurantId: shared.restaurantId,
        reason: 'stop-failed',
      });
    }
  }

  /** Ends sharing on this phone without touching the stored position. */
  private async endLocally(): Promise<void> {
    this.sharing.set(undefined);
    this.stalled.set(false);
    this.background.set(false);
    this.sharedBy = undefined;
    await this.pause();
    void this.appStateListener?.then((handle) => handle.remove());
    this.appStateListener = undefined;
    void this.stopRequestedListener?.then((handle) => handle.remove());
    this.stopRequestedListener = undefined;
    // A report still being written must land before Stop deletes the
    // position, or it would bring the vendor back for 15 minutes.
    await this.inFlight;
    this.latestFix = undefined;
    this.lastReport = undefined;
  }

  /**
   * Switches "Keep sharing in the background" on or off while sharing. On asks
   * for background access first, Always on iOS and "Allow all the time" on
   * Android, and only from here. Refused, it stays off and sharing goes on
   * while the app is open.
   */
  async setBackground(
    on: boolean,
    notification?: VendorSharingNotificationText,
  ): Promise<void> {
    const shared = this.sharing();

    if (!shared || this.backgroundStarting() || on === this.background()) {
      return;
    }

    this.problem.set(undefined);

    if (!on) {
      this.background.set(false);
      await this.restartWatch();

      return;
    }

    this.backgroundStarting.set(true);

    try {
      if ((await requestBackgroundLocationPermission()) !== 'granted') {
        this.problem.set({
          restaurantId: shared.restaurantId,
          reason: 'background-refused',
        });

        return;
      }

      // Stopped, or another vendor started, while the owner was asked.
      if (this.sharing() !== shared) {
        return;
      }

      this.notification = notification;
      this.background.set(true);
      await this.restartWatch();
    } finally {
      this.backgroundStarting.set(false);
    }
  }

  private async hasPermission(): Promise<boolean> {
    const state = await getLocationPermissionState();

    if (state === 'granted') {
      return true;
    }

    return (
      state === 'prompt' && (await requestLocationPermission()) === 'granted'
    );
  }

  private listenToAppState(): void {
    this.inForeground = true;
    this.appStateListener ??= App.addListener(
      'appStateChange',
      ({ isActive }) => {
        this.inForeground = isActive;

        // In the background the watch runs on, so the app state changes nothing.
        if (!this.background()) {
          void (isActive ? this.resume() : this.pause());
        }
      },
    );
  }

  /**
   * Starts the watch and the report timer while sharing: in the foreground,
   * or in the background too once {@link background} is on.
   */
  private async resume(): Promise<void> {
    if (!this.sharing() || !this.mayWatch() || this.stopWatching) {
      return;
    }

    let stopWatching: StopWatchingPosition;
    const watchStartedAt = Date.now();

    try {
      stopWatching = await this.watch(
        (position) => {
          const fix = toTimedPosition(position);

          this.latestFix = fix;
          this.lastHeardAt = Math.max(this.lastHeardAt, fix.at);
          // A restarted watch hands back the phone's last known fix at once.
          // It can be newer than the last fix this watch got, so only one
          // taken since the watch started means positions arrive again.
          if (fix.at >= watchStartedAt) {
            this.stalled.set(false);
          }
          this.offerStopInNotification();
          void this.report();
        },
        (error) => console.warn('Vendor sharing watch failed: ', error),
      );
    } catch (error) {
      // Location access was taken away while the app was in the background.
      const shared = this.sharing();

      console.warn('Vendor sharing could not watch the position: ', error);

      if (shared) {
        await this.stop();
        this.problem.set({
          restaurantId: shared.restaurantId,
          reason: 'permission-denied',
        });
      }

      return;
    }

    // Paused or stopped while the watch was starting.
    if (!this.sharing() || !this.mayWatch() || this.stopWatching) {
      await stopWatching();

      return;
    }

    this.stopWatching = stopWatching;
    this.lastHeardAt = Date.now();
    // A phone standing still may send no fix for minutes; the timer keeps
    // the 60-second report going from the latest one.
    this.reportTimer = setInterval(() => this.tick(), MIN_REPORT_GAP_MS);
  }

  private mayWatch(): boolean {
    return this.inForeground || this.background();
  }

  /** The watch for the mode: the background one keeps going when locked. */
  private watch(
    onPosition: (position: PositionLike) => void,
    onError: (error: unknown) => void,
  ): Promise<StopWatchingPosition> {
    const shared = this.sharing();

    if (!this.background() || !shared) {
      this.stopOffered = true;

      return watchPosition(onPosition, onError);
    }

    this.stopOffered = false;

    return watchPositionInBackground(
      {
        title: this.notification?.title ?? shared.name,
        message: this.notification?.message ?? '',
      },
      onPosition,
      onError,
    );
  }

  /**
   * Gives Android's sharing notification its Stop, once the service shows it:
   * after the first fix of a background watch. Stop there ends sharing the
   * way the in-app Stop does.
   */
  private offerStopInNotification(): void {
    if (this.stopOffered || Capacitor.getPlatform() !== 'android') {
      return;
    }

    this.stopOffered = true;

    const notification = this.notification;
    const shared = this.sharing();

    if (!notification || !shared) {
      return;
    }

    this.stopRequestedListener ??= VendorSharingNotification.addListener(
      'stopRequested',
      () => void this.stop(),
    );
    VendorSharingNotification.showStopAction(notification).catch(
      (error: unknown) =>
        console.warn('Vendor sharing could not offer Stop: ', error),
    );
  }

  /**
   * Reports when due, and notices a watch that went quiet: no fix for
   * {@link MAX_FIX_AGE_MS} since it started. The location service may have
   * ended it after an error, so it is started again, and the owner is told
   * until a fix arrives.
   */
  private tick(): void {
    if (Date.now() - this.lastHeardAt <= MAX_FIX_AGE_MS) {
      void this.report();

      return;
    }

    this.stalled.set(true);
    void this.restartWatch();
  }

  private async restartWatch(): Promise<void> {
    await this.pause();
    await this.resume();
  }

  /** Stops the watch and the timer; sharing itself stays on. */
  private async pause(): Promise<void> {
    clearInterval(this.reportTimer);
    this.reportTimer = undefined;

    const stopWatching = this.stopWatching;

    this.stopWatching = undefined;

    try {
      await stopWatching?.();
    } catch (error) {
      console.warn('Vendor sharing could not clear its watch: ', error);
    }
  }

  /**
   * Writes the latest fix when a report is due. A failed write leaves the
   * last report where it was, so the next fix or tick tries again.
   */
  private report(): Promise<void> {
    const shared = this.sharing();
    const fix = this.latestFix;
    const now = Date.now();

    if (
      !shared ||
      !fix ||
      this.inFlight ||
      !isReportDue(this.lastReport, fix, now)
    ) {
      return this.inFlight ?? Promise.resolve();
    }

    const write = this.api
      .saveCurrentPositionForRestaurant(
        shared.restaurantId,
        currentPositionAt(fix, 'tracked', new Date(now)),
      )
      .then(() => {
        this.lastReport = {
          latitude: fix.latitude,
          longitude: fix.longitude,
          at: now,
        };
      })
      .catch((error: unknown) => {
        console.warn('Vendor sharing report failed, retrying: ', error);
      })
      .finally(() => {
        this.inFlight = undefined;
      });

    this.inFlight = write;

    return write;
  }
}
