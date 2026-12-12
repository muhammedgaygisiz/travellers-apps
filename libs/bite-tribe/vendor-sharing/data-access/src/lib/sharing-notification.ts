import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

/**
 * Adds Stop to the notification Android shows while a vendor's position is
 * shared in the background (GitHub issue #2347).
 *
 * The notification belongs to the foreground service of
 * `@capgo/background-geolocation`, which has no actions. The implementation is
 * part of the Android wrapper rather than an npm plugin:
 * `apps/bite-tribe-android/android/app/src/main/java/com/bitetribe/app/VendorSharingNotificationPlugin.java`.
 * It exists on Android only; callers branch on the platform first.
 */
export interface VendorSharingNotificationPlugin {
  /**
   * Posts the sharing notification again, with Stop. Resolves whether it was
   * shown: without the notification permission it is not.
   */
  showStopAction(options: {
    title: string;
    message: string;
    stopLabel: string;
  }): Promise<{ shown: boolean }>;

  /** Stop was tapped in the notification. */
  addListener(
    eventName: 'stopRequested',
    listener: () => void,
  ): Promise<PluginListenerHandle>;
}

export const VendorSharingNotification =
  registerPlugin<VendorSharingNotificationPlugin>('VendorSharingNotification');
