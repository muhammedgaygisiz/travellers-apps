import { FirebaseFunctions } from '@capacitor-firebase/functions';
import {
  computed,
  inject,
  Injectable,
  resource,
  ResourceLoader,
  signal,
} from '@angular/core';
import { BiteTribeStoreService } from 'bite-tribe/store';
import { toSignal } from '@angular/core/rxjs-interop';
import { FirebaseFirestore } from '@capacitor-firebase/firestore';
import { NetworkStatusService } from 'common/networkstatus';
import { currentPositionOf } from 'model';
import type {
  Bite,
  CreateAndUploadImageCallbackParams,
  GooglePlace,
  Geopoint,
  PublicUser,
  UploadParams,
} from 'model';
import {
  BiteTribeApiService,
  loadVisibleProfile,
  ProfileApiService,
  type LocalImageFile,
} from 'bite-tribe/api';
import { AnalyticsEvent, AnalyticsService } from 'ta-firestore';
import { resourceFailed, resourceValue } from 'utils';
import { withGooglePlaceDistance } from './utils/with-google-place-distance';
import { mergeNearbyRestaurants } from './utils/merge-nearby-restaurants';

/** The same 15 km the Bite-derived nearby list uses (#2308). */
const NEARBY_RESTAURANT_RADIUS_IN_M = 15_000;
import { toUploadErrorCode } from './utils/to-upload-error-code';

const MIN_GOOGLE_PLACE_SEARCH_TEXT_LENGTH = 2;

/**
 * How long an upload may report nothing at all before this device stops
 * claiming the photo is still on its way.
 *
 * A transfer that loses connectivity mid-flight neither completes nor errors:
 * the Storage SDK keeps retrying silently for its own (ten minute) window, so
 * the error branch below never runs and the Bite sits on `pending` with no
 * failure to act on. That is the offline case from GitHub issue #1229. Every
 * progress event restarts this clock, so a slow-but-moving upload is never cut
 * short and only a transfer that has genuinely stopped is declared failed.
 */
export const STALLED_UPLOAD_TIMEOUT_MS = 30 * 1000;

/**
 * Analytics code for an upload that stopped reporting instead of failing, so
 * stalls stay distinguishable from the Storage error codes `toUploadErrorCode`
 * produces.
 */
const STALLED_UPLOAD_ERROR_CODE = 'stalled';

/** What the Bite form sends to have a description written (issue #2030). */
export interface DescriptionRequest {
  dishName: string;
  restaurantName?: string;
  latitude?: number;
  longitude?: number;
  /** A photo not uploaded yet, as a shrunk JPEG data URL. */
  image?: string;
  /** The download URL of an uploaded photo, when editing. */
  imageUrl?: string;
  language: string;
}

/** What `generateBiteDescription` answers. */
/**
 * The Bite form's check of its text before it saves (issue #1610).
 * `unchecked` is no answer - offline, slow or failed - and the save goes ahead:
 * the Bite has to save offline, and `moderateBiteOnWrite` judges it on the
 * server either way.
 */
export type BiteContentCheck = 'allowed' | 'refused' | 'unchecked';

/** How long the form waits for the check before it saves anyway. */
export const BITE_CONTENT_CHECK_TIMEOUT_MS = 8000;

export type DescriptionResult =
  | { status: 'ok'; description: string }
  | { status: 'limit' }
  | { status: 'unavailable' };

@Injectable({ providedIn: 'root' })
export class BiteDataAccessService {
  private readonly storeService = inject(BiteTribeStoreService);
  private readonly networkStatusService = inject(NetworkStatusService);

  private readonly api = inject(BiteTribeApiService);
  private readonly profileApi = inject(ProfileApiService);
  private readonly analytics = inject(AnalyticsService);

  biteLoader: ResourceLoader<Bite | undefined, { biteId: string | undefined }> =
    async ({ params }) => {
      const biteId = params.biteId;
      if (biteId) {
        const res = await FirebaseFirestore.getDocument({
          reference: `bites/${biteId}`,
        });
        return {
          ...res.snapshot.data,
          id: res.snapshot.id,
        } as Bite;
      }

      return undefined;
    };

  bite = resource({
    params: () => ({
      biteId: this.storeService.biteIdFromUrl(),
    }),
    loader: this.biteLoader.bind(this),
  });

