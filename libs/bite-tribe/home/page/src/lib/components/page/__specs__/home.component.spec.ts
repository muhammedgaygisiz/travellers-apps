import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  NavController,
  provideIonicAngular,
  RefresherCustomEvent,
} from '@ionic/angular';
import { By } from '@angular/platform-browser';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { BiteTribeHomeComponent } from '../home.component';
import { HomeFeedControlsComponent } from '../home-feed-controls/home-feed-controls.component';
import { BiteListComponent } from '../bite-list/bite-list.component';
import { ComponentRef } from '@angular/core';
import { addIcons } from 'ionicons';
import { add, menuOutline } from 'ionicons/icons';
import { Dialog } from '@angular/cdk/dialog';
import { of, Subject } from 'rxjs';
import SpyInstance = MockInstance;
import { TranslocoService } from '@jsverse/transloco';
import type { Bite } from 'model';
import type { MockInstance } from 'vitest';

addNecessaryIcons();

const MockTranslocoService = {
  translate: vi.fn((key: string): string => key),
  config: {
    reRenderOnLangChange: vi.fn(),
  },
  langChanges$: of(),
  getActiveLang: (): string => 'en',
};

const createBite = (overrides: Partial<Bite> = {}): Bite => ({
  id: 'bite-1',
  name: 'Bite',
  image: '',
  place: 'Bite Place',
  price: 0,
  position: { latitude: 0, longitude: 0 },
  ...overrides,
});

