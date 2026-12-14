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
import type { Bucketlist, Geopoint, Spot } from 'model';
import { PATH } from 'utils';
import { MapService } from '../map.service';
import { TripMapContainerComponent } from '../trip-map.container.component';

const spot = (placeId: string): Spot =>
  ({
    placeId,
    name: placeId,
    address: 'Bangkok',
    position: { latitude: 13.75, longitude: 100.5 },
  }) as Spot;

type Container = {
  spotPins: () => Geopoint[];
  openSpot: () => Spot | undefined;
  openSpotDistance: () => string | undefined;
  openSpotById: (placeId: string) => void;
  createBiteAt: (spot: Spot) => void;
  removeSpot: (spot: Spot) => void;
  ionViewWillEnter: () => void;
  ionViewDidEnter: () => void;
};

/** See GitHub issue #2504. */
describe(TripMapContainerComponent.name, () => {
  const open = spot('open');
  const tried = spot('tried');
  const plan = { id: 'list-1' } as Bucketlist;
  const detail = { plan: signal(plan), enter: vi.fn() };
  const planData = {
    withBites: signal(true),
    list: signal<Bucketlist | null | undefined>(undefined),
    spotItems: signal<PlanItem[]>([
      { kind: 'spot', key: 'spot:open', spot: open, tried: false },
      { kind: 'spot', key: 'spot:tried', spot: tried, tried: true },
    ]),
    refresh: vi.fn(),
    distanceTo: vi.fn(() => '0.50'),
    navigateTo: vi.fn(),
    prepareBiteAt: vi.fn(),
    removeSpot: vi.fn(),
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

  it("pins the plan's open spots only, and leaves its Bites unread", () => {
    expect(planData.withBites()).toBe(false);
    expect(planData.list()).toBe(plan);
    expect(container.spotPins()).toEqual([
      { id: 'open', latitude: 13.75, longitude: 100.5 },
    ]);
  });

  it('opens the sheet of a tapped spot pin, with its distance', () => {
    container.openSpotById('open');

    expect(container.openSpot()).toBe(open);
    expect(container.openSpotDistance()).toBe('0.50');

    container.openSpotById('tried');
    expect(container.openSpot()).toBeUndefined();
    expect(container.openSpotDistance()).toBeUndefined();
  });

  it('opens Create Bite on the spot, and removes a spot', () => {
    container.openSpotById('open');
    container.createBiteAt(open);

    expect(planData.prepareBiteAt).toHaveBeenCalledWith(open);
    expect(navController.navigateForward).toHaveBeenCalledWith([PATH.NEW_BITE]);
    expect(container.openSpot()).toBeUndefined();

    container.openSpotById('open');
    container.removeSpot(open);
    expect(planData.removeSpot).toHaveBeenCalledWith(open);
    expect(container.openSpot()).toBeUndefined();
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
