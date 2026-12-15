import { computed, inject, Injectable, resource, signal } from '@angular/core';
import { BiteTribeApiService } from 'bite-tribe/api';
import { BiteTribeStoreService } from 'bite-tribe/store';
import type { Bite, Bucketlist, Spot, TripDraft } from 'model';
import { ToastService } from 'toast';
import type { Bite, Bucketlist, Spot } from 'model';
import {
  bucketlistProgress,
  PATH,
  PlaceNavigationService,
  resourceValue,
  spotBites,
} from 'utils';
import { planItemsOf, triedSpotCount } from './plan-items';

/**
 * A plan's list (issue #2503): a Bucket List's spots and Bites in one list,
 * each marked tried or not.
 *
 * The list's Bites and the owner's own Bites are read here rather than through
 * the store's feeds, which follow their own pages: the owner's Bites are what
 * marks a spot tried, wherever the Bite was posted from. The page provides
 * this, points it at its list with `list`, and calls `refresh` when it is
 * entered, so a Bite posted from a spot shows it tried on the way back.
 */
@Injectable()
export class PlanDataAccessService {
  private readonly api = inject(BiteTribeApiService);
  private readonly store = inject(BiteTribeStoreService);
  private readonly placeNavigation = inject(PlaceNavigationService);
  private readonly toast = inject(ToastService);

  /** The plan's Bucket List; `undefined` while it is not known yet. */
  readonly list = signal<Bucketlist | null | undefined>(undefined);

  /**
   * Off on the Bucket List page, which lists its Bites itself and shows only
   * the spots from here, so they are not read twice.
   */
  readonly withBites = signal(true);

  private readonly position = this.store.position;

  /**
   * Keyed by the list's Bite ids, so adding or removing a spot, which hands
   * over a new list, does not read its Bites again.
   */
  private readonly listBitesResource = resource<Bite[], string>({
    params: () =>
      this.withBites() ? (this.list()?.biteIds ?? []).join(',') : '',
    loader: ({ params }) => {
      const list = this.list();
      return params && list
        ? this.api.bitesByBucketlist(list)
        : Promise.resolve([]);
    },
    defaultValue: [],
  });

  private readonly ownBitesResource = resource<Bite[], string | undefined>({
    params: () =>
      this.list()?.spots?.length ? this.store.user()?.uid : undefined,
    loader: ({ params }) => this.api.bitesByUser(params),
    defaultValue: [],
  });

  private readonly listBites = resourceValue(this.listBitesResource, []);
  private readonly ownBites = resourceValue(this.ownBitesResource, []);

  readonly items = computed(() =>
    planItemsOf(
      this.list(),
      this.listBites(),
      this.ownBites(),
      this.position(),
    ),
  );

  /** Only the spots, for the Bucket List page, which lists its Bites itself. */
  readonly spotItems = computed(() =>
    this.items().filter((item) => item.kind === 'spot'),
  );

  readonly triedSpots = computed(() => triedSpotCount(this.items()));

  /** The plan's progress, from 0 to 1, spots counted with the Bites. */
  readonly progress = computed(() =>
    bucketlistProgress(this.list(), this.triedSpots()),
  );

  /** Reads the Bites again, so a Bite posted meanwhile shows its spot tried. */
  refresh(): void {
    this.listBitesResource.reload();
    this.ownBitesResource.reload();
  }

  /**
   * Seeds Create Bite with the spot's place, so the form opens on it (issue
   * #2503). A spot linked to a known restaurant names it; one found on Google
   * keeps the Google place's position.
   */
  prepareBiteAt(spot: Spot): void {
    this.store.cacheBite({
      place: spot.name,
      position: spot.position,
      positionSource: spot.restaurantId ? 'restaurant' : 'google',
      restaurantId: spot.restaurantId ?? '',
    });
  }

  /** Directions to the spot, in the maps app. */
  navigateTo(spot: Spot): void {
    void this.placeNavigation.open(spot);
  }

  /** The distance shown with a spot, as its list row reads it. */
  distanceTo(spot: Spot): string | undefined {
    return this.items().find(
      (item) => item.kind === 'spot' && item.spot.placeId === spot.placeId,
    )?.distance;
  }

  /**
   * The Bites recorded at a spot, by the rule a spot shares with a restaurant:
   * the ones around its position that name it (issue #2506).
   */
  async bitesAt(spot: Spot): Promise<Bite[]> {
    const nearby = await this.api.bitesByPosition({
      coords: spot.position,
    } as GeolocationPosition);

    return spotBites(nearby, spot);
  }

  /**
   * Where a spot opens (issue #2506): a spot picked from BiteTribe's own
   * restaurants opens that restaurant's page; one found on Google opens the
   * page of the place it most likely is, under the plan's list. Nothing for
   * the latter while the list is not known.
   */
  spotPagePath(spot: Spot): string[] | undefined {
    if (spot.restaurantId) {
      return [PATH.RESTAURANT, spot.restaurantId];
    }

    const id = this.list()?.id;
    return id ? [PATH.MY_BUCKETLISTS, id, PATH.SPOT, spot.placeId] : undefined;
  }

  /**
   * Removing acts on one tap, so it is confirmed with a toast whose Undo puts
   * the same spot back, with the date it was first added.
   */
  removeSpot(spot: Spot): void {
    const id = this.list()?.id;

    if (!id) {
      return;
    }

    this.store.removeSpotFromBucketlist(id, spot.placeId);
    void this.toast.present({
      messageKey: 'spot-removed',
      outcome: 'success',
      action: {
        labelKey: 'undo',
        handler: (): void => this.store.addSpotToBucketlist(id, spot),
      },
    });
  }

  /**
   * The owner's trips that plan from the list (issue #2506), in the order of
   * My Trips. One list may plan several trips. Read by {@link loadTrips}.
   */
  readonly linkedTrips = computed(() => {
    const id = this.list()?.id;
    return id
      ? this.store.sortedTrips().filter((trip) => trip.bucketlistId === id)
      : [];
  });

  loadTrips(): void {
    this.store.loadMyTrips();
  }

  /** A new trip with the list as its plan, opened once it is saved. */
  planTrip(draft: TripDraft): void {
    const id = this.list()?.id;

    if (id) {
      this.store.createTrip(draft, { bucketlistId: id, open: true });
    }
  }
}
