package com.bitetribe.app;

import android.Manifest;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Logger;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Gives the notification of a mobile vendor's background sharing a Stop action
 * (GitHub issue #2347).
 *
 * The foreground service of `@capgo/background-geolocation` posts a
 * notification with a title and a text only. This plugin posts it again under
 * the same id and channel, which Android treats as an update of the service's
 * own notification, with a Stop action added. Stop is handed to the web layer
 * as a `stopRequested` event, which ends sharing the way the in-app Stop does:
 * it deletes the current position.
 *
 * The id and channel are the plugin's, read from its 8.6.5 source; a plugin
 * upgrade that changes either leaves the notification without Stop, so check
 * them on every bump.
 */
@CapacitorPlugin(name = "VendorSharingNotification")
public class VendorSharingNotificationPlugin extends Plugin {

    /** `BackgroundGeolocationService.NOTIFICATION_ID` of the plugin. */
    static final int NOTIFICATION_ID = 28351;

    /** `BackgroundGeolocationService.NOTIFICATION_CHANNEL_ID` of the plugin. */
    static final String CHANNEL_ID = "com.capgo.capacitor_background_geolocation";

    private static final String ACTION_STOP = "com.bitetribe.app.VENDOR_SHARING_STOP";

    private BroadcastReceiver stopReceiver;

    @Override
    public void load() {
        stopReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                // Retained, so a Stop tapped while the web view is busy still
                // reaches the listener.
                notifyListeners("stopRequested", new JSObject(), true);
            }
        };
        // Not exported: only the PendingIntent below, which this app owns, can
        // send it.
        ContextCompat.registerReceiver(
            getContext(),
            stopReceiver,
            new IntentFilter(ACTION_STOP),
            ContextCompat.RECEIVER_NOT_EXPORTED
        );
    }

    @Override
    protected void handleOnDestroy() {
        if (stopReceiver != null) {
            getContext().unregisterReceiver(stopReceiver);
            stopReceiver = null;
        }
    }

    /**
     * Posts the sharing notification with a Stop action. Resolves whether it
     * was posted: without the notification permission Android shows the
     * service only in its task manager, and nothing can be added.
     */
    @PluginMethod
    public void showStopAction(PluginCall call) {
        String title = call.getString("title", "");
        String message = call.getString("message", "");
        String stopLabel = call.getString("stopLabel", "Stop");
        JSObject result = new JSObject();

        if (!canNotify()) {
            result.put("shown", false);
            call.resolve(result);
            return;
        }

        Context context = getContext();
        Intent stopIntent = new Intent(ACTION_STOP).setPackage(context.getPackageName());
        PendingIntent stop = PendingIntent.getBroadcast(
            context,
            0,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setContentTitle(title)
            .setContentText(message)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .addAction(0, stopLabel, stop);

        Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (launch != null) {
            launch.addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
            builder.setContentIntent(
                PendingIntent.getActivity(context, 0, launch, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)
            );
        }

        try {
            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, builder.build());
            result.put("shown", true);
        } catch (SecurityException exception) {
            Logger.error("Vendor sharing notification was refused", exception);
            result.put("shown", false);
        }

        call.resolve(result);
    }

    private boolean canNotify() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return NotificationManagerCompat.from(getContext()).areNotificationsEnabled();
        }

        return (
            ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED
        );
    }
}
