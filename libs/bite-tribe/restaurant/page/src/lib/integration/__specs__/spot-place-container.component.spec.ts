import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { NavController } from '@ionic/angular';
import { PlanDataAccessService } from 'bite-tribe/home-data-access';
import { BiteTribeStoreService } from 'bite-tribe/store';
import type { Bite, Bucketlist, Spot } from 'model';
import { PATH } from 'utils';
import { RestaurantService } from '../restaurant.service';
import { SpotPlaceContainer } from '../spot-place-container.component';

const spot = {
  placeId: 'g-1',
  name: 'Wengihaus',
  address: 'Gerberngasse 9, Solothurn',
  position: { latitude: 47.2, longitude: 7.5 },
} as Spot;
const list = { id: 'list-1', spots: [spot] } as unknown as Bucketlist;
const bite = { id: 'b', place: 'Wengihaus' } as Bite;

type Container = {
  spot: () => Spot | undefined;
  notFound: () => boolean;
  distance: () => string | undefined;
  bites: () => Bite[];
  bitesLoading: () => boolean;
  triedWith: () => string | undefined;
  createBite: () => void;
  navigate: () => void;
  removeSpot: () => void;
  ionViewDidEnter: () => void;
};

/** A plan's spot opened as its place (GitHub issue #2506). */
describe(SpotPlaceContainer.name, () => {
  const store = {
    bucketlists: signal<Bucketlist[]>([]),
    bucketlistsLoaded: signal(false),
  };
  const planData = {
    withBites: signal(true),
    list: signal<Bucketlist | null | undefined>(undefined),
    distanceTo: vi.fn(() => '30.12'),
    bitesAt: vi.fn(() => Promise.resolve([bite])),
    prepareBiteAt: vi.fn(),
    navigateTo: vi.fn(),
    removeSpot: vi.fn(),
    spotItems: signal<unknown[]>([]),
  };
  const navController = { navigateForward: vi.fn(), back: vi.fn() };
  let container: Container;

  const settle = async (): Promise<void> => {
    for (let round = 0; round < 3; round++) {
      TestBed.tick();
      await new Promise((resolve) => setTimeout(resolve));
    }
  };

  beforeEach(() => {
    store.bucketlists.set([]);
    store.bucketlistsLoaded.set(false);
    TestBed.overrideComponent(SpotPlaceContainer, {
      set: {
        template: '',
        imports: [],
        providers: [{ provide: PlanDataAccessService, useValue: planData }],
      },
    });
    TestBed.configureTestingModule({
      providers: [
        { provide: BiteTribeStoreService, useValue: store },
        { provide: RestaurantService, useValue: { userId: signal('me') } },
        { provide: NavController, useValue: navController },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({
                bucketlistId: 'list-1',
                placeId: 'g-1',
              }),
            },
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(SpotPlaceContainer);
    fixture.detectChanges();
    container = fixture.componentInstance as unknown as Container;
  });

  afterEach(() => vi.clearAllMocks());

  it('waits for the lists, then shows the spot and its Bites', async () => {
    expect(container.spot()).toBeUndefined();
    expect(container.notFound()).toBe(false);
    expect(container.distance()).toBeUndefined();

    store.bucketlists.set([list]);
    store.bucketlistsLoaded.set(true);
    await settle();

    expect(planData.withBites()).toBe(false);
    expect(planData.list()).toBe(list);
    expect(container.spot()).toBe(spot);
    expect(container.distance()).toBe('30.12');
    expect(container.bites()).toEqual([bite]);
    expect(container.bitesLoading()).toBe(false);
    expect(planData.bitesAt).toHaveBeenCalledWith(spot);
  });

  it('names the Bite that tried the spot (issue #2506)', async () => {
    store.bucketlists.set([list]);
    await settle();

    expect(container.triedWith()).toBeUndefined();

    planData.spotItems.set([
      {
        kind: 'spot',
        spot,
        tried: true,
        bite: { ...bite, name: 'Rösti' },
      },
    ]);

    expect(container.triedWith()).toBe('Rösti');
  });

  it('is not found once the lists hold no such spot', async () => {
    store.bucketlists.set([{ ...list, spots: [] }]);
    store.bucketlistsLoaded.set(true);
    await settle();

    expect(container.notFound()).toBe(true);
    expect(container.bitesLoading()).toBe(false);
    expect(container.bites()).toEqual([]);
  });

  it("runs the spot's actions", async () => {
    store.bucketlists.set([list]);
    await settle();

    container.createBite();
    container.navigate();
    container.removeSpot();

    expect(planData.prepareBiteAt).toHaveBeenCalledWith(spot);
    expect(navController.navigateForward).toHaveBeenCalledWith([PATH.NEW_BITE]);
    expect(planData.navigateTo).toHaveBeenCalledWith(spot);
    expect(planData.removeSpot).toHaveBeenCalledWith(spot);
    expect(navController.back).toHaveBeenCalled();
  });

  it('does nothing without its spot', () => {
    container.createBite();
    container.navigate();
    container.removeSpot();

    expect(planData.prepareBiteAt).not.toHaveBeenCalled();
    expect(planData.navigateTo).not.toHaveBeenCalled();
    expect(planData.removeSpot).not.toHaveBeenCalled();
  });

  it('reports the screen', () => {
    const setCurrentScreen = vi.spyOn(FirebaseAnalytics, 'setCurrentScreen');

    container.ionViewDidEnter();

    expect(setCurrentScreen).toHaveBeenCalledWith({ screenName: 'Spot' });
  });
});
