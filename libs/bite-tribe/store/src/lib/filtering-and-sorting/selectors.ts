import { createFeatureSelector, createSelector } from '@ngrx/store';
import { activeDietaryFilterOf, dietaryFilterSettingsOf } from 'model';
import { dietaryChoices } from '../app/selectors';
import { FilteringAndSortingSlice } from './filtering-and-sorting-slice.model';
import { key } from './key';

export const slice = createFeatureSelector<FilteringAndSortingSlice>(key);

export const homeFilters = createSelector(
  slice,
  (slice) =>
    slice?.filtering?.home?.filters?.map((filter) => filter.toLowerCase()) ||
    [],
);

export const homeDistance = createSelector(
  slice,
  (slice) => slice?.filtering?.home?.distance,
);

export const myBitesDistance = createSelector(
  slice,
  (slice) => slice?.filtering?.mybites?.distance,
);

export const homeMaxPriceFilter = createSelector(
  slice,
  (slice) => slice?.filtering?.home?.maxPrice || 0,
);

export const homeSorting = createSelector(slice, (slice) => {
  return slice?.sorting?.home || 'distance';
});

export const myBitesFilters = createSelector(
  slice,
  (slice) =>
    slice?.filtering?.mybites?.filters?.map((filter) => filter.toLowerCase()) ||
    [],
);

export const myBitesMaxPriceFilter = createSelector(
  slice,
  (slice) => slice?.filtering?.mybites?.maxPrice || 0,
);

export const myBitesSorting = createSelector(slice, (slice) => {
  return slice?.sorting?.myBites || 'distance';
});

export const restaurantBitesSorting = createSelector(slice, (slice) => {
  return slice?.sorting?.restaurantBites || 'createdAt';
});

export const weeklyBitesSorting = createSelector(slice, (slice) => {
  return slice?.sorting?.weeklyBites || 'createdAt';
});

/** The dietary filter's switch and reach, the default until the member sets them. */
export const dietaryFilterSettings = createSelector(slice, (slice) =>
  dietaryFilterSettingsOf(slice?.dietary),
);

/**
 * The dietary filter in force, or nothing: no label among the member's
 * choices, or the filter switched off (issue #2200).
 */
export const activeDietaryFilter = createSelector(
  dietaryChoices,
  dietaryFilterSettings,
  (choices, settings) => activeDietaryFilterOf(choices, settings),
);