describe('BiteTribeHomeComponent', () => {
  let component: BiteTribeHomeComponent;
  let fixture: ComponentFixture<BiteTribeHomeComponent>;
  let navController: NavController;
  let componentRef: ComponentRef<BiteTribeHomeComponent>;
  let closedSubject: Subject<unknown>;

  beforeEach(() => {
    vi.useFakeTimers();

    navController = {
      navigateForward: vi.fn(),
    } as Partial<NavController> as NavController;

    closedSubject = new Subject<unknown>();
    const dialogMock = {
      open: vi.fn().mockReturnValue({
        closed: closedSubject.asObservable(),
      }),
    };

    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(getIonicConfig()),
        { provide: NavController, useValue: navController },
        { provide: Dialog, useValue: dialogMock },
        { provide: TranslocoService, useValue: MockTranslocoService },
      ],
    });

    addIcons({
      menuOutline,
      add,
    });

    fixture = TestBed.createComponent(BiteTribeHomeComponent);
    component = fixture.componentInstance;
    componentRef = fixture.componentRef;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should initialize with empty bites', () => {
    expect(component.bites()).toBeUndefined();
  });

  it('should update bites when input changes', () => {
    const mockBites = [
      createBite({ id: '1', name: 'Burger' }),
      createBite({ id: '2', name: 'Pizza' }),
    ];

    componentRef.setInput('bites', mockBites);
    fixture.detectChanges();

    expect(component.bites()).toEqual(mockBites);
  });

  it('should show the bite skeleton list while bites are loading', async () => {
    componentRef.setInput('showSpinner', true);
    componentRef.setInput('isBitesLoading', true);

    fixture.detectChanges();
    await fixture.whenStable();

    expect(
      fixture.nativeElement.querySelector('bt-bite-skeleton-list'),
    ).toBeTruthy();
  });

  it('should keep the bite skeleton list visible for at least two seconds', () => {
    componentRef.setInput('showSpinner', true);
    componentRef.setInput('isBitesLoading', true);
    fixture.detectChanges();

    componentRef.setInput('isBitesLoading', false);
    fixture.detectChanges();
    vi.advanceTimersByTime(1999);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('bt-bite-skeleton-list'),
    ).toBeTruthy();

    vi.advanceTimersByTime(1);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('bt-bite-skeleton-list'),
    ).toBeNull();
  });

  it('should show the bite skeleton list while bites are reloading', () => {
    componentRef.setInput('showSpinner', true);
    componentRef.setInput('isBitesLoading', false);
    componentRef.setInput('isReloading', true);

    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('bt-bite-skeleton-list'),
    ).toBeTruthy();
  });

  it('should run the header progress bar while the bite skeleton shows', () => {
    componentRef.setInput('showSpinner', true);
    componentRef.setInput('isBitesLoading', true);

    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('bt-bite-skeleton-list'),
    ).toBeTruthy();
    expect(
      fixture.nativeElement.querySelector('[data-testid="page-loading-bar"]'),
    ).toBeTruthy();
  });

  it('should stop the header progress bar with the bite skeleton', () => {
    componentRef.setInput('showSpinner', true);
    componentRef.setInput('isBitesLoading', true);
    fixture.detectChanges();

    componentRef.setInput('isBitesLoading', false);
    fixture.detectChanges();
    vi.advanceTimersByTime(2000);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('bt-bite-skeleton-list'),
    ).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="page-loading-bar"]'),
    ).toBeNull();
  });

  it('should keep an already loaded feed readable while it resynchronizes', () => {
    // The skeleton replaces the feed, so a resynchronization that runs on
    // content the user already has must not hide it. Reconnecting after an
    // offline save put Home under a skeleton with everything behind it
    // (issue #1230).
    componentRef.setInput('bites', [createBite({ id: '1', name: 'Burger' })]);
    componentRef.setInput('showSpinner', true);
    componentRef.setInput('isReloading', true);

    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('bt-bite-skeleton-list'),
    ).toBeNull();
    expect(fixture.nativeElement.querySelector('bt-bite')).toBeTruthy();
    expect(
      fixture.nativeElement.querySelector('[data-testid="page-loading-bar"]'),
    ).toBeTruthy();
  });

  /**
   * The Create Bite page is behind a token refresh and a lazy chunk, so the tap
   * has to be answered where it happened. See GitHub issue #1287.
   */
  describe('title count', () => {
    const titleCount = (): HTMLElement | null =>
      fixture.nativeElement.querySelector('[data-testid="title-count"]');

    it('should render no badge when no count is given', () => {
      fixture.detectChanges();

      expect(titleCount()).toBeNull();
    });

    it('should render the count as a badge next to the title', () => {
      componentRef.setInput('titleCount', 42);

      fixture.detectChanges();

      expect(titleCount()?.textContent?.trim()).toBe('42');
      expect(titleCount()?.hasAttribute('aria-label')).toBe(true);
    });

    it('should render a count of zero', () => {
      componentRef.setInput('titleCount', 0);

      fixture.detectChanges();

      expect(titleCount()?.textContent?.trim()).toBe('0');
    });

    it('should render no badge while the Bites are loading', () => {
      componentRef.setInput('titleCount', 42);
      componentRef.setInput('isBitesLoading', true);

      fixture.detectChanges();

      expect(titleCount()).toBeNull();
    });
  });

  describe('create bite pending', () => {
    it('should leave the add button usable by default', () => {
      fixture.detectChanges();

      expect(
        fixture.nativeElement.querySelector(
          '[data-testid="footer-add-button-spinner"]',
        ),
      ).toBeNull();
    });

    it('should lock the add button and run the header bar while the page opens', () => {
      componentRef.setInput('createBitePending', true);

      fixture.detectChanges();

      expect(
        fixture.nativeElement.querySelector(
          '[data-testid="footer-add-button-spinner"]',
        ),
      ).toBeTruthy();
      expect(
        fixture.nativeElement.querySelector('[data-testid="page-loading-bar"]'),
      ).toBeTruthy();
    });
  });

  describe('room for the pinned header', () => {
    const content = (): HTMLElement =>
      fixture.nativeElement.querySelector('.home-scrolling-content-container');

    it('should reserve one chip row without dietary choices', () => {
      fixture.detectChanges();

      expect(content().classList).not.toContain('below-dietary-row');
    });

    it('should reserve a second row for the dietary chip', () => {
      componentRef.setInput('dietaryLabels', ['vegan']);
      fixture.detectChanges();

      expect(content().classList).toContain('below-dietary-row');
    });
  });

  describe('tribe slot (issue #2388)', () => {
    const query = (selector: string): HTMLElement | null =>
      fixture.nativeElement.querySelector(selector);

    it('shows the follow suggestions card while there is no slot, as on every other page', () => {
      fixture.detectChanges();

      expect(query('bt-tribe-slot')).toBeNull();
      expect(query('bt-follow-suggestions')).not.toBeNull();
    });

    it("puts the slot in the card's place and passes its actions on", () => {
      const seeAll = vi.spyOn(component.tribeSeeAll, 'emit');
      const findPeople = vi.spyOn(component.tribeFindPeople, 'emit');
      const biteClick = vi.spyOn(component.biteClick, 'emit');
      componentRef.setInput('tribeSlot', {
        state: 'rail',
        newCount: 1,
        bites: [
          {
            bite: createBite({ id: 'near' }),
            author: { userId: 'ana', displayName: 'Ana' },
            distanceInM: 300,
            ageMs: 60 * 60 * 1000,
            isNew: true,
            timeLeft: 23 / 24,
          },
        ],
      });
      fixture.detectChanges();

      expect(query('bt-tribe-slot')).not.toBeNull();
      expect(query('[data-testid="home-feed-controls"]')).not.toBeNull();

      query('[data-testid="tribe-slot-see-all"]')?.click();
      query('[data-testid="tribe-slot-find-people"]')?.click();
      query('[data-testid="tribe-slot-bite"]')?.click();

      expect(seeAll).toHaveBeenCalled();
      expect(findPeople).toHaveBeenCalled();
      expect(biteClick).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'near' }),
      );
    });
  });

  it('keeps the skeleton over Bites that are held back (issue #2545)', () => {
    componentRef.setInput('bites', [{ id: 'a', name: 'A' }]);
    componentRef.setInput('feedHeld', true);
    fixture.detectChanges();
    expect(component.showBiteListSkeleton()).toBe(true);

    componentRef.setInput('feedHeld', false);
    fixture.detectChanges();
    expect(component.showBiteListSkeleton()).toBe(false);
  });

  it('shows the way into the year recap only while one is open', () => {
    const card = (): HTMLElement | null =>
      fixture.nativeElement.querySelector('[data-testid="year-recap-card"]');
    const open = vi.spyOn(component.openYearRecap, 'emit');
    fixture.detectChanges();
    expect(card()).toBeNull();

    componentRef.setInput('yearRecapCard', {
      year: 2026,
      hasBites: false,
      photoBites: [],
    });
    fixture.detectChanges();
    card()?.click();

    expect(open).toHaveBeenCalled();
  });

  describe('feed synchronization error', () => {
    const feedErrorCard = (): HTMLElement | null =>
      fixture.nativeElement.querySelector('bt-feed-error-card');

    it('should not report a feed error while the feed is healthy', () => {
      fixture.detectChanges();

      expect(feedErrorCard()).toBeNull();
    });

    it('should report a failed feed synchronization', () => {
      componentRef.setInput('hasErrorLoadingBites', true);

      fixture.detectChanges();

      expect(feedErrorCard()).not.toBeNull();
    });

    it('should keep the known bites next to the error', () => {
      componentRef.setInput('bites', [createBite({ id: '1', name: 'Burger' })]);
      componentRef.setInput('hasErrorLoadingBites', true);

      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('bt-bite')).toBeTruthy();
    });

    it('should ask for another synchronization on retry', () => {
      componentRef.setInput('hasErrorLoadingBites', true);
      fixture.detectChanges();

      const refreshSpy = vi.spyOn(component.refresh, 'emit');

      fixture.nativeElement
        .querySelector('[data-testid="feed-error-retry"]')
        ?.click();

      expect(refreshSpy).toHaveBeenCalledTimes(1);
    });
  });

  it('should call scrollToTop on ionContent when scrollToTop is called', () => {
    fixture.detectChanges();
    const ionContent = component.ionContent();
    if (!ionContent) {
      throw new Error('Expected ion-content to be available');
    }
    const scrollToTopMock = vi
      .spyOn(ionContent, 'scrollToTop')
      .mockResolvedValue();

    component.scrollToTop();
    expect(scrollToTopMock).toHaveBeenCalledWith(300);
  });

  describe('onRefresh', () => {
    let completeSpy: SpyInstance;
    beforeEach(() => {
      componentRef.setInput('isReloading', false);
      component.refreshEvent = {
        target: { complete: vi.fn() },
      } as unknown as RefresherCustomEvent;
      completeSpy = vi
        .spyOn(component.refreshEvent.target, 'complete')
        .mockImplementation(() => undefined);
    });

    it('should not complete the refresh event if event is not defined', () => {
      component.refreshEvent = null;

      fixture.detectChanges();
      vi.runAllTimers();

      expect(completeSpy).not.toHaveBeenCalled();
    });

    it('should not complete the refresh event if refresh is still ongoing', () => {
      componentRef.setInput('isReloading', true);

      fixture.detectChanges();
      vi.runAllTimers();

      expect(completeSpy).not.toHaveBeenCalled();
    });

    it('should complete the refresh event if refresh is done', () => {
      fixture.detectChanges();
      vi.runAllTimers();

      expect(completeSpy).toHaveBeenCalled();
    });
  });

  describe('filter and search chips', () => {
    it('exposes the header menu as a coach-mark anchor', () => {
      fixture.detectChanges();

      expect(
        fixture.nativeElement.querySelector('[data-testid="btn-menu"]'),
      ).toBeTruthy();
    });

    it('exposes the feed controls as a coach-mark anchor', () => {
      fixture.detectChanges();

      expect(
        fixture.nativeElement.querySelector(
          '[data-testid="home-feed-controls"]',
        ),
      ).toBeTruthy();
    });

    it('should show the filter chip by default', () => {
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('#select-tags')).toBeTruthy();
    });

    it('should hide the filter chip when showFilters is false', () => {
      componentRef.setInput('showFilters', false);
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('#select-tags')).toBeNull();
    });

    it('should emit gotoSearch when the search chip is clicked', () => {
      componentRef.setInput('showSearchChip', true);
      fixture.detectChanges();
      const emitSpy = vi.spyOn(component.gotoSearch, 'emit');

      fixture.nativeElement
        .querySelector('[data-testid="search-chip"]')
        .click();

      expect(emitSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('filters', () => {
    it('should emit filtersChanged when bt-home-feed-controls emits filtersChanged', () => {
      fixture.detectChanges();
      const emitSpy = vi.spyOn(component.filtersChanged, 'emit');
      const filterSelection = {
        tagFilters: ['filter1'],
        distanceFilter: '10',
        priceFilter: 20,
      };

      const homeFeedControls = fixture.debugElement.query(
        By.directive(HomeFeedControlsComponent),
      );
      homeFeedControls.componentInstance.filtersChanged.emit(filterSelection);

      expect(emitSpy).toHaveBeenCalledWith(filterSelection);
    });

    it('should emit filterCleared when bt-home-feed-controls emits filterCleared', () => {
      fixture.detectChanges();
      const emitSpy = vi.spyOn(component.filterCleared, 'emit');

      const homeFeedControls = fixture.debugElement.query(
        By.directive(HomeFeedControlsComponent),
      );
      homeFeedControls.componentInstance.filterCleared.emit();

      expect(emitSpy).toHaveBeenCalled();
    });
  });

  describe('onLoadMore', () => {
    it('should load more bites when there are more to show', () => {
      const bites = Array.from({ length: 100 }, (_, index) =>
        createBite({ id: `${index}` }),
      );
      componentRef.setInput('bites', bites);
      component.onLoadMore();
      expect(component.currentPage()).toBe(2);
    });

    it('should not advance the page when there are no more bites to show', () => {
      componentRef.setInput('bites', []);
      component.onLoadMore();
      expect(component.currentPage()).toBe(1);
    });
  });

  describe('refreshBites', () => {
    const refresherEvent = {
      target: {
        complete: vi.fn(),
      },
    } as unknown as RefresherCustomEvent;
    let refreshEmitSpy: SpyInstance;

    beforeEach(() => {
      refreshEmitSpy = vi
        .spyOn(component.refresh, 'emit')
        .mockImplementation(() => undefined);
    });

    it('should emit refresh event and complete the refresher', () => {
      component.refreshBites(refresherEvent);
      vi.runAllTimers();

      expect(refreshEmitSpy).toHaveBeenCalled();
    });
  });

  describe('search functionality', () => {
    const mockBites = [
      createBite({ id: '1', name: 'Burger', place: 'Burger Place' }),
      createBite({ id: '2', name: 'Pizza', place: 'Pizza Place' }),
      createBite({ id: '3', name: 'Sushi', place: 'Sushi Bar' }),
    ];

    beforeEach(() => {
      componentRef.setInput('bites', mockBites);
    });

    it('should return all bites when searchTerm is empty', () => {
      component.searchTerm.set('');
      expect(component.filteredBites()).toEqual(mockBites);
    });

    it('should filter bites by exact name match', () => {
      component.searchTerm.set('Pizza');
      const result = component.filteredBites();
      expect(result.length).toBe(1);
      expect(result[0].name).toBe('Pizza');
    });

    it('should filter bites case-insensitively', () => {
      component.searchTerm.set('burger');
      const result = component.filteredBites();
      expect(result.length).toBe(1);
      expect(result[0].name).toBe('Burger');
    });

    it('should toggle isSearchVisible on toggleSearch', () => {
      expect(component.isSearchVisible()).toBe(false);
      component.toggleSearch();
      expect(component.isSearchVisible()).toBe(true);
      component.toggleSearch();
      expect(component.isSearchVisible()).toBe(false);
    });

    it('should clear searchTerm when hiding search', () => {
      component.isSearchVisible.set(true);
      component.searchTerm.set('Pizza');
      component.toggleSearch();
      expect(component.searchTerm()).toBe('');
    });

    it('should update searchTerm and reset page on onSearchInput', () => {
      component.currentPage.set(3);
      const input = document.createElement('input');
      input.value = 'Sushi';
      const event = new Event('input');
      Object.defineProperty(event, 'target', { value: input });
      component.onSearchInput(event);
      expect(component.searchTerm()).toBe('Sushi');
      expect(component.currentPage()).toBe(1);
    });

    it('should drop the search term but keep the searchbar open on clearSearch', () => {
      component.isSearchVisible.set(true);
      component.searchTerm.set('zzzznomatch');
      component.currentPage.set(3);

      component.clearSearch();

      expect(component.searchTerm()).toBe('');
      expect(component.currentPage()).toBe(1);
      expect(component.isSearchVisible()).toBe(true);
    });

    it('should hand the search term to the bite list so it can tell the empty states apart', () => {
      componentRef.setInput('bites', [createBite({ name: 'Burger' })]);
      component.searchTerm.set('zzzznomatch');
      fixture.detectChanges();

      const biteList = fixture.debugElement.query(
        By.directive(BiteListComponent),
      );

      expect(biteList.componentInstance.searchTerm()).toBe('zzzznomatch');
    });

    it('should hand its empty message key to the bite list', () => {
      componentRef.setInput('emptyMessageKey', 'no-own-bites-yet');
      fixture.detectChanges();

      const biteList = fixture.debugElement.query(
        By.directive(BiteListComponent),
      );

      expect(biteList.componentInstance.emptyMessageKey()).toBe(
        'no-own-bites-yet',
      );
    });

    it('should use filteredBites for displayedBites', () => {
      component.searchTerm.set('Burger');
      expect(component.displayedBites().length).toBe(1);
      expect(component.displayedBites()[0].name).toBe('Burger');
    });
  });
  describe('email verification prompt', () => {
    const resendButton = (): (HTMLElement & { disabled?: boolean }) | null =>
      fixture.nativeElement.querySelector(
        '[data-testid="home-resend-verification-email"]',
      );

    const showPrompt = (resendRunning: boolean): void => {
      componentRef.setInput('showEmailVerificationPrompt', true);
      componentRef.setInput('emailVerificationResendRunning', resendRunning);
      fixture.detectChanges();
    };

    it('should offer an enabled resend button while idle', () => {
      showPrompt(false);

      const button = resendButton();

      expect(button).not.toBeNull();
      expect(button?.disabled).toBe(false);
      expect(button?.querySelector('ion-spinner')).toBeNull();
    });

    it('should show progress and block another tap while resending', () => {
      showPrompt(true);

      const button = resendButton();

      expect(button?.disabled).toBe(true);
      expect(button?.querySelector('ion-spinner')).not.toBeNull();
    });

    it('should become actionable again once the resend settles', () => {
      // A recoverable failure releases the running flag, so the prompt has to
      // return to its tappable idle state.
      showPrompt(true);
      showPrompt(false);

      const button = resendButton();
      const resendSpy = vi.spyOn(component.resendEmailVerification, 'emit');

      expect(button?.disabled).toBe(false);
      expect(button?.querySelector('ion-spinner')).toBeNull();

      button?.click();

      expect(resendSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('follow suggestions card', () => {
    const ana = {
      userId: 'ana',
      displayName: 'Ana',
      biteCount: 3,
      reason: 'nearby' as const,
    };
    const card = (): HTMLElement | null =>
      fixture.nativeElement.querySelector('[data-testid="follow-suggestions"]');

    it('is absent when no suggestions are passed in', () => {
      fixture.detectChanges();

      expect(card()).toBeNull();
    });

    it('offers the people passed in and lets the user close it', () => {
      const dismissSpy = vi.spyOn(component.followSuggestionsDismiss, 'emit');
      const followSpy = vi.spyOn(component.followSuggestion, 'emit');
      componentRef.setInput('followSuggestions', [ana]);
      fixture.detectChanges();

      expect(card()).toBeTruthy();

      (
        fixture.nativeElement.querySelector(
          '[data-testid="follow-suggestion-follow"]',
        ) as HTMLElement
      ).click();
      (
        fixture.nativeElement.querySelector(
          '[data-testid="follow-suggestions-dismiss"]',
        ) as HTMLElement
      ).click();

      expect(followSpy).toHaveBeenCalledWith(ana);
      expect(dismissSpy).toHaveBeenCalled();
    });
  });
});
