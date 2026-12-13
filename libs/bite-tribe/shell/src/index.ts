export { appConfig } from './lib/app.config';
export { provideBiteTribeShell } from './lib/provide-bite-tribe-shell';
export { logCityPageArrival } from './lib/city-page-attribution';
export { logBlogPostArrival } from './lib/blog-post-attribution';
export { addNecessaryIcons, SupportedLang } from 'utils';
export {
  AppForegroundService,
  FOREGROUND_REFRESH_THRESHOLD_MS,
} from './lib/app-foreground.service';
// The app-wide banner while a mobile vendor's position is shared (#2345).
export { VendorSharingSlot } from './lib/vendor-sharing-slot';
