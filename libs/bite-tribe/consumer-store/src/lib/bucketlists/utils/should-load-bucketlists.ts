import { filter, Observable, pipe, UnaryFunction } from 'rxjs';
import { BucketlistActions, TripActions } from 'bite-tribe/store';
import { routerNavigatedAction } from '@ngrx/router-store';
import { PATH } from 'utils';
import type { Action } from '@ngrx/store';

const isRouterNavigatedAction = (
  action: Action,
): action is ReturnType<typeof routerNavigatedAction> =>
  action.type === routerNavigatedAction.type;

export const shouldLoadBucketlists = (): UnaryFunction<
  Observable<Action>,
  Observable<Action>
> => {
  return pipe(
    filter((action) => {
      if (isRouterNavigatedAction(action)) {
        const { payload } = action;
        const urlAfterRedirects = payload.event.urlAfterRedirects;
        return (
          // The overview and every page under it: a list, its map, a spot,
          // edit and rate all read the lists, also when opened or refreshed
          // from their own address (issue #2506).
          urlAfterRedirects.startsWith(`/${PATH.MY_BUCKETLISTS}`) ||
          (urlAfterRedirects.startsWith(`/${PATH.BITE}`) &&
            !urlAfterRedirects.includes(`${PATH.RESTAURANT}`)) ||
          // A trip's page shows its plan, a Bucket List (issue #2501).
          urlAfterRedirects.startsWith(`/${PATH.MY_TRIPS}/`)
        );
      }

      if (action.type === BucketlistActions.removedBiteFromBucketlist.type) {
        return true;
      }

      if (action.type === BucketlistActions.savedBiteToBucketlist.type) {
        return true;
      }

      if (
        action.type === BucketlistActions.createdBucketlistAndSavedBiteToIt.type
      ) {
        return true;
      }

      if (action.type === BucketlistActions.deletedBucketlist.type) {
        return true;
      }

      if (action.type === BucketlistActions.updatedBucketlistName.type) {
        return true;
      }

      if (action.type === BucketlistActions.createdBucketlist.type) {
        return true;
      }

      if (
        action.type === BucketlistActions.setBiteTriedOutStatusSucceeded.type
      ) {
        return true;
      }

      if (action.type === BucketlistActions.savedBiteTrailAsBucketList.type) {
        return true;
      }

      // A spot write and a new or relinked trip plan change the lists the
      // trip page reads (issues #2500, #2501).
      if (
        action.type === BucketlistActions.addedSpotToBucketlist.type ||
        action.type === BucketlistActions.removedSpotFromBucketlist.type ||
        action.type === TripActions.setTripPlanSucceeded.type
      ) {
        return true;
      }

      return false;
    }),
  );
};
