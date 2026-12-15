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
  spotPagePath: vi.fn((spot: Spot) => [
    'my-bucketlists',
    'list-1',
    'spot',
    spot.placeId,
  ]),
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

  it('opens a spot as its place page and a Bite as the Bite (issue #2506)', () => {
    const container = fixture.componentInstance as unknown as {
      openItem: (item: PlanItem) => void;
      ionViewWillEnter: () => void;
    };
    const spot = { placeId: 'p' } as Spot;
    const bite = { id: 'b' } as Bite;

    container.openItem({
      kind: 'spot',
      key: 'spot:p',
      spot,
      bite,
      tried: true,
    });
    container.openItem({ kind: 'bite', key: 'bite:b', bite, tried: false });
    container.ionViewWillEnter();

    expect(navController.navigateForward).toHaveBeenCalledWith([
      'my-bucketlists',
      'list-1',
      'spot',
      'p',
    ]);
    expect(MockHomeService.biteClicked).toHaveBeenCalledWith(bite);
    expect(planData.refresh).toHaveBeenCalled();
  });

  it('opens nothing for a spot while its list is not known', () => {
    const container = fixture.componentInstance as unknown as {
      openItem: (item: PlanItem) => void;
    };
    navController.navigateForward.mockClear();
    planData.spotPagePath.mockReturnValueOnce(undefined);

    container.openItem({
      kind: 'spot',
      key: 'spot:p',
      spot: { placeId: 'p' } as Spot,
      tried: false,
    });

    expect(navController.navigateForward).not.toHaveBeenCalled();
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
