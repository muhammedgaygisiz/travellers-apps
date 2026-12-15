import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, ResolveFn } from '@angular/router';
import { Store } from '@ngrx/store';
import { bucketlists } from '../bucketlists/selectors';

/**
 * A plan's spot page titled with the spot's name (issue #2506). Read from the
 * lists the store holds, without waiting: on a refreshed deep link they are
 * not read yet, and the tab says "Spot" rather than holding the page back.
 */
export const spotTitleResolver: ResolveFn<string> = (
  route: ActivatedRouteSnapshot,
): string => {
  const lists = inject(Store).selectSignal(bucketlists)();
  const spot = lists
    .find(({ id }) => id === route.paramMap.get('bucketlistId'))
    ?.spots?.find(({ placeId }) => placeId === route.paramMap.get('placeId'));

  return spot?.name || 'Spot';
};
