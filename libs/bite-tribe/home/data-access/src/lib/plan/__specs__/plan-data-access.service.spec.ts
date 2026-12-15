import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BiteTribeApiService } from 'bite-tribe/api';
import { BiteTribeStoreService } from 'bite-tribe/store';
import { ToastService } from 'toast';
import type { Bite, Bucketlist, Spot } from 'model';
import { PlaceNavigationService } from 'utils';
import { PlanDataAccessService } from '../plan-data-access.service';

const spot = {
  placeId: 'g-1',
  name: 'Jay Fai',
  address: 'Maha Chai Rd, Bangkok',
  position: { latitude: 13.7524, longitude: 100.5044 },
  addedAt: '',
  addedAtTimestamp: 1,
} as Spot;
const known = { ...spot, placeId: 'restaurant:r-1', restaurantId: 'r-1' };
const listBite = { id: 'b-1', name: 'Pad thai' } as Bite;
const ownBite = {
  id: 'own',
  place: 'Jay Fai',
  position: spot.position,
} as Bite;
const list = {
  id: 'list-1',
  biteIds: ['b-1'],
  spots: [spot],
} as unknown as Bucketlist;

describe(PlanDataAccessService.name, () => {
  let api: {
    bitesByBucketlist: ReturnType<typeof vi.fn>;
    bitesByUser: ReturnType<typeof vi.fn>;
    bitesByPosition: ReturnType<typeof vi.fn>;
  };
  let store: {
    position: ReturnType<typeof signal>;
    user: ReturnType<typeof signal>;
    cacheBite: ReturnType<typeof vi.fn>;
    removeSpotFromBucketlist: ReturnType<typeof vi.fn>;
    sortedTrips: ReturnType<typeof signal>;
    loadMyTrips: ReturnType<typeof vi.fn>;
    createTrip: ReturnType<typeof vi.fn>;
    addSpotToBucketlist: ReturnType<typeof vi.fn>;
  };
  const toast = { present: vi.fn().mockResolvedValue(undefined) };
  let service: PlanDataAccessService;
  const placeNavigation = { open: vi.fn() };

  const settle = async (): Promise<void> => {
    for (let round = 0; round < 4; round++) {
      TestBed.tick();
      await new Promise((resolve) => setTimeout(resolve));
    }
  };

  beforeEach(() => {
    api = {
      bitesByBucketlist: vi.fn().mockResolvedValue([listBite]),
      bitesByUser: vi.fn().mockResolvedValue([ownBite]),
      bitesByPosition: vi
        .fn()
        .mockResolvedValue([ownBite, { ...ownBite, id: 'x', place: 'Other' }]),
    };
    store = {
      position: signal(undefined),
      user: signal({ uid: 'me' }),
      cacheBite: vi.fn(),
      removeSpotFromBucketlist: vi.fn(),
      sortedTrips: signal([
        { id: 'trip-a', bucketlistId: 'list-1', title: 'Bukhara 2025' },
        { id: 'trip-b', title: 'Japan' },
        { id: 'trip-c', bucketlistId: 'list-1', title: 'Bukhara 2027' },
      ]),
      loadMyTrips: vi.fn(),
      createTrip: vi.fn(),
      addSpotToBucketlist: vi.fn(),
    };
    toast.present.mockClear();
    TestBed.configureTestingModule({
      providers: [
        PlanDataAccessService,
        { provide: BiteTribeApiService, useValue: api },
        { provide: BiteTribeStoreService, useValue: store },
        { provide: PlaceNavigationService, useValue: placeNavigation },
        { provide: ToastService, useValue: toast },
      ],
    });
    service = TestBed.inject(PlanDataAccessService);
  });

  it('reads nothing before it knows its list', async () => {
    await settle();

    expect(service.items()).toEqual([]);
    expect(api.bitesByUser).not.toHaveBeenCalled();
    expect(service.progress()).toBe(0);
  });

  it("lists the spots and Bites, a spot tried by the owner's Bite there", async () => {
    service.list.set(list);
    await settle();

    expect(api.bitesByBucketlist).toHaveBeenCalledWith(list);
    expect(api.bitesByUser).toHaveBeenCalledWith('me');
    expect(service.items().map(({ key }) => key)).toEqual([
      'bite:b-1',
      'spot:g-1',
    ]);
    expect(service.spotItems()).toHaveLength(1);
    expect(service.triedSpots()).toBe(1);
    expect(service.progress()).toBe(0.5);
  });

  it('does not read the Bites again for a list that only gained a spot', async () => {
    service.list.set(list);
    await settle();
    service.list.set({ ...list, spots: [spot, known] });
    await settle();

    expect(api.bitesByBucketlist).toHaveBeenCalledTimes(1);
  });

  it('skips the reads a list without Bites or spots needs none of', async () => {
    service.list.set({ id: 'empty' } as Bucketlist);
    await settle();

    expect(api.bitesByBucketlist).not.toHaveBeenCalled();
    expect(api.bitesByUser).not.toHaveBeenCalled();
  });

  it("leaves the list's Bites to a page that reads them itself", async () => {
    service.withBites.set(false);
    service.list.set(list);
    await settle();

    expect(api.bitesByBucketlist).not.toHaveBeenCalled();
    expect(service.spotItems()).toHaveLength(1);
  });

  it('reads both again on refresh', async () => {
    service.list.set(list);
    await settle();
    service.refresh();
    await settle();

    expect(api.bitesByBucketlist).toHaveBeenCalledTimes(2);
    expect(api.bitesByUser).toHaveBeenCalledTimes(2);
  });

  it('seeds Create Bite with a Google spot', () => {
    service.prepareBiteAt(spot);

    expect(store.cacheBite).toHaveBeenCalledWith({
      place: 'Jay Fai',
      position: spot.position,
      positionSource: 'google',
      restaurantId: '',
    });
  });

  it('seeds Create Bite with the restaurant of a known spot', () => {
    service.prepareBiteAt(known);

    expect(store.cacheBite).toHaveBeenCalledWith(
      expect.objectContaining({
        positionSource: 'restaurant',
        restaurantId: 'r-1',
      }),
    );
  });

  it('navigates to a spot and reads its distance', async () => {
    store.position.set({ latitude: 13.75, longitude: 100.5 });
    service.list.set(list);
    await settle();

    service.navigateTo(spot);

    expect(placeNavigation.open).toHaveBeenCalledWith(spot);
    expect(service.distanceTo(spot)).toBeDefined();
    expect(service.distanceTo(known)).toBeUndefined();
  });

  it('removes a spot from its list, and nothing without one', () => {
    service.removeSpot(spot);
    service.list.set(list);
    service.removeSpot(spot);

    expect(store.removeSpotFromBucketlist).toHaveBeenCalledTimes(1);
    expect(store.removeSpotFromBucketlist).toHaveBeenCalledWith(
      'list-1',
      'g-1',
    );
  });

  /** See GitHub issue #2506. */
  it('reads the Bites at a spot: around it, naming it', async () => {
    await expect(service.bitesAt(spot)).resolves.toEqual([ownBite]);
    expect(api.bitesByPosition).toHaveBeenCalledWith({
      coords: spot.position,
    });
  });

  /** See GitHub issue #2506. */
  it("opens a spot under its plan's list, and nowhere without one", () => {
    expect(service.spotPagePath(spot)).toBeUndefined();

    service.list.set(list);

    expect(service.spotPagePath(spot)).toEqual([
      'my-bucketlists',
      'list-1',
      'spot',
      'g-1',
    ]);
  });

  /** See GitHub issue #2506. */
  it("opens a spot that is a BiteTribe restaurant as the restaurant's page, under its list", () => {
    expect(service.spotPagePath(known)).toBeUndefined();

    service.list.set(list);

    expect(service.spotPagePath(known)).toEqual([
      'my-bucketlists',
      'list-1',
      'restaurant',
      'r-1',
    ]);
  });

  /** See GitHub issue #2506. */
  describe('trips', () => {
    const draft = { title: 'Bukhara', startDate: '2027-05-01' };

    it('lists no trips and plans none before it knows its list', () => {
      service.planTrip(draft);

      expect(service.linkedTrips()).toEqual([]);
      expect(store.createTrip).not.toHaveBeenCalled();
    });

    it("lists every trip planning from the list, and loads the owner's trips", () => {
      service.list.set({ id: 'list-1' } as Bucketlist);
      service.loadTrips();

      expect(service.linkedTrips().map((trip) => trip.id)).toEqual([
        'trip-a',
        'trip-c',
      ]);
      expect(store.loadMyTrips).toHaveBeenCalled();
    });

    it('plans a trip with the list as its plan, and opens it', () => {
      service.list.set({ id: 'list-1' } as Bucketlist);
      service.planTrip(draft);

      expect(store.createTrip).toHaveBeenCalledWith(draft, {
        bucketlistId: 'list-1',
        open: true,
      });
    });
  });

  it('offers to put a removed spot back', () => {
    service.list.set(list);
    service.removeSpot(spot);

    const [request] = toast.present.mock.calls[0];
    expect(request).toMatchObject({
      messageKey: 'spot-removed',
      action: { labelKey: 'undo' },
    });
    request.action.handler();
    expect(store.addSpotToBucketlist).toHaveBeenCalledWith('list-1', spot);
  });
});
