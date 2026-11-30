import { createFeatureSelector, createSelector } from '@ngrx/store';
import { key } from './key';
import { AppSlice } from './app-slice.model';
import { dietaryChoicesOf } from 'model';

const slice = createFeatureSelector<AppSlice>(key);

export const gpsPosition = createSelector(slice, (slice) => slice?.position);
export const settings = createSelector(slice, (slice) => slice?.settings);
export const isPublicProfile = createSelector(
  slice,
  (slice) => slice?.profile?.public,
);
export const currency = createSelector(slice, (slice) => {
  return slice?.settings?.currency;
});

/**
 * The member's dietary choices (GitHub issue #2196), a religion or health
 * one only with consent. Read by the dietary filters of issue #2200.
 */
export const dietaryChoices = createSelector(settings, (settings) =>
  dietaryChoicesOf(settings),
);

export const favCurrencies = createSelector(
  settings,
  (settings) => settings?.favoriteCurrencies || [],
);

export const isBitesLoading = createSelector(slice, (slice) => {
  return slice?.loading?.home;
});

export const publicUser = createSelector(slice, (slice) => slice?.profile);

export const exchangeRates = createSelector(
  slice,
  (slice) => slice?.exchangeRates,
);

export const preferredCurrency = createSelector(
  settings,
  (settings) => settings?.currency || 'EUR',
);

/** The signed-in user's own Bites are being read (GitHub issue #2073). */
export const isOwnBitesLoading = createSelector(
  slice,
  (state) => !!state?.loading?.ownBites,
);

export const isReloadingHome = createSelector(
  slice,
  (state) => !!state?.reloading?.home,
);

export const hasErrorLoadingGpsPosition = createSelector(
  slice,
  (state) => state?.errorLoadingGpsPosition,
);

export const hasErrorLoadingBites = createSelector(
  slice,
  (state) => !!state?.errorLoadingBites,
);

export const locationPermissionState = createSelector(
  slice,
  (state) => state?.locationPermissionState,
);

export const blockedUserIds = createSelector(
  slice,
  (state) => state?.blockedUserIds ?? [],
);

export const profileMetadata = createSelector(
  slice,
  (state) => state?.profileMetadata,
);
