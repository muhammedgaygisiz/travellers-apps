import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { NavController } from '@ionic/angular';
import {
  PlanDataAccessService,
  type PlanItem,
} from 'bite-tribe/home-data-access';
import { TripDetailService } from 'bite-tribe/store';
import type { Bite, Bucketlist, Spot } from 'model';
import { MapService } from '../map.service';
import { TripMapContainerComponent } from '../trip-map.container.component';

const spot = (placeId: string): Spot =>
  ({
    placeId,
    name: placeId,
    address: 'Bangkok',
    position: { latitude: 13.75, longitude: 100.5 },
  }) as Spot;

const dish = (
  id: string,
  position = { latitude: 13.7, longitude: 100.4 },
): Bite => ({ id, name: id, position }) as Bite;

type Container = {
  openSpots: () => Spot[];
  spotDistances: () => Record<string, string | undefined>;
  openDishes: () => Bite[];
  openSpotById: (placeId: string) => void;
  ionViewWillEnter: () => void;
  ionViewDidEnter: () => void;
};

/** See GitHub issue #2504. */
describe(TripMapContainerComponent.name, () => {
  const open = spot('open');
  const tried = spot('tried');
  const openDish = dish('pad-thai');
  const plan = { id: 'list-1' } as Bucketlist;
  const detail = { plan: signal(plan), enter: vi.fn() };
  const planData = {
    withBites: signal(true),
    list: signal<Bucketlist | null | undefined>(undefined),
    spotItems: signal<PlanItem[]>([
      {
        kind: 'spot',
        key: 'spot:open',
        spot: open,
        distance: '1.20',
        tried: false,
      },
      { kind: 'spot', key: 'spot:tried', spot: tried, tried: true },
    ]),
    items: signal<PlanItem[]>([
      { kind: 'spot', key: 'spot:open', spot: open, tried: false },
      { kind: 'bite', key: 'bite:open', bite: openDish, tried: false },
      { kind: 'bite', key: 'bite:tried', bite: dish('som-tam'), tried: true },
      {
        kind: 'bite',
        key: 'bite:nowhere',
        bite: { id: 'nowhere', name: 'nowhere' } as Bite,
        tried: false,
      },
    ]),
    refresh: vi.fn(),
    spotPagePath: vi.fn((spot: Spot) => [
      'my-bucketlists',
      'list-1',
      'spot',
      spot.placeId,
    ]),
  };
  const navController = { navigateForward: vi.fn() };
  let container: Container;

  beforeEach(() => {
    TestBed.overrideComponent(TripMapContainerComponent, {
      set: {
        template: '',
        imports: [],
        providers: [
          { provide: TripDetailService, useValue: detail },
          { provide: PlanDataAccessService, useValue: planData },
        ],
      },
    });
    TestBed.configureTestingModule({
      providers: [
        { provide: MapService, useValue: {} },
        { provide: NavController, useValue: navController },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ tripId: 'trip-1' }) },
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(TripMapContainerComponent);
    fixture.detectChanges();
    container = fixture.componentInstance as unknown as Container;
  });

  afterEach(() => vi.clearAllMocks());

  it("pins the plan's open spots only", () => {
    expect(planData.list()).toBe(plan);
    expect(container.openSpots()).toEqual([open]);
    expect(container.spotDistances()).toEqual({
      open: '1.20',
      tried: undefined,
    });
  });

  /** See GitHub issue #2506. */
  it("pins the plan's saved dishes still to try, and reads its Bites", () => {
    expect(planData.withBites()).toBe(true);
    expect(container.openDishes()).toEqual([openDish]);
  });

  it("opens the place page from a spot's card in the panel (issue #2506)", () => {
    container.openSpotById('open');

    expect(navController.navigateForward).toHaveBeenCalledWith([
      'my-bucketlists',
      'list-1',
      'spot',
      'open',
    ]);
  });

  it('opens nothing for a pin that is no open spot', () => {
    container.openSpotById('tried');

    expect(navController.navigateForward).not.toHaveBeenCalled();
  });

  it('reads the trip and the plan again on entering', () => {
    container.ionViewWillEnter();

    expect(detail.enter).toHaveBeenCalledWith('trip-1');
    expect(planData.refresh).toHaveBeenCalled();
  });

  it('reports the screen', () => {
    const setCurrentScreen = vi.spyOn(FirebaseAnalytics, 'setCurrentScreen');

    container.ionViewDidEnter();

    expect(setCurrentScreen).toHaveBeenCalledWith({ screenName: 'Trip Map' });
  });
});
