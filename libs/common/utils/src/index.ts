export { SupportedLang } from './lib/supported-lang';

export { PATH, PUBLIC_MENU_RESTAURANT_PARAM } from './lib/paths';

export { BITE_TRIBE_ORIGIN, linkOrigin } from './lib/bite-tribe-origin';
export { sharedBiteUrl } from './lib/shared-bite-url';

export { createEntityId } from './lib/create-entity-id';

export {
  BITE_TRIBE_ROLES,
  GRANTABLE_ROLES,
  ROLES_CLAIM,
  isBiteTribeRole,
  rolesFromClaims,
  type BiteTribeRole,
} from './lib/user-role';

export {
  SUBSCRIPTION_TIERS,
  SUBSCRIPTION_TIER_FREE,
  SUBSCRIPTION_TIER_PRO,
  isSubscriptionTier,
  type SubscriptionTier,
} from './lib/subscription-tier';

export { normalize } from './lib/normalize';
export {
  filterBitesBySearchTerm,
  type SearchableBite,
} from './lib/filter-bites-by-search-term';
export { isFromCardControl } from './lib/is-from-card-control';
export { totalBiteCount } from './lib/total-bite-count';
export { bucketlistProgress } from './lib/bucketlist-progress';
export { currencyCodes } from './lib/currencies';
export { formatMoney } from './lib/format-money';
export { countries, type Country } from './lib/countries';
export { getLocalizedCurrencyName } from './lib/get-localized-currency-name';
export { getLocalizedCountryName } from './lib/get-localized-country-name';
export {
  getCurrencyForDevice,
  getCurrencyForTimeZone,
  type DeviceRegionSignals,
} from './lib/get-currency-for-device';
export { getSimilarityScore } from './lib/get-similarity-score';
export { haversineDistance } from './lib/haversine-distance';
export {
  averageRatingOf,
  closeTo,
  matchRestaurantBites,
  MAX_RESTAURANT_DISTANCE_METERS,
  ratedBitesOf,
  spotBites,
  isSameSpot,
  triedSpotsOf,
  type SpotLike,
  type RestaurantBiteLike,
  type RestaurantLike,
} from './lib/restaurant-bites';
export { getNormalizedPriceInEur } from './lib/get-normalized-price-in-eur';

export {
  appRelease,
  loadAppRelease,
  resetAppReleaseForTesting,
  type AppRelease,
} from './lib/app-release';

export { AppUpdateService } from './lib/app-update';

export { addNecessaryIcons } from './lib/add-necessary-icons';
export * from './lib/get-ionic-config';
export type { Environment, Emulators } from './lib/environment';
export * from './lib/consts';
export { getMetaReducers } from './lib/get-meta-reducers';
export { STORE_SERVICE } from './lib/store.service';
export type { StoreService } from './lib/store.service';
export * from './lib/app-tokens';
export * from './lib/app-title-strategy';
export { resourceValue, resourceFailed } from './lib/resource-value';
export { toDate } from './lib/to-date';
export { byDate } from './lib/by-date';
export type { Login } from './lib/login';
export { dataUrlToBlob } from './lib/data-url-to-blob';
export { localImageSrc } from './lib/local-image-src';
export {
  LOCAL_IMAGE_DIRECTORY,
  localImageDirectory,
  localImagePath,
  resetLocalImageDirectoryForTesting,
} from './lib/local-image-directory';
export { guessExtFromContentType } from './lib/guess-ext-from-content-type';
export { getDownloadUrlFromFirebaseStorage } from './lib/get-download-url-from-firebase-storage';
export { storagePathFromDownloadUrl } from './lib/storage-path-from-download-url';
export { isBase64String } from './lib/is-base64-string';
export { isPrivacyPage } from './lib/is-privacy-page';
export { isAuthEntryPage, isAuthEntryUrl } from './lib/is-auth-entry-page';
export {
  FALLBACK_LANGUAGE,
  LANGUAGE_PREFERENCE_KEY,
  languageForLocale,
  readDeviceLocale,
  SHIPPED_LANGUAGES,
  type ShippedLanguage,
} from './lib/device-language';
export { isAccountDeletionPage } from './lib/is-account-deletion-page';
export { getBitePriceInPreferredCurrency } from './lib/get-bite-price-in-preferred-currency';
export {
  getEmailVerificationFailureReason,
  type EmailVerificationFailureReason,
} from './lib/email-verification-error-reason';
export { isEmailVerificationPromptVisible } from './lib/email-verification-prompt-visible';
export {
  ContentRefusedError,
  isContentRefused,
} from './lib/content-refused-error';
export {
  getDisplayNameFailureReason,
  type DisplayNameFailureReason,
} from './lib/display-name-error-reason';
export {
  getAccountDeletionFailureReason,
  type AccountDeletionFailureReason,
} from './lib/account-deletion-error-reason';
export {
  PlaceNavigationService,
  type NavigationTarget,
} from './lib/place-navigation.service';
