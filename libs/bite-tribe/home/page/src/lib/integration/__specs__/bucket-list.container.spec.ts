import { CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { TranslocoService } from '@jsverse/transloco';
import {
  CoachMarkComponent,
  CoachMarkStateService,
} from 'bite-tribe/coach-mark';
import type { Bite, Bucketlist, Spot } from 'model';
import { of } from 'rxjs';
import { BiteTribeHomeComponent } from '../../components/page/home.component';
import { AddSpotSheetComponent } from '../add-spot-sheet.component';
import { PlanListComponent } from '../../components/plan-list/plan-list.component';
import { SpotSheetModalComponent } from 'bite-tribe-common/spot';
import { NavController } from '@ionic/angular';
import { PATH } from 'utils';
import {
  PlanDataAccessService,
  type PlanItem,
} from 'bite-tribe/home-data-access';
import {
  BucketlistTripsComponent,
  TripFormComponent,
} from 'bite-tribe-common/trip';
import type { TripDraft } from 'model';
import { BucketListContainer } from '../bucket-list.container';
import { HomeService } from '../home.service';

const MockTranslocoService = {
  translate: vi.fn((key: string): string => key),
  config: { reRenderOnLangChange: vi.fn() },
  langChanges$: of(),
};

const bitesBySelectedBucketlist = signal<Bite[]>([]);

const MockHomeService = {
  bitesBySelectedBucketlist,
  selectedBucketlistTitle: signal('My list'),
  selectedBucketlist: signal<Bucketlist | undefined>(undefined),
  triedOutBiteIds: signal<string[]>([]),
  userId: signal('user-1'),
  isAuthenticated: signal(true),
  isReloading: signal(false),
  hasErrorLoadingGpsPosition: signal(false),
  locationPermissionState: signal(undefined),
  logout: vi.fn(),
  likeButtonClicked: vi.fn(),
  biteClicked: vi.fn(),
  onAddButtonClicked: vi.fn(),
  onMenuNavigate: vi.fn(),
  onGotoEditClick: vi.fn(),
  openMapView: vi.fn(),
  refresh: vi.fn(),
  closeGpsError: vi.fn(),
  enableLocation: vi.fn(),
  toggleTriedOut: vi.fn(),
  rateNowClicked: vi.fn(),
};

const planData = {
  withBites: signal(true),
  list: signal<Bucketlist | null | undefined>(undefined),
  spotItems: signal<PlanItem[]>([]),
  refresh: vi.fn(),
  distanceTo: vi.fn(() => '0.50'),
  prepareBiteAt: vi.fn(),
  removeSpot: vi.fn(),
  linkedTrips: signal([{ id: 'trip-a', title: 'Bukhara 2025' }]),
  loadTrips: vi.fn(),
  planTrip: vi.fn(),
};
const navController = { navigateForward: vi.fn() };

describe(BucketListContainer.name, () => {
  let fixture: ComponentFixture<BucketListContainer>;

  const coachMark = (): CoachMarkComponent =>
    fixture.debugElement.query(By.directive(CoachMarkComponent))
      .componentInstance as CoachMarkComponent;

  beforeEach(() => {
    bitesBySelectedBucketlist.set([]);

    TestBed.configureTestingModule({
      imports: [BucketListContainer],
      providers: [
        { provide: HomeService, useValue: MockHomeService },
        {
          provide: CoachMarkStateService,
          useValue: {
            hasSeen: vi.fn(() => new Promise<boolean>(() => undefined)),
            markSeen: vi.fn(),
          },
        },
        { provide: TranslocoService, useValue: MockTranslocoService },
        { provide: NavController, useValue: navController },
      ],
    }).overrideComponent(BucketListContainer, {
      remove: {
        imports: [
          AddSpotSheetComponent,
          BiteTribeHomeComponent,
          PlanListComponent,
          SpotSheetModalComponent,
          BucketlistTripsComponent,
          TripFormComponent,
        ],
        providers: [PlanDataAccessService],
      },
      add: {
        providers: [{ provide: PlanDataAccessService, useValue: planData }],
        schemas: [CUSTOM_ELEMENTS_SCHEMA],
      },
    });

    fixture = TestBed.createComponent(BucketListContainer);
    fixture.detectChanges();
  });

  it('anchors the swipe coach mark on the first bite of the list', () => {
    expect(coachMark().surface()).toBe('bucket-list-swipe');
    expect(coachMark().anchorTestId()).toBe('bite-tried-out-swipe');
  });

  it('holds the swipe coach mark back while the bucket list has no bites', () => {
    expect(coachMark().enabled()).toBe(false);
  });

  it('enables the swipe coach mark once the bucket list has a bite to swipe', () => {
    bitesBySelectedBucketlist.set([{ id: 'bite-1' } as Bite]);
    fixture.detectChanges();

    expect(coachMark().enabled()).toBe(true);
  });

  it('shows the open list\'s spots and opens "Add spot" (issue #2502)', () => {
    MockHomeService.selectedBucketlist.set({
      id: 'list-1',
      spots: [],
    } as unknown as Bucketlist);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const sheet = root.querySelector('bt-add-spot-sheet') as unknown as {
      bucketlistId: string;
    };

    root
      .querySelector('bt-plan-list')
      ?.dispatchEvent(new CustomEvent('addSpot'));
    fixture.detectChanges();

    expect(root.querySelector('bt-plan-list')).not.toBeNull();
    expect(sheet).not.toBeNull();
    expect(planData.withBites()).toBe(false);
    expect(planData.list()?.id).toBe('list-1');
    MockHomeService.selectedBucketlist.set(undefined);
  });

  it('opens a spot to try in its sheet and a tried spot as its Bite (issue #2503)', () => {
    const container = fixture.componentInstance as unknown as {
      openItem: (item: PlanItem) => void;
      openSpot: () => Spot | undefined;
      openSpotDistance: () => string | undefined;
      createBiteAt: (spot: Spot) => void;
      removeSpot: (spot: Spot) => void;
      ionViewWillEnter: () => void;
    };
    const spot = { placeId: 'p' } as Spot;
    const open: PlanItem = { kind: 'spot', key: 'spot:p', spot, tried: false };
    const bite = { id: 'b' } as Bite;

    container.openItem(open);
    const distance = container.openSpotDistance();
    container.openItem({ ...open, bite, tried: true });
    container.ionViewWillEnter();

    expect(container.openSpot()).toBe(spot);
    expect(distance).toBe('0.50');
    expect(MockHomeService.biteClicked).toHaveBeenCalledWith(bite);
    expect(planData.refresh).toHaveBeenCalled();

    container.createBiteAt(spot);
    expect(planData.prepareBiteAt).toHaveBeenCalledWith(spot);
    expect(navController.navigateForward).toHaveBeenCalledWith([PATH.NEW_BITE]);
    expect(container.openSpot()).toBeUndefined();

    container.openItem(open);
    container.removeSpot(spot);
    expect(planData.removeSpot).toHaveBeenCalledWith(spot);
    expect(container.openSpot()).toBeUndefined();
    expect(container.openSpotDistance()).toBeUndefined();
  });

  /** See GitHub issue #2506. */
  it('plans a trip from the list and opens its linked trips', () => {
    MockHomeService.selectedBucketlist.set({
      id: 'list-1',
      spots: [],
    } as unknown as Bucketlist);
    fixture.detectChanges();
    const container = fixture.componentInstance as unknown as {
      tripFormOpen: () => boolean;
      planTrip: (draft: TripDraft) => void;
      openTrip: (tripId: string) => void;
      ionViewWillEnter: () => void;
    };
    const root = fixture.nativeElement as HTMLElement;
    const trips = root.querySelector('bt-bucketlist-trips') as unknown as {
      trips: unknown[];
    };

    expect(trips.trips).toEqual([{ id: 'trip-a', title: 'Bukhara 2025' }]);
    root
      .querySelector('bt-bucketlist-trips')
      ?.dispatchEvent(new CustomEvent('planTrip'));
    expect(container.tripFormOpen()).toBe(true);

    const draft = { title: 'Bukhara', startDate: '2027-05-01' };
    container.planTrip(draft);
    expect(container.tripFormOpen()).toBe(false);
    expect(planData.planTrip).toHaveBeenCalledWith(draft);

    container.openTrip('trip-a');
    expect(navController.navigateForward).toHaveBeenCalledWith([
      PATH.MY_TRIPS,
      'trip-a',
    ]);

    container.ionViewWillEnter();
    expect(planData.loadTrips).toHaveBeenCalled();
    MockHomeService.selectedBucketlist.set(undefined);
  });
});
