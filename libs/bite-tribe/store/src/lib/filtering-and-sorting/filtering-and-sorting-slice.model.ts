import type { DietaryFilterSettings } from 'model';

export type FilteringAndSortingSlice = {
  sorting?: {
    home?: string;
    myBites?: string;
    restaurantBites?: string;
    weeklyBites?: string;
  };
  filtering?: {
    home?: {
      filters: string[];
      distance?: number;
      maxPrice?: number;
    };
    mybites?: {
      filters: string[];
      distance?: number;
      maxPrice?: number;
    };
  };
  /**
   * The dietary filter's switch and reach (GitHub issue #2200). Only these
   * two: the choices themselves stay in the member's settings and are never
   * written to the device's preferences.
   */
  dietary?: DietaryFilterSettings;
};
