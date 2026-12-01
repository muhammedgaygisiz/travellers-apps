import {
  inject,
  Injectable,
  resource,
  ResourceLoader,
  signal,
} from '@angular/core';
import {
  Bite,
  BiteTrail,
  BiteTrailEdit,
  FolderPhotoVerdict,
  PublicUser,
} from 'model';
import { BiteTribeStoreService } from 'bite-tribe/store';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { resourceValue } from 'utils';
import {
  awaitFolderPhotoVerdict,
  BiteTribeApiService,
  TripApiService,
} from 'bite-tribe/api';

export const USERS_COLLECTION = 'users';
export const BITE_COLLECTION = 'bites';
export const BITE_TRAIL_COLLECTION = 'biteTrails';

/** A trip a BiteTrail can start from (issue #2396). */
export interface BiteTrailTrip {
  id: string;
  title: string;
  startDate: string;
  /** The trip's Bites, oldest first: the order the trip went. */
  biteIds: string[];
}

interface OwnerLoaderParams {
  userId: string | undefined;
}

interface EditedTrailLoaderParams {
  userId: string | undefined;
  biteTrailId: string | undefined;
}

@Injectable({ providedIn: 'root' })
export class CreateBiteTrailDataAccessService {
  private readonly storeService = inject(BiteTribeStoreService);
  private readonly api = inject(BiteTribeApiService);

  /**
   * A BiteTrail is owned by the account creating it.
   *
   * Both the owner and the selectable Bites used to arrive from the
   * organisation dashboard, which listed an organisation's "employees" by the
   * `organisationId` field on their user documents. Nothing ever wrote that
   * field, so the list was always empty and no Bite could be reached through
   * it. The organisation concept is gone (see GitHub issue #1371) and creating
   * a BiteTrail is becoming a capability of any user with the right role, so
   * the signed-in account is both the owner and the source of the Bites.
   */
  private readonly signedInUserId = (): string | undefined =>
    this.storeService.user()?.uid;

  ownerLoader: ResourceLoader<PublicUser | undefined, OwnerLoaderParams> =
    async ({ params }) => {
      const { userId } = params;

      if (!userId) {
        return undefined;
      }

      const doc = await FirebaseFirestore.getDocument({
        reference: `${USERS_COLLECTION}/${userId}`,
      });

      if (!doc.snapshot.data) {
        return undefined;
      }

      return { ...doc.snapshot.data, userId: doc.snapshot.id } as PublicUser;
    };

  bitesLoader: ResourceLoader<Bite[], OwnerLoaderParams> = async ({
    params,
  }) => {
    const { userId } = params;

    if (!userId) {
      return [];
    }

    const docs = await FirebaseFirestore.getCollection({
      reference: BITE_COLLECTION,
      compositeFilter: {
        type: 'and',
        queryConstraints: [
          {
            type: 'where',
            fieldPath: 'userId',
            opStr: '==',
            value: userId,
          },
        ],
      },
    });

    if (!docs?.snapshots?.length) {
      return [];
    }

    return docs.snapshots.map((doc) => ({ ...doc.data, id: doc.id }) as Bite);
  };

  owner = resource({
    params: () => ({ userId: this.signedInUserId() }),
    loader: this.ownerLoader.bind(this),
  });

  bites = resource({
    params: () => ({ userId: this.signedInUserId() }),
    loader: this.bitesLoader.bind(this),
  });

  /**
   * The trail being edited (GitHub issue #2372), read only when it is the
   * signed-in account's own: another account's trail loads as `undefined`, so
   * the page offers no form for it. The rules refuse the write regardless.
   */
  editedTrailLoader: ResourceLoader<
    BiteTrail | undefined,
    EditedTrailLoaderParams
  > = async ({ params }) => {
    const { userId, biteTrailId } = params;

    if (!userId || !biteTrailId) {
      return undefined;
    }

    const doc = await FirebaseFirestore.getDocument({
      reference: `${BITE_TRAIL_COLLECTION}/${biteTrailId}`,
    });
    const data = doc.snapshot.data as Omit<BiteTrail, 'id'> | null;

    if (!data || data.ownerId !== userId) {
      return undefined;
    }

    return { ...data, id: doc.snapshot.id };
  };

