import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { TranslocoService } from '@jsverse/transloco';
import { of } from 'rxjs';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { signal } from '@angular/core';
import type { SearchCategory, SearchResult } from 'model';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { By } from '@angular/platform-browser';
import { SearchPage } from '../../components/search-page/search.page';
import { SearchContainer } from '../search.container';
import { SearchService } from '../search.service';

jest.mock('@capacitor-firebase/analytics');

addNecessaryIcons();

const MockTranslocoService = {
  translate: jest.fn((key: string): string => key),
  config: {
    reRenderOnLangChange: jest.fn(),
  },
  langChanges$: of(),
};

const results = signal<SearchResult[]>([]);
const isLoading = signal(false);
const hasSearched = signal(false);
const selectedCategory = signal<SearchCategory>('user');
const selectedCountryCode = signal('');
const MockSearchService = {
  results: {
    value: results,
    isLoading,
  },
  visibleResults: results,
  selectedCategory,
  selectedCountryCode,
  dietaryLabels: signal([]),
  dietarySettings: signal({ enabled: true, source: 'reported' }),
  setDietaryFilterEnabled: jest.fn(),
  setDietaryFilterSource: jest.fn(),
  hasSearched,
  search: jest.fn(),
  selectCategory: jest.fn(),
  selectCountry: jest.fn(),
  resultClicked: jest.fn(),
};

const route = {
  snapshot: { queryParamMap: convertToParamMap({}) },
};

describe(SearchContainer.name, () => {
  let component: SearchContainer;
  let fixture: ComponentFixture<SearchContainer>;

  beforeEach(() => {
    results.set([]);
    isLoading.set(false);
    hasSearched.set(false);
    selectedCategory.set('user');
    selectedCountryCode.set('');
    route.snapshot.queryParamMap = convertToParamMap({});

    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(getIonicConfig()),
        { provide: TranslocoService, useValue: MockTranslocoService },
        { provide: SearchService, useValue: MockSearchService },
        { provide: ActivatedRoute, useValue: route },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SearchContainer);
    component = fixture.componentInstance;
    fixture.detectChanges();
    jest.clearAllMocks();
  });

  it('should open a country search from a ?country= link (#2043)', () => {
    route.snapshot.queryParamMap = convertToParamMap({ country: 'ba' });

    component.ionViewWillEnter();

    expect(MockSearchService.selectCategory).toHaveBeenCalledWith('country');
    expect(MockSearchService.selectCountry).toHaveBeenCalledWith('BA');
  });

  // GitHub issue #2473: the empty follow suggestions open people search.
  it('should open people search, ready to type, from a ?category=user link', () => {
    route.snapshot.queryParamMap = convertToParamMap({ category: 'user' });
    const page = fixture.debugElement.query(By.directive(SearchPage))
      .componentInstance as SearchPage;
    const focusSearch = jest.spyOn(page, 'focusSearch');

    component.ionViewWillEnter();
    component.ionViewDidEnter();

    expect(MockSearchService.selectCategory).toHaveBeenCalledWith('user');
    expect(focusSearch).toHaveBeenCalled();
  });

  it('should not focus the field without a people link', () => {
    const page = fixture.debugElement.query(By.directive(SearchPage))
      .componentInstance as SearchPage;
    const focusSearch = jest.spyOn(page, 'focusSearch');

    component.ionViewDidEnter();

    expect(focusSearch).not.toHaveBeenCalled();
  });

  it('should leave the search as it is without a link', () => {
    component.ionViewWillEnter();

    expect(MockSearchService.selectCountry).not.toHaveBeenCalled();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render a searchbar with debounce', () => {
    const searchbar = fixture.nativeElement.querySelector(
      'ion-searchbar',
    ) as HTMLIonSearchbarElement;

    expect(searchbar).toBeTruthy();
    expect(searchbar.debounce).toBe(1000);
  });

  it('should pass the search text to the search service', () => {
    const searchbar = fixture.nativeElement.querySelector(
      'ion-searchbar',
    ) as HTMLIonSearchbarElement;

    searchbar.dispatchEvent(
      new CustomEvent('ionInput', {
        detail: { value: 'Daniel' },
      }),
    );

    expect(MockSearchService.search).toHaveBeenCalledWith('Daniel');
  });

  it('should pass the selected category to the search service', () => {
    const chips = fixture.nativeElement.querySelectorAll('ion-chip');

    chips[1].click();

    expect(MockSearchService.selectCategory).toHaveBeenCalledWith('bite');
  });

  it('should pass the picked country to the search service', () => {
    selectedCategory.set('country');
    fixture.detectChanges();

    const page = fixture.debugElement.children[0].componentInstance;
    page.countryChange.emit('CH');

    expect(MockSearchService.selectCountry).toHaveBeenCalledWith('CH');
  });

  it('should show the country field instead of the searchbar for country search', () => {
    selectedCategory.set('country');
    selectedCountryCode.set('CH');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('ion-searchbar')).toBeNull();
    expect(
      fixture.nativeElement.querySelector(
        '[data-testid="search-country-field"]',
      ).textContent,
    ).toContain('Switzerland');
  });

  it('should not show the empty state before a search', () => {
    expect(
      fixture.nativeElement.querySelector('[data-testid="search-empty"]'),
    ).toBeNull();
  });

  it('should show a loading state while searching', () => {
    isLoading.set(true);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="search-loading"]'),
    ).toBeTruthy();
  });

  it('should show an empty state when a search has no results', () => {
    hasSearched.set(true);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="search-empty"]'),
    ).toBeTruthy();
  });

  it('should show sorted results and pass a clicked result to the service', () => {
    const daniel: SearchResult = {
      category: 'user',
      value: {
        userId: 'user-1',
        displayName: 'Daniel Langone',
        fullName: 'Daniel Joseph Langone',
        email: 'daniel@example.com',
        photoUrl: '',
      },
    };
    results.set([
      {
        category: 'user',
        value: {
          userId: 'user-2',
          displayName: 'Zoe',
          email: 'zoe@example.com',
          photoUrl: '',
        },
      },
      daniel,
    ]);
    hasSearched.set(true);
    fixture.detectChanges();

    const items = fixture.nativeElement.querySelectorAll('ion-item');
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain('Daniel Langone');
    expect(items[0].textContent).toContain('Daniel Joseph Langone');
    expect(items[0].textContent).not.toContain('daniel@example.com');

    items[0].click();

    expect(MockSearchService.resultClicked).toHaveBeenCalledWith(daniel);
  });

  it('should set current screen to Search', () => {
    jest.spyOn(FirebaseAnalytics, 'setCurrentScreen');

    component.ionViewDidEnter();

    expect(FirebaseAnalytics.setCurrentScreen).toHaveBeenCalledWith({
      screenName: 'Search',
    });
  });
});
