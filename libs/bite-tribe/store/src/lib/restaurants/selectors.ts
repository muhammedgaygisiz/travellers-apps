import { createFeatureSelector, createSelector } from '@ngrx/store';
import { key } from './key';
import { currentPositionOf, type Bite, type Restaurant } from 'model';
import { restaurantId } from '../router/selectors';
import { adapter, RestaurantState } from './adapter';
import { gpsPosition } from '../app/selectors';
import { haversineDistance } from 'utils';
import { bites } from '../bites/home-bites.selector';
import { getRestaurant } from './utils/get-restaurant';

const slice = createFeatureSelector<RestaurantState>(key);

const { selectAll } = adapter.getSelectors();

const allRestaurants = createSelector(slice, selectAll);

export const restaurants = createSelector(
  allRestaurants,
  gpsPosition,
  bites,
  (restaurants, gpsPosition, bites) => {
    const savedRestaurantsWithDistances = restaurants.map((restaurant) => {
      return {
        ...restaurant,
        distance: haversineDistance(
          restaurant.position.latitude,
          restaurant.position.longitude,
          gpsPosition?.latitude,
          gpsPosition?.longitude,
          'km',
        ),
      } as Restaurant;
    });

    const savedRestaurantNames = savedRestaurantsWithDistances.map(
      (restaurant) => restaurant.name,
    );

    const unsavedRestaurants =
      bites
        .filter((bite) => !bite.restaurantId)
        .reduce((uniqueRestaurants, bite) => {
          const existingRestaurant = uniqueRestaurants.find(
            (r) =>
              r.name.toLowerCase().trim() === bite.place.toLowerCase().trim(),
          );

          if (existingRestaurant && existingRestaurant.biteIds) {
            existingRestaurant.biteIds.push(bite.id);
          } else {
            uniqueRestaurants.push({
              name: bite.place,
              distance: haversineDistance(
                bite.position?.latitude,
                bite.position?.longitude,
                gpsPosition?.latitude,
                gpsPosition?.longitude,
                'km',
              ),
              unsaved: true,
              biteIds: [bite.id], // Include the bite ID
            } as Restaurant);
          }
          return uniqueRestaurants;
        }, [] as Restaurant[])
        .filter(
          (restaurant) =>
            !savedRestaurantNames.includes(restaurant.name.trim()),
        ) || [];

    return [...savedRestaurantsWithDistances, ...unsavedRestaurants];
  },
);

/**
 * The route's restaurant, with a `distance` when the device reports a position.
 *
 * Without a position the restaurant is still returned, just with no `distance`
 * (issue #1653). Declining the location permission is an ordinary state, and
 * withholding the restaurant for it blanked every surface reading this
 * selector - the whole business restaurant page among them - for the sake of
 * the one field an owner editing their own restaurant has no use for.
 */
export const restaurant = createSelector(
  restaurantId,
  allRestaurants,
  gpsPosition,
  (id, restaurants, gpsPosition) => {
    const foundRestaurantById = getRestaurant(restaurants, id);

    if (!foundRestaurantById) {
      return undefined;
    }

    // A mobile vendor is measured to where it stands now, and has no distance
    // while that is unknown: its fixed address can be anywhere (issue #2343).
    const measuredFrom = foundRestaurantById.mobile
      ? currentPositionOf(foundRestaurantById)
      : foundRestaurantById.position;

    return {
      ...foundRestaurantById,
      distance: measuredFrom
        ? haversineDistance(
            measuredFrom.latitude,
            measuredFrom.longitude,
            gpsPosition?.latitude,
            gpsPosition?.longitude,
            'km',
          )
        : undefined,
    };
  },
);

/**
 * True once the route's restaurant id is known to resolve to nothing, so the
 * page can say so instead of holding its skeleton. A restaurant already in the
 * store for that id wins. See GitHub issue #2124.
 */
export const restaurantNotFound = createSelector(
  restaurantId,
  slice,
  restaurant,
  (id, slice, restaurant) =>
    !!id && slice.notFoundRestaurantId === id && !restaurant,
);

const selectedRestaurantToCreate = createSelector(
  slice,
  (slice) => slice.restaurantToCreate,
);

export const restaurantToCreate = createSelector(
  selectedRestaurantToCreate,
  bites,
  (selectedRestaurant, bites) => {
    if (!selectedRestaurant) {
      return undefined;
    }

    // The consumer app resolves the Bite evidence from the store. The business
    // app selects a restaurant candidate that already carries its Bites, and its
    // store never holds them, so fall back to the selected restaurant. Ids that
    // resolve to nothing are dropped, because the create-restaurant page cannot
    // render an undefined Bite.
    const selectedBites = selectedRestaurant.bites ?? [];
    const bitesOfRestaurant = (selectedRestaurant.biteIds ?? [])
      .map(
        (biteId) =>
          bites.find((bite) => bite.id === biteId) ??
          selectedBites.find((bite) => bite?.id === biteId),
      )
      .filter((bite): bite is Bite => !!bite);

    return {
      ...selectedRestaurant,
      bites: bitesOfRestaurant,
    } as Restaurant;
  },
);
