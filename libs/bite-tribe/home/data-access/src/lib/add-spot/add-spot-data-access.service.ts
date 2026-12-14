import { computed, inject, Injectable, resource, signal } from '@angular/core';
import { BiteTribeApiService } from 'bite-tribe/api';
import { BiteTribeStoreService } from 'bite-tribe/store';
import { type GooglePlace, type Restaurant, spotOf } from 'model';
import { resourceValue } from 'utils';
import {
  knownRestaurantAt,
  restaurantSpotOf,
  resultsArea,
} from './spot-places';

const MIN_SEARCH_TEXT_LENGTH = 2;

/**
 * The search behind "Add spot" (issue #2502): Google Places by the typed text
 * only, with no device position, since the places of a trip are searched far
 * from them. Known BiteTribe restaurants are read around the results, so they
 * show above them and a picked place is linked to its restaurant.
 *
 * One search at a time: the sheet clears it when it closes.
 */
@Injectable({ providedIn: 'root' })
export class AddSpotDataAccessService {
  private readonly api = inject(BiteTribeApiService);
  private readonly store = inject(BiteTribeStoreService);

  /** Where the device is, for its dot on the results map. */
  readonly position = this.store.position;

  readonly searchText = signal('');

  private readonly placesResource = resource<GooglePlace[], string>({
    params: () => this.searchText().trim(),
    loader: ({ params }) =>
      params.length < MIN_SEARCH_TEXT_LENGTH
        ? Promise.resolve([])
        : this.api.searchPlaces(params),
    defaultValue: [],
  });

  readonly googlePlaces = resourceValue(
    this.placesResource,
    [] as GooglePlace[],
  );
  readonly googlePlacesLoading = this.placesResource.isLoading;

  private readonly area = computed(() => resultsArea(this.googlePlaces()), {
    equal: (a, b) =>
      a?.center.latitude === b?.center.latitude &&
      a?.center.longitude === b?.center.longitude &&
      a?.radiusInM === b?.radiusInM,
  });

  private readonly knownResource = resource({
    params: () => this.area(),
    loader: ({ params }) =>
      this.api
        .loadRestaurantsNear(params.center, params.radiusInM)
        .catch(() => [] as Restaurant[]),
  });

  /** The known restaurants around the results, vendors left out. */
  readonly knownRestaurants = computed(() =>
    (this.knownResource.hasValue()
      ? (this.knownResource.value() ?? [])
      : []
    ).filter((restaurant) => !restaurant.mobile && !!restaurant.position),
  );

  search(text: string): void {
    this.searchText.set(text);
  }

  /**
   * Adds a Google place, linked to its known restaurant when there is one.
   * The restaurants around the results are read already; a place beyond them
   * is looked up around itself.
   */
  async addPlace(bucketlistId: string, place: GooglePlace): Promise<void> {
    const restaurant =
      knownRestaurantAt(place, this.knownRestaurants()) ??
      knownRestaurantAt(
        place,
        await this.api
          .loadRestaurantsNear(place.position, 200)
          .catch(() => [] as Restaurant[]),
      );

    this.store.addSpotToBucketlist(
      bucketlistId,
      spotOf(place, Date.now(), restaurant?.id),
    );
  }

  /** Adds a known restaurant picked from the rows above the Google results. */
  addRestaurant(bucketlistId: string, restaurantId: string): void {
    const restaurant = this.knownRestaurants().find(
      ({ id }) => id === restaurantId,
    );

    if (restaurant) {
      this.store.addSpotToBucketlist(
        bucketlistId,
        restaurantSpotOf(restaurant, Date.now()),
      );
    }
  }
}
