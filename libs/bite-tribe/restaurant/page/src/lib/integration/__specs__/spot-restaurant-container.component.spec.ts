import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { NavController } from '@ionic/angular';
import { PlanDataAccessService } from 'bite-tribe/home-data-access';
import { BiteTribeStoreService } from 'bite-tribe/store';
import type { Bite, Bucketlist, Spot } from 'model';
import { PATH } from 'utils';
import { RestaurantService } from '../restaurant.service';
import { SpotRestaurantContainer } from '../spot-restaurant-container.component';

const spot = {
  placeId: 'restaurant:r-1',
  name: "Sam's",
  address: 'Solothurn',
  position: { latitude: 47.2, longitude: 7.5 },
  restaurantId: 'r-1',
} as Spot;
const list = {
  id: 'list-1',
  name: 'Solothurn',
  spots: [spot],
} as unknown as Bucketlist;

type Container = {
  list: () => Bucketlist | undefined;
  spot: () => Spot | undefined;
  triedWith: () => string | undefined;
  createBite: () => void;
  navigate: () => void;
  removeSpot: () => void;
  ionViewWillEnter: () => void;
};

/** A plan's spot that is a known restaurant (GitHub issue #2506). */
describe(SpotRestaurantContainer.name, () => {
  const store = { bucketlists: signal<Bucketlist[]>([]) };
  const planData = {
    withBites: signal(true),
    list: signal<Bucketlist | null | undefined>(undefined),
    spotItems: signal<unknown[]>([]),
    prepareBiteAt: vi.fn(),
    navigateTo: vi.fn(),
    removeSpot: vi.fn(),
    refresh: vi.fn(),
  };
  const navController = { navigateForward: vi.fn(), back: vi.fn() };
  let container: Container;

  beforeEach(() => {
    store.bucketlists.set([]);
    planData.spotItems.set([]);
    TestBed.overrideComponent(SpotRestaurantContainer, {
      set: {
        template: '',
        imports: [],
        providers: [{ provide: PlanDataAccessService, useValue: planData }],
      },
    });
    TestBed.configureTestingModule({
      providers: [
        { provide: BiteTribeStoreService, useValue: store },
        { provide: RestaurantService, useValue: {} },
        { provide: NavController, useValue: navController },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({
                bucketlistId: 'list-1',
                restaurantId: 'r-1',
              }),
            },
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(SpotRestaurantContainer);
    fixture.detectChanges();
    container = fixture.componentInstance as unknown as Container;
  });

  afterEach(() => vi.clearAllMocks());

  it("finds the restaurant's spot on its list, and points the plan at it", () => {
    expect(container.spot()).toBeUndefined();

    store.bucketlists.set([list]);
    TestBed.tick();

    expect(container.list()).toBe(list);
    expect(container.spot()).toBe(spot);
    expect(planData.withBites()).toBe(false);
    expect(planData.list()).toBe(list);
  });

  it('names the Bite that tried the spot', () => {
    store.bucketlists.set([list]);
    planData.spotItems.set([
      { kind: 'spot', spot, tried: true, bite: { name: 'Burger' } as Bite },
    ]);

    expect(container.triedWith()).toBe('Burger');
  });

  it("runs the spot's actions, and goes back once it is removed", () => {
    store.bucketlists.set([list]);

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
    container.removeSpot();

    expect(planData.prepareBiteAt).not.toHaveBeenCalled();
    expect(planData.removeSpot).not.toHaveBeenCalled();
  });

  it('reads the plan again on entering', () => {
    container.ionViewWillEnter();

    expect(planData.refresh).toHaveBeenCalled();
  });
});
