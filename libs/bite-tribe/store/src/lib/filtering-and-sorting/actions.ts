import { createActionGroup, emptyProps, props } from '@ngrx/store';
import type { DietaryFilterSettings } from 'model';
import { FilteringAndSortingSlice } from './filtering-and-sorting-slice.model';

export const FilteringAndSortingActions = createActionGroup({
  source: 'Filtering and Sorting',
  events: {
    'Set home filters': props<{
      filters: {
        tagFilters: string[];
        distanceFilter: string;
        priceFilter: number;
      };
    }>(),
    'Set home sorting': props<{ sorting: string }>(),
    'Set my bites sorting': props<{ sorting: string }>(),
    'Set restaurant bites sorting': props<{ sorting: string }>(),
    'Set weekly bites sorting': props<{ sorting: string }>(),
    'Clear home filters': emptyProps(),
    'Set dietary filter': props<{ settings: DietaryFilterSettings }>(),
    'Loaded from preferences': props<{ slice: FilteringAndSortingSlice }>(),
  },
});
