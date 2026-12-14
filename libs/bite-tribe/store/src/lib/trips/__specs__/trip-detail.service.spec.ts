import { signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BiteTribeStoreService } from '../../bite-tribe-store.service';
import { BehaviorSubject } from 'rxjs';
import type { Bite, Bucketlist, Trip } from 'model';
import { TripDetailService } from '../trip-detail.service';
import type { Mock } from 'vitest';

const trip: Trip = {
  id: 'trip-1',
  userId: 'owner',
  title: 'Asia',
  startDate: '2026-12-01',
};
const bites = [{ id: 'bite-1' } as Bite];

describe(TripDetailService.name, () => {
  let loaded: WritableSignal<boolean>;
  let trip$: BehaviorSubject<Trip | undefined>;
  let bites$: BehaviorSubject<Bite[] | undefined>;
  let store: {
    tripsLoaded: WritableSignal<boolean>;
    tripById$: Mock;
    tripBites$: Mock;
    loadMyTrips: Mock;
    loadTripBites: Mock;
    bucketlistsLoaded: WritableSignal<boolean>;
    bucketlists: WritableSignal<Bucketlist[]>;
    sortedBucketlists: WritableSignal<Bucketlist[]>;
    createTripPlan: Mock;
    setTripPlan: Mock;
  };
  let service: TripDetailService;

  beforeEach(() => {
    loaded = signal(false);
    trip$ = new BehaviorSubject<Trip | undefined>(undefined);
    bites$ = new BehaviorSubject<Bite[] | undefined>(undefined);
    store = {
      tripsLoaded: loaded,
      tripById$: vi.fn(() => trip$),
      tripBites$: vi.fn(() => bites$),
      loadMyTrips: vi.fn(),
      loadTripBites: vi.fn(),
      bucketlistsLoaded: signal(false),
      bucketlists: signal([]),
      sortedBucketlists: signal([]),
      createTripPlan: vi.fn(),
      setTripPlan: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        TripDetailService,
        { provide: BiteTribeStoreService, useValue: store },
      ],
    });
    service = TestBed.inject(TripDetailService);
  });

  it('reads the trips first when they are not loaded yet', () => {
    service.enter('trip-1');
    TestBed.tick();

    expect(store.loadMyTrips).toHaveBeenCalledTimes(1);
    expect(store.tripById$).toHaveBeenCalledWith('trip-1');
    expect(service.isLoading()).toBe(true);
    expect(service.notFound()).toBe(false);
  });

  it('reads the Bites once the trip is known', () => {
    service.enter('trip-1');
    loaded.set(true);
    trip$.next(trip);
    TestBed.tick();

    expect(store.loadTripBites).toHaveBeenCalledWith(trip);
  });

  it('shows the Bites once they are read', () => {
    service.enter('trip-1');
    loaded.set(true);
    trip$.next(trip);
    bites$.next(bites);
    TestBed.tick();

    expect(service.bites()).toBe(bites);
    expect(service.isLoading()).toBe(false);
  });

  it('reads the Bites again on a visit, even when they are cached', () => {
    loaded.set(true);
    trip$.next(trip);
    bites$.next(bites);

    service.enter('trip-1');
    TestBed.tick();

    expect(store.loadMyTrips).not.toHaveBeenCalled();
    expect(store.loadTripBites).toHaveBeenCalledTimes(1);
    expect(store.loadTripBites).toHaveBeenCalledWith(trip);
  });

  it('reads the Bites only once per visit', () => {
    loaded.set(true);
    trip$.next(trip);

    service.enter('trip-1');
    TestBed.tick();
    bites$.next(bites);
    TestBed.tick();

    expect(store.loadTripBites).toHaveBeenCalledTimes(1);
  });

  it('reads the Bites again on pull to refresh', () => {
    loaded.set(true);
    trip$.next(trip);
    bites$.next(bites);
    service.enter('trip-1');
    TestBed.tick();

    service.reload();

    expect(store.loadTripBites).toHaveBeenCalledTimes(2);
  });

  it('is not found when the loaded trips do not hold the id', () => {
    loaded.set(true);

    service.enter('someone-elses-trip');
    TestBed.tick();

    expect(service.notFound()).toBe(true);
    expect(service.isLoading()).toBe(false);
    expect(store.loadTripBites).not.toHaveBeenCalled();
  });

  it('does nothing on reload before the trip is known', () => {
    service.reload();

    expect(store.loadTripBites).not.toHaveBeenCalled();
  });

  describe('route stops (issue #2355)', () => {
    const at = (id: string, latitude?: number): Bite =>
      ({
        id,
        position:
          latitude === undefined ? undefined : { latitude, longitude: 100 },
      }) as unknown as Bite;

    it('runs oldest first and leaves out Bites without a position', () => {
      loaded.set(true);
      trip$.next(trip);
      // The query returns newest first.
      bites$.next([at('newest', 3), at('no-position'), at('oldest', 1)]);
      service.enter('trip-1');
      TestBed.tick();

      expect(service.stops().map(({ id }) => id)).toEqual(['oldest', 'newest']);
      expect(service.stopNumbers()).toEqual({ oldest: '1', newest: '2' });
      expect(service.hasRoute()).toBe(true);
    });

    it('has no route without a positioned Bite', () => {
      loaded.set(true);
      trip$.next(trip);
      bites$.next([at('no-position')]);
      service.enter('trip-1');
      TestBed.tick();

      expect(service.hasRoute()).toBe(false);
    });
  });

  describe('the plan (issue #2501)', () => {
    const list = {
      id: 'list-1',
      name: 'Asia',
      biteIds: [],
    } as unknown as Bucketlist;

    beforeEach(() => {
      service.enter('trip-1');
      TestBed.tick();
    });

    it('has none without a link', () => {
      trip$.next(trip);

      expect(service.plan()).toBeNull();
    });

    it('waits for the lists, then finds the linked one', () => {
      trip$.next({ ...trip, bucketlistId: 'list-1' });
      expect(service.plan()).toBeUndefined();

      store.bucketlists.set([list]);
      store.bucketlistsLoaded.set(true);
      expect(service.plan()).toBe(list);
    });

    it('reads a link to a deleted list as no plan', () => {
      trip$.next({ ...trip, bucketlistId: 'gone' });
      store.bucketlistsLoaded.set(true);

      expect(service.plan()).toBeNull();
    });

    it('creates, links and unlinks through the store', () => {
      service.createPlan();
      service.setPlan('list-1');
      expect(store.createTripPlan).not.toHaveBeenCalled();

      trip$.next(trip);
      service.createPlan();
      service.setPlan('list-1');
      expect(store.createTripPlan).toHaveBeenCalledWith(trip);
      expect(store.setTripPlan).toHaveBeenCalledWith(trip, 'list-1');

      trip$.next({ ...trip, bucketlistId: 'list-1' });
      service.setPlan('list-1');
      service.setPlan(undefined);
      expect(store.setTripPlan).toHaveBeenCalledTimes(2);
      expect(store.setTripPlan).toHaveBeenLastCalledWith(
        { ...trip, bucketlistId: 'list-1' },
        undefined,
      );
    });
  });
});