  /**
   * The Bite being edited, or nothing. Never read off the resource directly:
   * `value()` throws once the read has failed, which would take the whole page
   * binding down with it. See GitHub issue #1232.
   */
  biteValue = resourceValue(this.bite);

  /** True once the Bite read failed, so the page can say so. */
  biteLoadFailed = resourceFailed(this.bite);

  /**
   * The position read from the edited Bite's photo when it was posted, which
   * only its author can read (GitHub issue #1290). The photo itself was
   * re-encoded without its EXIF, so this is the only way to offer it again.
   */
  private readonly photoPositionResource = resource({
    params: () => ({
      biteId: this.storeService.biteIdFromUrl(),
      uid: this.storeService.user()?.uid,
    }),
    loader: ({ params }) =>
      params.biteId && params.uid
        ? this.api.loadBitePhotoPosition(params.biteId)
        : Promise.resolve(undefined),
  });

  storedPhotoPosition = resourceValue(this.photoPositionResource);

  currency = toSignal(this.storeService.currencyFromSettings$);
  favCurrencies = toSignal(this.storeService.favCurrenciesFromSettings$);
  private readonly bucketlists = toSignal(this.storeService.bucketlists$, {
    initialValue: [],
  });
  position = toSignal(this.storeService.position$);
  cachedBite = toSignal(this.storeService.cachedBite$);
  private readonly nearbyRestaurantsFromBites = toSignal(
    this.storeService.nearbyRestaurants$,
  );

  /**
   * The guest's position rounded to about a kilometre, so GPS jitter does not
   * read the restaurants again (GitHub issue #2308).
   */
  private readonly nearbyCenter = computed(
    () => {
      const position = this.position();

      return position
        ? {
            latitude: Math.round(position.latitude * 100) / 100,
            longitude: Math.round(position.longitude * 100) / 100,
          }
        : undefined;
    },
    {
      equal: (a, b) =>
        a?.latitude === b?.latitude && a?.longitude === b?.longitude,
    },
  );

  /**
   * Stored restaurants near the guest, with or without Bites (#2308). A failed
   * read leaves the Bite-derived list as it was.
   */
  private readonly restaurantsNear = resource({
    params: () => this.nearbyCenter(),
    loader: ({ params }) =>
      this.api
        .loadRestaurantsNear(params, NEARBY_RESTAURANT_RADIUS_IN_M)
        .catch(() => []),
  });

  /** Bumped by {@link refreshMobileVendorsNear} to read the vendors again. */
  private readonly vendorsRead = signal(0);

  /**
   * Mobile vendors standing near the guest now, at their current position
   * (#2344). A failed read offers none.
   *
   * Unlike the stored restaurants, a vendor moves, so the read is not kept for
   * the session: Create Bite asks for a new one each time it opens (#2478).
   * A new read offers no vendor until it answers, rather than the old answer.
   */
  private readonly vendorsNear = resource({
    params: () => {
      const center = this.nearbyCenter();

      return center ? { center, read: this.vendorsRead() } : undefined;
    },
    loader: ({ params }) =>
      this.api
        .loadMobileVendorsNear(params.center, NEARBY_RESTAURANT_RADIUS_IN_M)
        .catch(() => []),
  });

  /**
   * What Create Bite offers by name: the restaurants of nearby Bites, the
   * stored restaurants near the guest that have none yet (#2308), and the
   * mobile vendors where they stand now (#2344).
   */
  nearbyRestaurants = computed(() =>
    mergeNearbyRestaurants(
      this.nearbyRestaurantsFromBites() ?? [],
      this.restaurantsNear.hasValue()
        ? (this.restaurantsNear.value() ?? [])
        : [],
      this.position(),
      this.vendorsNear.hasValue() ? (this.vendorsNear.value() ?? []) : [],
    ),
  );
  tagSuggestionsForEditingBite = toSignal(
    this.storeService.tagSuggestionsForEditingBite$,
  );

  /**
   * Reads the mobile vendors near the guest again, so Create Bite offers each
   * where it stands now and none that has moved off or gone unknown since the
   * last read (#2478). The stored restaurants are not read again: they do not
   * move, and GPS jitter alone must not read them (#2308).
   */
  refreshMobileVendorsNear(): void {
    this.vendorsRead.update((read) => read + 1);
  }

