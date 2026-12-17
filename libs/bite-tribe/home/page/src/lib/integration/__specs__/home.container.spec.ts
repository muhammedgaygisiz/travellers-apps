import { CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { TranslocoService } from '@jsverse/transloco';
import {
  CoachMarkComponent,
  CoachMarkStateService,
} from 'bite-tribe/coach-mark';
import type { TribeSlot } from 'model';
import { of } from 'rxjs';
import { BiteTribeHomeComponent } from '../../components/page/home.component';
import { HomeContainer } from '../home.container';
import { HomeService } from '../home.service';

const MockTranslocoService = {
  translate: vi.fn((key: string): string => key),
  config: { reRenderOnLangChange: vi.fn() },
  langChanges$: of(),
};

const MockHomeService = {
  sortedHomeBites: signal([]),
  allTags: signal([]),
  homeFilters: signal([]),
  userId: signal('user-1'),
  isAuthenticated: signal(true),
  isBitesLoading: signal(false),
  sorting: signal('distance'),
  homeDistance: signal<number | undefined>(undefined),
  preferedCurrency: signal('EUR'),
  maxPriceHome: signal(0),
  dietaryLabels: signal([]),
  dietarySettings: signal({ enabled: true, source: 'reported' }),
  feedHeld: signal(false),
  admitLateArrivals: vi.fn(),
  isReloading: signal(false),
  hasErrorLoadingGpsPosition: signal(false),
  hasErrorLoadingBites: signal(false),
  locationPermissionState: signal(undefined),
  networkStatus: signal(undefined),
  emailVerificationPromptVisible: signal(false),
  emailVerificationResendRunning: signal(false),
  createBitePending: signal(false),
  followSuggestionsCard: signal([]),
  followSuggestionsCardLoading: signal(false),
  followSuggestionsPending: signal(new Set<string>()),
  requestHomeSuggestionsIfWanted: vi.fn(),
  followSuggestion: vi.fn(),
  trackFollowSuggestionsShown: vi.fn(),
  dismissFollowSuggestions: vi.fn(),
  homeSuggestions: signal([]),
  homeSuggestionsLoading: signal(false),
  homeSuggestionsShowEmpty: signal(false),
  openPeopleSearch: vi.fn(),
  dismissHomeSuggestions: vi.fn(),
  tribeSlot: signal<TribeSlot | undefined>(undefined),
  requestTribeSlot: vi.fn(),
  trackTribeSlotShown: vi.fn(),
  onTribeSeeAll: vi.fn(),
  openTribeSuggestions: vi.fn(),
  refreshHome: vi.fn(),
  openSuggestedProfile: vi.fn(),
  yearRecapCard: signal(undefined),
  refreshYearRecapCard: vi.fn(),
  openYearRecap: vi.fn(),
  logout: vi.fn(),
  likeButtonClicked: vi.fn(),
  biteClicked: vi.fn(),
  onAddButtonClicked: vi.fn(),
  onMenuNavigate: vi.fn(),
  onGotoSearchClick: vi.fn(),
  openMapView: vi.fn(),
  sortingChange: vi.fn(),
  filtersChanged: vi.fn(),
  filtersCleared: vi.fn(),
  refresh: vi.fn(),
  closeGpsError: vi.fn(),
  rateNowClicked: vi.fn(),
  resendEmailVerification: vi.fn(),
  trackEmailVerificationPromptShown: vi.fn(),
};

describe(HomeContainer.name, () => {
  let fixture: ComponentFixture<HomeContainer>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HomeContainer],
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
      ],
    }).overrideComponent(HomeContainer, {
      remove: { imports: [BiteTribeHomeComponent] },
      add: { schemas: [CUSTOM_ELEMENTS_SCHEMA] },
    });

    fixture = TestBed.createComponent(HomeContainer);
    fixture.detectChanges();
  });

  it('queues the Home coach marks from the page intro to the footer', () => {
    const marks = fixture.debugElement
      .queryAll(By.directive(CoachMarkComponent))
      .map(
        (debugElement) => debugElement.componentInstance as CoachMarkComponent,
      );

    expect(marks.map((mark) => mark.surface())).toEqual([
      'home-feed',
      'home-menu',
      'home-feed-controls',
      'create-bite',
    ]);
    expect(marks[1].anchorTestId()).toBe('btn-menu');
    expect(marks[2].anchorTestId()).toBe('home-feed-controls');
    expect(marks[1].enabled()).toBe(false);
    expect(marks[2].enabled()).toBe(false);
    expect(marks[3].enabled()).toBe(false);

    marks[0].settled.emit();
    fixture.detectChanges();

    expect(marks[1].enabled()).toBe(true);
    expect(marks[2].enabled()).toBe(false);
    expect(marks[3].enabled()).toBe(false);

    marks[1].settled.emit();
    fixture.detectChanges();

    expect(marks[2].enabled()).toBe(true);
    expect(marks[3].enabled()).toBe(false);

    marks[2].settled.emit();
    fixture.detectChanges();

    expect(marks[3].enabled()).toBe(true);
  });

  it('starts the tribe slot read and counts each state it shows', () => {
    expect(MockHomeService.requestTribeSlot).toHaveBeenCalled();
    expect(MockHomeService.trackTribeSlotShown).not.toHaveBeenCalled();

    MockHomeService.tribeSlot.set({ state: 'empty' });
    fixture.detectChanges();

    expect(MockHomeService.trackTribeSlotShown).toHaveBeenCalledWith('empty');
    MockHomeService.tribeSlot.set(undefined);
  });

  it('lets late arrivals in before the page shows again', () => {
    MockHomeService.admitLateArrivals.mockClear();

    fixture.componentInstance.ionViewWillEnter();

    expect(MockHomeService.admitLateArrivals).toHaveBeenCalledTimes(1);
  });

  it('asks for the year recap card on every visit', () => {
    MockHomeService.refreshYearRecapCard.mockClear();

    fixture.componentInstance.ionViewDidEnter();

    expect(MockHomeService.refreshYearRecapCard).toHaveBeenCalledTimes(1);
  });

  it('asks for the year recap card only once the account is known', () => {
    MockHomeService.refreshYearRecapCard.mockClear();

    MockHomeService.userId.set('');
    fixture.detectChanges();
    expect(MockHomeService.refreshYearRecapCard).not.toHaveBeenCalled();

    MockHomeService.userId.set('user-1');
    fixture.detectChanges();
    expect(MockHomeService.refreshYearRecapCard).toHaveBeenCalledTimes(1);
  });
});
