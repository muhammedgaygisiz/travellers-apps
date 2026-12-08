import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.bitetribe.app',
  appName: 'BiteTribe',
  webDir: '../../dist/apps/bite-tribe',
  server: {
    androidScheme: 'https',
  },
  experimental: {
    ios: {
      // Swift Package Manager replaced CocoaPods in issue #2445. The traits are
      // what the Podfile's subspecs were: Google sign-in without the Facebook
      // SDK, and Analytics with IDFA support.
      spm: {
        swiftToolsVersion: '6.1',
        packageTraits: {
          '@capacitor-firebase/authentication': ['Google'],
          '@capacitor-firebase/analytics': ['Analytics'],
        },
        // A local package's identity is its folder name, and `app-check` and
        // `authentication` collide with packages the Firebase SDK depends on.
        // The sync links each through CapApp-SPM/symlinks under the plugin's
        // own name instead (gitignored, recreated by every sync).
        packageOptions: {
          '@capacitor-firebase/app-check': { symlink: true },
          '@capacitor-firebase/authentication': { symlink: true },
        },
      },
    },
  },
  plugins: {
    FirebaseAuthentication: {
      skipNativeAuth: false,
      providers: ['google.com', 'apple.com'],
    },
    SplashScreen: {
      launchAutoHide: false,
    },
  },
};

export default config;
