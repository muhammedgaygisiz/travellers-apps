import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { NavController } from '@ionic/angular';
import {
  PlanDataAccessService,
  type PlanItem,
} from 'bite-tribe/home-data-access';
import type { Bucketlist, Spot } from 'model';
import { MapService } from '../map.service';
import { BucketListMapContainerComponent } from '../bucket-list-map.container.component';

const spot = (placeId: string): Spot =>
  ({
    placeId,
    name: placeId,
    address: 'Solothurn',
    position: { latitude: 47.2, longitude: 7.5 },
  }) as Spot;

type Container = {
  openSpots: () => Spot[];
  spotDistances: () => Record<string, string | undefined>;
  openSpotById: (placeId: string) => void;
  ionViewWillEnter: () => void;
  ionViewDidEnter: () => void;
};

/** The Bucket List map pins the list's spots like a trip's map (#2504). */
describe(BucketListMapContainerComponent.name, () => {
  const open = spot('open');
  const tried = spot('tried');
  const list = { id: 'list-1' } as Bucketlist;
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
    TestBed.overrideComponent(BucketListMapContainerComponent, {
      set: {
        template: '',
        imports: [],
        providers: [{ provide: PlanDataAccessService, useValue: planData }],
      },
    });
    TestBed.configureTestingModule({
      providers: [
        { provide: MapService, useValue: { selectedBucketlist: signal(list) } },
        { provide: NavController, useValue: navController },
      ],
    });
    const fixture = TestBed.createComponent(BucketListMapContainerComponent);
    fixture.detectChanges();
    container = fixture.componentInstance as unknown as Container;
  });

  afterEach(() => vi.clearAllMocks());

  it("pins the selected list's open spots, and leaves its Bites to the page", () => {
    expect(planData.withBites()).toBe(false);
    expect(planData.list()).toBe(list);
    expect(container.openSpots()).toEqual([open]);
    expect(container.spotDistances()).toEqual({
      open: '1.20',
      tried: undefined,
    });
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

  it('reads the plan again on entering', () => {
    container.ionViewWillEnter();

    expect(planData.refresh).toHaveBeenCalled();
  });

  it('reports the screen', () => {
    const setCurrentScreen = vi.spyOn(FirebaseAnalytics, 'setCurrentScreen');

    container.ionViewDidEnter();

    expect(setCurrentScreen).toHaveBeenCalledWith({
      screenName: 'Bucketlist Map',
    });
  });
});
