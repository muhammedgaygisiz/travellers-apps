import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import {
  BackgroundGeolocation,
  type BackgroundGeolocationPermissionStatus,
} from '@capgo/background-geolocation';
import {
  LocationPermissionNotGrantedError,
  type StopWatchingPosition,
} from './geolocation';

/**
 * Whether the app may follow the position with the app in the background
 * (GitHub issue #2347), read without prompting.
 *
 * `when-in-use` is iOS "While Using the App": foreground access is granted,
 * Always is not. Android reports `denied` for the same state, since it has no
 * name for it.
 */
export type BackgroundLocationPermissionState =
  'granted' | 'when-in-use' | 'denied' | 'prompt' | 'unsupported';

/** Outcome of asking for background location from an explicit action. */
export type BackgroundLocationPermissionResult =
  'granted' | 'denied' | 'unsupported';

/**
 * Set once iOS has shown its "Change to Always Allow" prompt on this install.
 * iOS shows that prompt once and answers a later request with nothing at all,
 * so asking again would only wait for an answer that never comes.
 */
const ALWAYS_ASKED_KEY = 'background-location-always-asked';

const toBackgroundState = ({
  location,
  backgroundLocation,
}: BackgroundGeolocationPermissionStatus): BackgroundLocationPermissionState => {
  if (backgroundLocation === 'granted' || backgroundLocation === 'always') {
    return 'granted';
  }

  if (backgroundLocation === 'when_in_use') {
    return 'when-in-use';
  }

  if (location === 'granted') {
    // Android with foreground access but without "Allow all the time".
    return backgroundLocation === 'denied' ? 'denied' : 'prompt';
  }

  return location === 'denied' ? 'denied' : 'prompt';
};

/**
 * Reads background location access without prompting. The web build has no
 * background, so it reports `unsupported`.
 */
export const getBackgroundLocationPermissionState =
  async (): Promise<BackgroundLocationPermissionState> => {
    if (!Capacitor.isNativePlatform()) {
      return 'unsupported';
    }

    try {
      return toBackgroundState(await BackgroundGeolocation.checkPermissions());
    } catch (error) {
      console.warn('Background location permission check failed: ', error);

      return 'denied';
    }
  };

/**
 * Asks for background location: Always on iOS, "Allow all the time" on
 * Android, which opens the app's location page in the system settings. Call it
 * only from the explicit action that needs it, "Keep sharing in the
 * background", never at launch (Contextual Permission Rule).
 *
 * Expects foreground access to be granted already. On Android 13 and later it
 * also asks for the notification the sharing service must show.
 */
export const requestBackgroundLocationPermission =
  async (): Promise<BackgroundLocationPermissionResult> => {
    if (!Capacitor.isNativePlatform()) {
      return 'unsupported';
    }

    try {
      const state = await getBackgroundLocationPermissionState();

      if (state === 'granted') {
        return 'granted';
      }

      if (Capacitor.getPlatform() === 'ios' && state === 'when-in-use') {
        const { value } = await Preferences.get({ key: ALWAYS_ASKED_KEY });

        if (value) {
          return 'denied';
        }

        await Preferences.set({ key: ALWAYS_ASKED_KEY, value: 'true' });
      }

      const status = await BackgroundGeolocation.requestPermissions({
        permissions: ['backgroundLocation', 'notification'],
      });

      return toBackgroundState(status) === 'granted' ? 'granted' : 'denied';
    } catch (error) {
      console.error('Background location permission request failed: ', error);

      return 'denied';
    }
  };

/** A fix from {@link watchPositionInBackground}. */
export interface BackgroundPosition {
  coords: { latitude: number; longitude: number };
  timestamp: number;
}

/** The notification Android shows while the position is followed. */
export interface BackgroundWatchNotification {
  title: string;
  message: string;
}

/**
 * Follows the device position, also with the app in the background and the
 * screen locked, until the returned function is called (GitHub issue #2347).
 *
 * On Android this runs a foreground service of type `location` that shows
 * `notification`; on iOS it shows the system's location indicator. Like
 * `watchPosition` it never prompts: it rejects with
 * {@link LocationPermissionNotGrantedError} when foreground access is missing.
 * It does not check Always; the caller asks for it first.
 */
export const watchPositionInBackground = async (
  notification: BackgroundWatchNotification,
  onPosition: (position: BackgroundPosition) => void,
  onError: (error: unknown) => void = () => undefined,
): Promise<StopWatchingPosition> => {
  const { location } = await BackgroundGeolocation.checkPermissions();

  if (location !== 'granted') {
    throw new LocationPermissionNotGrantedError(
      location === 'denied' ? 'denied' : 'prompt',
    );
  }

  await BackgroundGeolocation.start(
    {
      backgroundTitle: notification.title,
      backgroundMessage: notification.message,
      requestPermissions: false,
      stale: false,
      distanceFilter: 0,
    },
    (position, error) => {
      if (position) {
        onPosition({
          coords: {
            latitude: position.latitude,
            longitude: position.longitude,
          },
          timestamp: position.time ?? Date.now(),
        });
      } else if (error) {
        onError(error);
      }
    },
  );

  return () => BackgroundGeolocation.stop();
};