  /** Which trail the edit page is for; `undefined` on the create page. */
  readonly editedBiteTrailId = signal<string | undefined>(undefined);

  editedTrail = resource({
    params: () => ({
      userId: this.signedInUserId(),
      biteTrailId: this.editedBiteTrailId(),
    }),
    loader: this.editedTrailLoader.bind(this),
  });

  /** Guarded reads: `value()` throws once the read has failed (#1232). */
  private readonly tripApi = inject(TripApiService);

  /**
   * The account's trips with their Bites, oldest first, for "Start from a
   * trip" (issue #2396). A trip without Bites is left out: it has nothing to
   * start a trail with.
   */
  tripsLoader: ResourceLoader<BiteTrailTrip[], OwnerLoaderParams> = async ({
    params,
  }) => {
    if (!params.userId) {
      return [];
    }

    const trips = await this.tripApi.loadMyTrips();
    const withBites = await Promise.all(
      trips.map(async (trip) => ({
        id: trip.id,
        title: trip.title,
        startDate: trip.startDate,
        biteIds: (await this.tripApi.loadTripBites(trip))
          .map((bite) => bite.id)
          .reverse(),
      })),
    );

    return withBites
      .filter((trip) => trip.biteIds.length > 0)
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  };

  trips = resource({
    params: () => ({ userId: this.signedInUserId() }),
    loader: this.tripsLoader.bind(this),
  });

  tripsValue = resourceValue(this.trips, [] as BiteTrailTrip[]);

  ownerValue = resourceValue(this.owner);
  bitesValue = resourceValue(this.bites, [] as Bite[]);
  editedTrailValue = resourceValue(this.editedTrail);

  /**
   * Creates the trail and, with a photo, waits for the image check (GitHub
   * issue #2141): the verdict, or `undefined` when there was no photo or the
   * check has not answered yet.
   */
  async createBiteTrail(
    trailData: Omit<
      BiteTrail,
      | 'id'
      | 'createdAt'
      | 'createdAtTimestamp'
      | 'updatedAt'
      | 'updatedAtTimestamp'
    >,
  ): Promise<FolderPhotoVerdict | undefined> {
    const biteTrailId = await this.api.createBiteTrail(
      this.ownedBySignedInAccount(trailData),
    );

    if (!trailData.image) {
      return undefined;
    }

    return awaitFolderPhotoVerdict(
      this.api.biteTrailPhotoVerdict$(biteTrailId),
    );
  }

  /**
   * The trail, owned by the signed-in account (issue #2330).
   *
   * The owner used to come from the `/users` document alone, so a missing
   * document wrote an empty `ownerId`, which the rules refuse with a generic
   * error. The uid is the account's own and needs no document; the profile
   * only supplies the name and photo shown on the card, with the sign-in's
   * own as the fallback.
   */
  private ownedBySignedInAccount<
    T extends Pick<BiteTrail, 'ownerId' | 'ownerName' | 'ownerImagePath'>,
  >(trailData: T): T {
    const user = this.storeService.user();

    if (!user?.uid) {
      throw new Error('Creating a BiteTrail needs a signed-in account.');
    }

    return {
      ...trailData,
      ownerId: user.uid,
      ownerName: trailData.ownerName || user.displayName || '',
      ownerImagePath: trailData.ownerImagePath || user.photoUrl || '',
    };
  }

  /**
   * Saves a creator's edit of a published trail (GitHub issue #2372). It goes
   * live as it is saved.
   *
   * With a replacement photo, the trail is marked `pending` first, the verdict
   * listener starts, and only then does the photo upload, so the verdict read
   * is the one on the new photo. The previous photo stays published until the
   * image check passes the new one. `undefined` without a photo, or when the
   * check has not answered yet.
   */
  async updateBiteTrail(
    biteTrailId: string,
    edit: BiteTrailEdit,
    image: string | undefined,
  ): Promise<FolderPhotoVerdict | undefined> {
    await this.api.updateBiteTrail(biteTrailId, edit, { withPhoto: !!image });

    if (!image) {
      return undefined;
    }

    const verdict = awaitFolderPhotoVerdict(
      this.api.biteTrailPhotoVerdict$(biteTrailId, { afterPending: true }),
    );

    await this.api.uploadBiteTrailPhoto(biteTrailId, image);

    return verdict;
  }
}
