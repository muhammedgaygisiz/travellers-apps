import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.bitetribe.app',
  appName: 'BiteTribe',
  webDir: '../../dist/apps/bite-tribe',
  server: {
    androidScheme: 'https',
    cleartext: process.env['NX_APP_BITE_TRIBE_IS_DEV'] === 'true',
  },
  plugins: {
    FirebaseAuthentication: {
      skipNativeAuth: false,
      providers: ['google.com', 'apple.com'],
    },
    SplashScreen: {
      launchAutoHide: false,
      // The fade the Android 12 splash screen API plays when the launch splash
      // goes. 200 ms is Capacitor 8's default; Capacitor 9 changes the default
      // to 0, so it is set here to keep the fade the app has (issue #2452).
      launchFadeOutDuration: 200,
    },
  },
};

export default config;