  /**
   * The Bite as it may be posted: its link to a mobile vendor dropped when the
   * vendor's position is unknown by now (#2478). Create Bite offered the vendor
   * where it stood when the list was read; the owner may have cleared it, or it
   * gone stale, before the guest posts. The Bite keeps its name and position
   * and goes up unlinked, which Guest Bites lets the owner link later (#2345).
   *
   * A link to a fixed restaurant is kept. When the vendor cannot be read, the
   * link is dropped only if it named a vendor offered now, so a Bite at a fixed
   * restaurant posted offline keeps its link.
   */
  async withVendorLinkChecked<T extends Partial<Bite>>(
    bite: T,
    now: number = Date.now(),
  ): Promise<T> {
    const restaurantId = bite.restaurantId;

    if (!restaurantId) {
      return bite;
    }

    const restaurant = await this.api
      .loadRestaurant(restaurantId)
      .catch(() => null);
    const unknownVendor =
      restaurant === null
        ? (this.vendorsNear.hasValue() ? this.vendorsNear.value() : []).some(
            (vendor) => vendor.id === restaurantId,
          )
        : !!restaurant?.mobile && !currentPositionOf(restaurant, now);

    return unknownVendor ? { ...bite, restaurantId: '' } : bite;
  }

  private readonly myProfile = toSignal(this.storeService.publicUser$);

  private readonly blockedUserIds = toSignal(
    this.storeService.blockedUserIds$,
    { initialValue: [] as string[] },
  );

  private readonly followingResource = resource<
    PublicUser[],
    string | undefined
  >({
    // The signed-in account, not the store's profile: the profile arrives
    // after sign-in and can be missing, which left the picker telling a
    // creator who follows people to go and follow some.
    params: () => this.storeService.user()?.uid,
    loader: ({ params }) =>
      params
        ? this.profileApi.fetchFollowingWithDetails(params)
        : Promise.resolve([]),
  });

  private readonly following = resourceValue(
    this.followingResource,
    [] as PublicUser[],
  );

  /**
   * Who the creator may tag as somebody they ate with (GitHub issue #1917):
   * the accounts they follow, minus private profiles and accounts they
   * blocked. An account that blocked the creator cannot be seen from here;
   * `validateBiteTaggedUsersOnWrite` drops it after the write.
   */
  readonly taggableUsers = computed((): PublicUser[] => {
    const blocked = new Set(this.blockedUserIds());
    const me = this.storeService.user()?.uid;

    return this.following().filter(
      (user) =>
        user.public === true &&
        !!user.displayName &&
        user.userId !== me &&
        !blocked.has(user.userId),
    );
  });

  private readonly taggedUsersResource = resource<
    PublicUser[],
    string[] | undefined
  >({
    params: () => {
      const ids = this.biteValue()?.taggedUserIds;

      return ids?.length ? ids : undefined;
    },
    loader: async ({ params }) => {
      const profiles = await Promise.all(
        (params ?? []).map((userId) =>
          loadVisibleProfile(userId).catch(() => undefined),
        ),
      );

      return profiles.filter((user): user is PublicUser => !!user);
    },
  });

  /**
   * The profiles behind the edited Bite's tagged users, so a chip keeps its
   * name after the creator unfollowed that user. Private ones come back
   * nameless and are shown as such.
   */
  readonly taggedUsers = resourceValue(
    this.taggedUsersResource,
    [] as PublicUser[],
  );

  networkStatus = this.networkStatusService.status;

  readonly googlePlaceSearchText = signal('');

  private readonly googlePlacesResource = resource<GooglePlace[], string>({
    params: () => this.googlePlaceSearchText(),
    loader: async ({ params }) => {
      const searchText = params.trim();

      if (searchText.length < MIN_GOOGLE_PLACE_SEARCH_TEXT_LENGTH) {
        return [];
      }

      const position = this.position();
      const places = await this.api.searchPlaces(searchText, position);

      return withGooglePlaceDistance(places, position);
    },
    defaultValue: [],
  });

  // A Places lookup rejects on a network drop or an App Check refusal, and the
  // page binds this straight through, so it is read guarded and falls back to
  // no suggestions rather than throwing. See GitHub issue #1232.
  googlePlaces = resourceValue(this.googlePlacesResource, [] as GooglePlace[]);
  googlePlacesLoading = this.googlePlacesResource.isLoading;

