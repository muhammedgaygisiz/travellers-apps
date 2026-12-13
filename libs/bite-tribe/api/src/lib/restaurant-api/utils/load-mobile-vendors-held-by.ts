import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import type { Restaurant } from 'model';
import { RESTAURANT_COLLECTION } from '../../utils/constants';

/**
 * The mobile vendors the account `userId` holds (GitHub issue #2345), for the
 * "Your mobile vendor" card on its own profile.
 *
 * One `array-contains` on `ownerUserIds`, which needs no composite index;
 * `mobile` is filtered here rather than in the query for the same reason. An
 * account holds a handful of restaurants at most.
 */
export const loadMobileVendorsHeldBy = async (
  userId: string,
): Promise<Restaurant[]> => {
  const { snapshots } = await FirebaseFirestore.getCollection({
    reference: RESTAURANT_COLLECTION,
    compositeFilter: {
      type: 'and',
      queryConstraints: [
        {
          type: 'where',
          fieldPath: 'ownerUserIds',
          opStr: 'array-contains',
          value: userId,
        },
      ],
    },
  });

  return (snapshots ?? [])
    .map((snapshot) => ({ ...snapshot.data, id: snapshot.id }) as Restaurant)
    .filter((restaurant) => restaurant.mobile === true);
};
