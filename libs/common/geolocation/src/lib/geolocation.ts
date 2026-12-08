import { Geolocation } from '@capacitor/geolocation';
import { from, Observable, throwError, timeout } from 'rxjs';
import { Position } from '@capacitor/geolocation/dist/esm/definitions';
import { Capacitor, type PermissionState } from '@capacitor/core';
import { AppLauncher } from '@capacitor/app-launcher';

const ONE_MINUTE = 60 * 1000;

/**
 * How long a single position read may run before it counts as failed.
 *
 * Callers gate visible loading state on the read settling, so a read that never
 * answers is worse than one that fails: on iOS a reconnect could leave the Home
 * feed skeleton up indefinitely because CoreLocation never called back
 * (issue #1230).
 */
export const LOCATION_READ_TIMEOUT_MS = 15_000;

/**
 * Outcome of an in-context location permission request.
 *
 * `unsupported` means no OS prompt exists to answer — the web build, where the
 * browser asks on read instead — and is deliberately distinct from `denied` so
 * callers do not record a refusal the user never made.
 */
export type LocationPermissionResult = 'granted' | 'denied' | 'unsupported';

/**
 * Current OS location permission, as reported without prompting.
 *
 * `prompt` still has an unspent OS prompt, so asking can recover access.
 * `denied` cannot: the OS ignores further requests, and the only way back is
 * the system settings page. Callers must branch on the two.
 */
export type LocationPermissionState =
  'granted' | 'denied' | 'prompt' | 'unsupported';

/** Thrown by {@link getCurrentPosition} when the read outran its time budget. */
export class LocationReadTimeoutError extends Error {
  constructor() {
    super(`Location read did not answer within ${LOCATION_READ_TIMEOUT_MS}ms`);
    this.name = 'LocationReadTimeoutError';
  }
}

/** Thrown by {@link getCurrentPosition} instead of triggering a cold OS prompt. */
export class LocationPermissionNotGrantedError extends Error {
  /**
   * The state that blocked the read, so a caller can offer the right way back
   * without asking the OS a second time. A refused read alone cannot say
   * whether a prompt is still available or only the settings page can help.
   */
  readonly permissionState: LocationPermissionState;

  constructor(permissionState: LocationPermissionState) {
    super('Location permission is not granted');
    this.name = 'LocationPermissionNotGrantedError';
    this.permissionState = permissionState;
  }
}

/**
 * `prompt-with-rationale` is Android's "ask again with an explanation", so it
 * still has a prompt left to spend and folds into `prompt`.
 */
const toPermissionState = (
  location: PermissionState,
): LocationPermissionState => {
  if (location === 'granted') {
    return 'granted';
  }

  return location === 'denied' ? 'denied' : 'prompt';
};

const readCurrentPosition = async (): Promise<Position> => {
  const permissionStatus = await Geolocation.checkPermissions();

  // `checkPermissions` never prompts, but `getCurrentPosition` does: the native
  // plugin asks the OS itself when permission is undetermined. Bailing out here
  // keeps a read on an undecided permission from spending the prompt that the
  // onboarding location step owns (epic #850, issue #1023).
  if (Capacitor.isNativePlatform() && permissionStatus.location !== 'granted') {
    throw new LocationPermissionNotGrantedError(
      toPermissionState(permissionStatus.location),
    );
  }

  return await Geolocation.getCurrentPosition({
    maximumAge: ONE_MINUTE,
    timeout: LOCATION_READ_TIMEOUT_MS,
  });
};

/**
 * Reads the device position on an existing grant. It never shows the OS
 * permission prompt.
 *
 * The prompt is owned by the onboarding location step
 * ({@link requestLocationPermission}), which explains what the position is used
 * for first. Asking here — on every login — would burn the OS's single prompt
 * before the user has any context for the decision.
 *
 * Errors when permission is not granted; callers already treat a missing
 * position as a non-fatal outcome.
 *
 * The read always settles within {@link LOCATION_READ_TIMEOUT_MS}. The plugin's
 * own `timeout` option covers web and Android, but the iOS implementation hands
 * the request to CoreLocation without one, so a device that never produces a
 * fix — the state a phone can sit in right after regaining connectivity — would
 * otherwise leave the caller waiting forever (issue #1230).
 */
