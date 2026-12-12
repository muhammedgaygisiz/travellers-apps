import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { BackgroundGeolocation } from '@capgo/background-geolocation';
import {
  getBackgroundLocationPermissionState,
  requestBackgroundLocationPermission,
  watchPositionInBackground,
} from './background-position';

jest.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: jest.fn(), getPlatform: jest.fn() },
}));
jest.mock('@capacitor/geolocation', () => ({ Geolocation: {} }));
jest.mock('@capacitor/app-launcher', () => ({ AppLauncher: {} }));
jest.mock('@capacitor/preferences', () => ({
  Preferences: { get: jest.fn(), set: jest.fn() },
}));
jest.mock('@capgo/background-geolocation', () => ({
  BackgroundGeolocation: {
    checkPermissions: jest.fn(),
    requestPermissions: jest.fn(),
    start: jest.fn(),
    stop: jest.fn(),
  },
}));

const plugin = BackgroundGeolocation as jest.Mocked<
  typeof BackgroundGeolocation
>;

const onPlatform = (platform: 'ios' | 'android' | 'web'): void => {
  (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(platform !== 'web');
  (Capacitor.getPlatform as jest.Mock).mockReturnValue(platform);
};

beforeEach(() => {
  jest.clearAllMocks();
  (Preferences.get as jest.Mock).mockResolvedValue({ value: null });
  (Preferences.set as jest.Mock).mockResolvedValue(undefined);
});

describe(getBackgroundLocationPermissionState.name, () => {
  it('should report unsupported on the web', async () => {
    onPlatform('web');

    await expect(getBackgroundLocationPermissionState()).resolves.toBe(
      'unsupported',
    );
    expect(plugin.checkPermissions).not.toHaveBeenCalled();
  });

  it.each([
    [{ location: 'granted', backgroundLocation: 'granted' }, 'granted'],
    [{ location: 'granted', backgroundLocation: 'always' }, 'granted'],
    [{ location: 'granted', backgroundLocation: 'when_in_use' }, 'when-in-use'],
    [{ location: 'granted', backgroundLocation: 'denied' }, 'denied'],
    [{ location: 'granted', backgroundLocation: 'prompt' }, 'prompt'],
    [{ location: 'denied', backgroundLocation: 'denied' }, 'denied'],
    [{ location: 'prompt', backgroundLocation: 'prompt' }, 'prompt'],
  ])('should map %j to %s', async (status, expected) => {
    onPlatform('ios');
    plugin.checkPermissions.mockResolvedValue(status as never);

    await expect(getBackgroundLocationPermissionState()).resolves.toBe(
      expected,
    );
  });

  it('should report a failed check as denied', async () => {
    onPlatform('android');
    plugin.checkPermissions.mockRejectedValue(new Error('boom'));
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    await expect(getBackgroundLocationPermissionState()).resolves.toBe(
      'denied',
    );
  });
});

describe(requestBackgroundLocationPermission.name, () => {
  it('should not ask when Always is already granted', async () => {
    onPlatform('ios');
    plugin.checkPermissions.mockResolvedValue({
      location: 'granted',
      backgroundLocation: 'granted',
    });

    await expect(requestBackgroundLocationPermission()).resolves.toBe(
      'granted',
    );
    expect(plugin.requestPermissions).not.toHaveBeenCalled();
  });

  it('should ask for background location and the notification', async () => {
    onPlatform('android');
    plugin.checkPermissions.mockResolvedValue({
      location: 'granted',
      backgroundLocation: 'prompt',
    });
    plugin.requestPermissions.mockResolvedValue({
      location: 'granted',
      backgroundLocation: 'granted',
    });

    await expect(requestBackgroundLocationPermission()).resolves.toBe(
      'granted',
    );
    expect(plugin.requestPermissions).toHaveBeenCalledWith({
      permissions: ['backgroundLocation', 'notification'],
    });
  });

  it('should report a refusal as denied', async () => {
    onPlatform('ios');
    plugin.checkPermissions.mockResolvedValue({
      location: 'granted',
      backgroundLocation: 'when_in_use',
    });
    plugin.requestPermissions.mockResolvedValue({
      location: 'granted',
      backgroundLocation: 'when_in_use',
    });

    await expect(requestBackgroundLocationPermission()).resolves.toBe('denied');
    expect(Preferences.set).toHaveBeenCalled();
  });

  it('should not ask iOS a second time, which never answers', async () => {
    onPlatform('ios');
    plugin.checkPermissions.mockResolvedValue({
      location: 'granted',
      backgroundLocation: 'when_in_use',
    });
    (Preferences.get as jest.Mock).mockResolvedValue({ value: 'true' });

    await expect(requestBackgroundLocationPermission()).resolves.toBe('denied');
    expect(plugin.requestPermissions).not.toHaveBeenCalled();
  });

  it('should report unsupported on the web', async () => {
    onPlatform('web');

    await expect(requestBackgroundLocationPermission()).resolves.toBe(
      'unsupported',
    );
  });

  it('should report a failed request as denied', async () => {
    onPlatform('android');
    plugin.checkPermissions.mockResolvedValue({
      location: 'granted',
      backgroundLocation: 'prompt',
    });
    plugin.requestPermissions.mockRejectedValue(new Error('boom'));
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(requestBackgroundLocationPermission()).resolves.toBe('denied');
  });
});

describe(watchPositionInBackground.name, () => {
  const notification = { title: 'Sharing', message: 'Guests see you' };

  it('should refuse to watch without foreground access', async () => {
    plugin.checkPermissions.mockResolvedValue({ location: 'prompt' });

    await expect(
      watchPositionInBackground(notification, jest.fn()),
    ).rejects.toMatchObject({ permissionState: 'prompt' });
    expect(plugin.start).not.toHaveBeenCalled();
  });

  it('should start with the notification and never prompt', async () => {
    plugin.checkPermissions.mockResolvedValue({ location: 'granted' });
    plugin.start.mockResolvedValue(undefined);

    await watchPositionInBackground(notification, jest.fn());

    expect(plugin.start).toHaveBeenCalledWith(
      expect.objectContaining({
        backgroundTitle: 'Sharing',
        backgroundMessage: 'Guests see you',
        requestPermissions: false,
      }),
      expect.any(Function),
    );
  });

  it('should hand over each fix and each error', async () => {
    plugin.checkPermissions.mockResolvedValue({ location: 'granted' });
    plugin.start.mockResolvedValue(undefined);
    const onPosition = jest.fn();
    const onError = jest.fn();

    await watchPositionInBackground(notification, onPosition, onError);
    const callback = plugin.start.mock.calls[0][1];
    const error = Object.assign(new Error('no fix'), { code: 'X' });

    callback({ latitude: 1, longitude: 2, time: 3 } as never);
    callback(undefined, error);

    expect(onPosition).toHaveBeenCalledWith({
      coords: { latitude: 1, longitude: 2 },
      timestamp: 3,
    });
    expect(onError).toHaveBeenCalledWith(error);
  });

  it('should refuse a denied foreground access as denied', async () => {
    plugin.checkPermissions.mockResolvedValue({ location: 'denied' });

    await expect(
      watchPositionInBackground(notification, jest.fn()),
    ).rejects.toMatchObject({ permissionState: 'denied' });
  });

  it('should ignore an error without a handler and date a fix without a time', async () => {
    plugin.checkPermissions.mockResolvedValue({ location: 'granted' });
    plugin.start.mockResolvedValue(undefined);
    const onPosition = jest.fn();
    jest.spyOn(Date, 'now').mockReturnValue(42);

    await watchPositionInBackground(notification, onPosition);
    const callback = plugin.start.mock.calls[0][1];

    expect(() =>
      callback(undefined, new Error('no fix') as never),
    ).not.toThrow();
    callback({ latitude: 1, longitude: 2 } as never);

    expect(onPosition).toHaveBeenCalledWith({
      coords: { latitude: 1, longitude: 2 },
      timestamp: 42,
    });
  });

  it('should stop the plugin when the watch ends', async () => {
    plugin.checkPermissions.mockResolvedValue({ location: 'granted' });
    plugin.start.mockResolvedValue(undefined);
    plugin.stop.mockResolvedValue(undefined);

    const stop = await watchPositionInBackground(notification, jest.fn());

    await stop();

    expect(plugin.stop).toHaveBeenCalled();
  });
});