  /**
   * Position to load nearby Google places for. Left `undefined` until a caller
   * explicitly requests nearby suggestions (e.g. the restaurant selector opens
   * without any local restaurants), so the Google callable is only hit on demand.
   */
  readonly nearbyGooglePlacesPosition = signal<Geopoint | undefined>(undefined);

  private readonly nearbyGooglePlacesResource = resource<
    GooglePlace[],
    Geopoint | undefined
  >({
    params: () => this.nearbyGooglePlacesPosition(),
    loader: async ({ params }) => {
      if (!params) {
        return [];
      }

      const places = await this.api.searchNearbyPlaces(params);

      return withGooglePlaceDistance(places, params);
    },
    defaultValue: [],
  });

  nearbyGooglePlaces = resourceValue(
    this.nearbyGooglePlacesResource,
    [] as GooglePlace[],
  );
  nearbyGooglePlacesLoading = this.nearbyGooglePlacesResource.isLoading;

  readonly uploadProgress = signal<{
    biteId: string;
    progress: UploadParams;
  } | null>(null);

  /** Stall watchdogs for the uploads this device currently has in flight. */
  private readonly stalledUploadTimers = new Map<
    string,
    ReturnType<typeof setTimeout>
  >();

  /**
   * The Bites this device is currently uploading a photo for, so a second
   * attempt cannot start alongside the first and put two objects in Storage for
   * the same Bite.
   */
  private readonly uploadsInFlight = new Set<string>();

  /**
   * Whether the signed-in user has posted any Bite, or `undefined` when that
   * cannot be told: signed out, or the read failed.
   *
   * The aggregate on their profile answers when it counts a Bite. Otherwise
   * Firestore is asked for a single one, because neither the store nor the
   * aggregate can say "none": the store holds the user's own Bites only after
   * My Bites or My Profile loaded them (and another profile's Bites after
   * that one is opened), and an account the aggregate was never written for
   * has no `biteCount` at all.
   */
  async hasOwnBites(): Promise<boolean | undefined> {
    const biteCount = this.myProfile()?.biteCount;

    if (typeof biteCount === 'number' && biteCount > 0) {
      return true;
    }

    const uid = this.storeService.user()?.uid;

    if (!uid) {
      return undefined;
    }

    try {
      return await this.api.hasBitesByUser(uid);
    } catch {
      return undefined;
    }
  }

  /**
   * @param photoPosition The position read from the photo, stored apart from
   *   the Bite where only its author can read it (GitHub issue #1290). Never
   *   part of `bite`, which every member can read.
   */
  async submitNewBite(bite: Bite, photoPosition?: Geopoint): Promise<void> {
    this.storeService.saveNewBite();

    const { image, ...biteDocWithoutImage } = bite;
    // Mark the image as pending upload so viewers (and the poster) can see an
    // in-progress state instead of an empty card. The backend Cloud Function
    // setBiteImagePathOnUpload flips this to 'uploaded' once the upload finalizes.
    const biteDocToSave = image
      ? { ...biteDocWithoutImage, imageStatus: 'pending' as const }
      : biteDocWithoutImage;
    const savedBite = await this.api.saveNewBite(biteDocToSave);
    const newBite = { ...savedBite, image };
    this.storeService.createdNewBite(newBite);

    if (photoPosition) {
      void this.api.saveBitePhotoPosition(newBite.id, photoPosition);
    }

    if (image) {
      // Fire-and-forget: the Cloud Function setBiteImagePathOnUpload
      // will update the Firestore document with the download URL once complete.
      void this.api.uploadImage(
        { ...bite, id: newBite.id },
        this.handleUploadProgress(newBite),
      );
    }
  }

  /**
   * Finds the photo this device kept for a Bite, so a retry can tell the two
   * flows apart: re-send that copy, or ask the user to pick a photo because the
   * copy is gone (an older Bite, or one posted from another device).
   *
   * A Bite whose photo the image check refused has nothing to re-send: its
   * local copy is the refused photo itself, so the creator always picks a
   * different one (GitHub issue #2139).
   */
  async findLocalImageForBite(bite: Bite): Promise<LocalImageFile | undefined> {
    if (bite.imageStatus === 'refused') {
      return undefined;
    }

    return this.api.findLocalBiteImage(bite.id);
  }

