import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideBiteTribeShell } from './provide-bite-tribe-shell';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { Environment, getIonicConfig, loadAppRelease } from 'utils';
import { provideServiceWorker } from '@angular/service-worker';
import { provideTransloco } from '@jsverse/transloco';
import { TranslocoHttpLoader } from './transloco-loader';
import {
  disableServiceWorkerOnNative,
  isServiceWorkerEnabled,
} from './service-worker';
import { provideDocumentLanguage } from './document-language';
import { provideStartupLanguage } from './startup-language';
import { provideCanonicalUrl } from './canonical-url';
import { provideBlogPostAttribution } from './blog-post-attribution';
import { provideCityPageAttribution } from './city-page-attribution';
import { provideDocumentTitle } from './document-title';
import { providePressFeedback } from './press-feedback';
import { AuthService } from 'ta-firestore';

export const appConfig = (environment: Environment): ApplicationConfig => ({
  providers: [
    provideBiteTribeShell(environment),
    provideZonelessChangeDetection(),
    provideServiceWorker('ngsw-worker.js', {
      enabled: isServiceWorkerEnabled(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
    // Cleans up a worker left behind by an earlier native build. Not awaited:
    // startup must not wait for - or fail on - the cleanup.
    provideAppInitializer(() => {
      void disableServiceWorkerOnNative();
    }),
    // Replaces the build-time version with what the native bundle says it is,
    // so the menu, the About page, and the user document all report the build
    // the user is actually running (issue #1303). Not awaited: the build-time
    // values are already correct enough to render, and startup must not wait
    // on a Capacitor bridge call.
    provideAppInitializer(() => {
      void loadAppRelease();
    }),
    // Reads back the table a guest was sitting at before a reload, so that
    // signing into an account they already had still brings the meal with them
    // (issue #1658). Not awaited: an offer the app cannot make is a smaller
    // loss than a start-up that waits on storage.
    provideAppInitializer(() => {
      void inject(AuthService).restoreRememberedTable();
    }),
    provideIonicAngular(getIonicConfig()),
    provideTransloco({
      config: {
        availableLangs: [
          'en',
          'de',
          'fr',
          'tr',
          'es',
          'it',
          'ar',
          'am',
          'id',
          'pt',
          'th',
          'ko',
          'ja',
          'zh',
        ],
        defaultLang: 'en',
        fallbackLang: 'en',
        // Transloco renders a pipe once by default, so a language switch only
        // reaches components created afterwards. The onboarding assistant
        // changes the language inside a live view that must not be reloaded,
        // so already-rendered text has to follow the switch (issue #1186).
        reRenderOnLangChange: true,
      },
      loader: TranslocoHttpLoader,
    }),
    // Tags the document with the active language so the browser uppercases
    // with that language's rules (issue #1388). Registered after
    // `provideTransloco`, which owns the service it listens to.
    provideDocumentLanguage(),
    // Opens in the stored choice, else the device language, from the first
    // screen on (issue #2104). Also registered after `provideTransloco`.
    provideStartupLanguage(),
    // Narrows the canonical link `index.html` ships to the active public route,
    // so the pages the sitemap lists do not also declare themselves duplicates
    // of the site root (issue #1454).
    provideCanonicalUrl(),
    // Records a visit that arrived from a city landing page before the auth
    // redirect drops the query string it came with (issue #1492).
    provideCityPageAttribution(),
    // The same for a visit from a blog post (issue #2399).
    provideBlogPostAttribution(),
    // Keeps the product name in the document title once routing replaces the
    // one `index.html` ships (issue #1454).
    provideDocumentTitle(),
    // Drives the pressed state and the press/release haptics of every
    // pressable surface from one delegated listener (issue #1744).
    providePressFeedback(),
  ],
});