export const getCurrentPosition = (): Observable<Position> => {
  return from(readCurrentPosition()).pipe(
    timeout({
      each: LOCATION_READ_TIMEOUT_MS,
      with: () => throwError(() => new LocationReadTimeoutError()),
    }),
  );
};

/**
 * Reads the OS permission state without prompting, so a caller can tell a
 * recoverable "never asked" apart from a "denied" that only the system settings
 * page can undo.
 *
 * This is the only permission read callers get, deliberately: a boolean
 * `hasLocationPermission` used to sit beside it and reported `true` on web,
 * where there is nothing to pre-check, which reads as a grant to anyone
 * reconciling a stored preference against it. `unsupported` says that plainly
 * (issue #1412).
 */
export const getLocationPermissionState =
  async (): Promise<LocationPermissionState> => {
    if (!Capacitor.isNativePlatform()) {
      return 'unsupported';
    }

    try {
      const { location } = await Geolocation.checkPermissions();

      return toPermissionState(location);
    } catch (error) {
      console.warn('Location permission check failed: ', error);

      return 'denied';
    }
  };

/**
 * Opens the app's own page in the OS settings, the only route back once
 * location was denied — the OS silently ignores further permission requests.
 *
 * Returns whether the settings page was actually opened, so the caller can keep
 * guiding the user instead of appearing to do nothing. iOS exposes the app's
 * settings under a URL scheme; Android has no equivalent that App Launcher can
 * open, so it reports `false` there and needs a native settings plugin.
 */
export const openLocationSettings = async (): Promise<boolean> => {
  if (Capacitor.getPlatform() !== 'ios') {
    return false;
  }

  try {
    await AppLauncher.openUrl({ url: 'app-settings:' });

    return true;
  } catch (error) {
    console.warn('Could not open location settings: ', error);

    return false;
  }
};

/**
 * Shows the OS location permission prompt. Call this only after the user has
 * been told what the position is for; the OS shows its prompt once per install,
 * so a cold ask is spent for good.
 *
 * Returns the outcome so the caller can record the choice. Denial is a normal
 * result, not an error — the onboarding flow continues either way.
 */
export const requestLocationPermission =
  async (): Promise<LocationPermissionResult> => {
    if (!Capacitor.isNativePlatform()) {
      return 'unsupported';
    }

    try {
      const permissionStatus = await Geolocation.requestPermissions();

      return permissionStatus.location === 'granted' ? 'granted' : 'denied';
    } catch (error) {
      console.error('Location permission request failed: ', error);

      return 'denied';
    }
  };

/** Ends a watch started by {@link watchPosition}. */
export type StopWatchingPosition = () => Promise<void>;

/**
 * Follows the device position on an existing grant, with high accuracy, until
 * the returned function is called (GitHub issue #2345). Like
 * {@link getCurrentPosition} it never shows the OS permission prompt: it
 * rejects with {@link LocationPermissionNotGrantedError} instead, so the caller
 * asks first and explains why.
 *
 * `onPosition` gets every fix; `onError` gets the failures the plugin reports
 * while watching, which do not end the watch.
 */
export const watchPosition = async (
  onPosition: (position: Position) => void,
  onError: (error: unknown) => void = () => undefined,
): Promise<StopWatchingPosition> => {
  if (Capacitor.isNativePlatform()) {
    const { location } = await Geolocation.checkPermissions();

    if (location !== 'granted') {
      throw new LocationPermissionNotGrantedError(toPermissionState(location));
    }
  }

  const id = await Geolocation.watchPosition(
    { enableHighAccuracy: true, timeout: LOCATION_READ_TIMEOUT_MS },
    (position, error) => {
      if (position) {
        onPosition(position);
      } else if (error) {
        onError(error);
      }
    },
  );

  return () => Geolocation.clearWatch({ id });
};