  /**
   * Re-uploads a Bite's photo from a file on this device.
   *
   * The document goes back to `pending` first, so every viewer sees the retry
   * rather than a card that silently changes its mind later. See GitHub issue
   * #1168.
   */
  async retryImageUpload(bite: Bite, fileUri: string): Promise<void> {
    // Claimed synchronously: the first `await` below is enough of a gap for a
    // double tap to start a second transfer for the same Bite.
    if (this.uploadsInFlight.has(bite.id)) {
      return;
    }
    this.uploadsInFlight.add(bite.id);

    // Started, not awaited. Firestore applies the write to the local cache at
    // once - which is what puts the card back into the uploading state - but
    // only settles the promise when the server acknowledges it, so offline this
    // await never returned and the transfer below, along with the stall
    // watchdog `handleUploadProgress` arms, never started at all. That is why a
    // retry taken while disconnected spun forever while the first attempt timed
    // out normally. See GitHub issue #1390. `setBiteImageStatus` handles its own
    // errors, so nothing is left unhandled by letting it finish on its own.
    void this.api.setBiteImageStatus(bite.id, 'pending');
    this.storeService.savedNewBite({ ...bite, imageStatus: 'pending' });

    this.analytics.logEvent(AnalyticsEvent.BiteImageUploadRetried);

    const pendingBite = { ...bite, imageStatus: 'pending' as const };

    try {
      await this.api.uploadBiteImageFromLocalFile(
        bite.id,
        fileUri,
        this.handleUploadProgress(pendingBite),
      );
    } catch (error) {
      // A file that cannot be read (deleted, or a picked image the app can no
      // longer open) never reaches the upload callback, so the failure has to be
      // recorded here or the Bite would stay pending until the watchdog fires.
      this.failImageUpload(pendingBite, toUploadErrorCode(error));
    }
  }

  /**
   * Shared by the first upload and every retry: reports progress, and records a
   * terminal `failed` on the document because only the storage finalize trigger
   * clears `pending` and it never runs for an upload that errored.
   *
   * Creating the handler also starts the stall watchdog, so no caller can start
   * a transfer that has no way out of `pending`.
   */
  private handleUploadProgress(
    bite: Bite,
  ): (p: CreateAndUploadImageCallbackParams) => void {
    this.uploadsInFlight.add(bite.id);
    this.restartStalledUploadTimer(bite);

    return (p: CreateAndUploadImageCallbackParams): void => {
      const uploadError = p.uploadParams?.err;
      const isInProgress = p.uploadParams?.evt?.completed === false;
      const finishedUpload = p.uploadParams?.evt?.completed === true;

      if (uploadError) {
        this.failImageUpload(bite, toUploadErrorCode(uploadError));
      } else if (isInProgress && p.uploadParams) {
        this.restartStalledUploadTimer(bite);
        this.uploadProgress.set({
          biteId: bite.id,
          progress: p.uploadParams,
        });
      } else if (finishedUpload) {
        this.endUpload(bite.id);
        this.analytics.logEvent(AnalyticsEvent.BiteImageUploaded);
        this.uploadProgress.set(null);
      }
    };
  }

  /**
   * Gives the transfer a fresh {@link STALLED_UPLOAD_TIMEOUT_MS} to report
   * something before it counts as abandoned.
   */
  private restartStalledUploadTimer(bite: Bite): void {
    this.clearStalledUploadTimer(bite.id);

    this.stalledUploadTimers.set(
      bite.id,
      setTimeout(
        () => this.failImageUpload(bite, STALLED_UPLOAD_ERROR_CODE),
        STALLED_UPLOAD_TIMEOUT_MS,
      ),
    );
  }

  private clearStalledUploadTimer(biteId: string): void {
    const timer = this.stalledUploadTimers.get(biteId);

    if (timer) {
      clearTimeout(timer);
      this.stalledUploadTimers.delete(biteId);
    }
  }

  private endUpload(biteId: string): void {
    this.clearStalledUploadTimer(biteId);
    this.uploadsInFlight.delete(biteId);
  }

  /**
   * Records the terminal `failed` state everywhere it is read: on the document
   * for other devices and later sessions, and in the store so the card in front
   * of the user stops saying "uploading" right away.
   *
   * Offline the document write is queued by Firestore and applies to the local
   * cache immediately, which is what makes the failed state visible while the
   * device that posted the Bite is still disconnected.
   *
   * Only an upload this device is still tracking can fail, so an attempt that
   * has already reached a terminal state cannot be written off a second time by
   * a late error.
   */
  private failImageUpload(bite: Bite, code: string): void {
    if (!this.uploadsInFlight.has(bite.id)) {
      return;
    }

    this.endUpload(bite.id);

    this.analytics.logEvent(AnalyticsEvent.BiteImageUploadFailed, { code });
    void this.api.setBiteImageStatus(bite.id, 'failed');
    this.storeService.savedNewBite({ ...bite, imageStatus: 'failed' });
    this.uploadProgress.set(null);
  }

  /**
   * @param photoPosition `undefined` leaves the stored photo position alone,
   *   because the photo did not change. `null` removes it, because the new
   *   photo has none. See GitHub issue #1290.
   */
  async submitEditedBite(
    bite: Bite,
    photoPosition?: Geopoint | null,
  ): Promise<void> {
    this.storeService.saveEditedBite(bite);

    if (photoPosition !== undefined && bite.id) {
      void this.api.saveBitePhotoPosition(bite.id, photoPosition);
    }
  }

  /**
   * Ticks `biteId` off as tried out in each of the user's bucket lists that
   * holds it (GitHub issue #2018): posting a Bite copied from it means the
   * dish was eaten. A list where it is already ticked keeps its original
   * date, and is not counted again towards completing the list.
   */
  markTriedOutInBucketlists(biteId: string): void {
    for (const list of this.bucketlists() ?? []) {
      const listed = list.biteIds?.includes(biteId);
      const ticked = list.triedOutBites?.some((bite) => bite.biteId === biteId);

      if (listed && !ticked) {
        this.storeService.setBiteTriedOutStatus({
          bucketlistId: list.id,
          biteId,
          checked: true,
        });
      }
    }
  }

  setEditingBite(bite: Partial<Bite>): void {
    this.storeService.setEditingBite(bite);
  }

  clearCachedBite(): void {
    this.storeService.clearCachedBite();
  }

  searchGooglePlaces(searchText: string): void {
    this.googlePlaceSearchText.set(searchText);
  }

  loadNearbyGooglePlaces(position: Geopoint): void {
    this.nearbyGooglePlacesPosition.set(position);
  }

  getCurrencyByPosition(position?: Geopoint): Promise<string | undefined> {
    return this.api.getCurrencyByPosition(position);
  }

  /**
   * Asks the backend whether the Bite's name, tags and description may be
   * published (issue #1610), so an online user hears a refusal on the form
   * with their text still in it. Offline it does not ask, and a call that does
   * not answer in {@link BITE_CONTENT_CHECK_TIMEOUT_MS} reads as `unchecked`.
   */
  async checkBiteContent(
    bite: Pick<Bite, 'id' | 'name' | 'tags' | 'description'>,
  ): Promise<BiteContentCheck> {
    if (this.networkStatus()?.connected === false) {
      return 'unchecked';
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<BiteContentCheck>((resolve) => {
      timer = setTimeout(
        () => resolve('unchecked'),
        BITE_CONTENT_CHECK_TIMEOUT_MS,
      );
    });
    const call = FirebaseFunctions.callByName<
      { biteId?: string; name: string; tags: string[]; description: string },
      { status: 'allowed' | 'refused' }
    >({
      name: 'checkBiteContent',
      data: {
        ...(bite.id ? { biteId: bite.id } : {}),
        name: bite.name ?? '',
        tags: bite.tags ?? [],
        description: bite.description ?? '',
      },
    })
      .then((result): BiteContentCheck =>
        result.data?.status === 'refused' ? 'refused' : 'allowed',
      )
      .catch((): BiteContentCheck => 'unchecked');

    try {
      return await Promise.race([call, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Asks the backend for a description of the dish (issue #2030). A call that
   * fails - offline, App Check, the function - reads as unavailable, so the
   * form never breaks over it.
   */
  async generateDescription(
    request: DescriptionRequest,
  ): Promise<DescriptionResult> {
    try {
      const result = await FirebaseFunctions.callByName<
        DescriptionRequest,
        DescriptionResult
      >({
        name: 'generateBiteDescription',
        data: request,
      });

      return result.data ?? { status: 'unavailable' };
    } catch {
      return { status: 'unavailable' };
    }
  }
}
