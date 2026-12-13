import { Component, ComponentRef, input, output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { IonSearchbar, provideIonicAngular } from '@ionic/angular/standalone';
import { TranslocoService } from '@jsverse/transloco';
import { of } from 'rxjs';
import type { SearchbarInputEventDetail } from '@ionic/core';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { MapComponent } from 'bite-tribe-common/map';
import type { Geopoint } from 'model';
import { SearchPage } from '../search.page';

addNecessaryIcons();

const MockTranslocoService = {
  translate: jest.fn((key: string): string => key),
  config: {
    reRenderOnLangChange: jest.fn(),
  },
  langChanges$: of(),
};

/** Leaflet does not draw in jsdom; the preview tests only need the markers' output. */
@Component({ selector: 'bt-map', template: '' })
class MapStubComponent {
  geopoints = input<Geopoint[]>();
  readonly = input<unknown>();
  emitMarkerClick = input<unknown>();
  clickOnMarker = output<Geopoint | undefined>();
}

describe(SearchPage.name, () => {
  let component: SearchPage;
  let fixture: ComponentFixture<SearchPage>;
  let componentRef: ComponentRef<SearchPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SearchPage],
      providers: [
        provideIonicAngular(getIonicConfig()),
        { provide: TranslocoService, useValue: MockTranslocoService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SearchPage);
    component = fixture.componentInstance;
    componentRef = fixture.componentRef;
  });

  it('should create with default input values', () => {
    expect(component).toBeTruthy();
    expect(component.results()).toEqual([]);
    expect(component.selectedCategory()).toBe('user');
    expect(component.isLoading()).toBe(false);
    expect(component.hasSearched()).toBe(false);
  });

  // GitHub issue #2473: people search opens ready to type.
  it('should put the cursor in the searchbar on request', () => {
    fixture.detectChanges();
    const searchbar = fixture.debugElement.query(By.directive(IonSearchbar))
      .componentInstance as IonSearchbar;
    const setFocus = jest.spyOn(searchbar, 'setFocus').mockResolvedValue();

    component.focusSearch();

    expect(setFocus).toHaveBeenCalled();
  });

  it('should run the header progress bar while a search is loading', () => {
    componentRef.setInput('isLoading', true);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="page-loading-bar"]'),
    ).toBeTruthy();

    componentRef.setInput('isLoading', false);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="page-loading-bar"]'),
    ).toBeFalsy();
  });

  describe('category selection', () => {
    it('should emit the selected category', () => {
      const emitSpy = jest.spyOn(component.categoryChange, 'emit');

      component.categoryValueChange('bite');

      expect(emitSpy).toHaveBeenCalledWith('bite');
    });

    it('should expose translated category options for the chip radio group', () => {
      expect(component.categoryOptions()).toEqual([
        { label: 'search-category-user', value: 'user' },
        { label: 'search-category-bite', value: 'bite' },
        { label: 'search-category-country', value: 'country' },
      ]);
    });
  });

  describe('country selection', () => {
    beforeEach(() => {
      componentRef.setInput('selectedCategory', 'country');
      fixture.detectChanges();
    });

    it('should replace the searchbar with the country field', () => {
      expect(fixture.nativeElement.querySelector('ion-searchbar')).toBeNull();
      expect(
        fixture.nativeElement.querySelector(
          '[data-testid="search-country-field"]',
        ),
      ).toBeTruthy();
    });

    it('should keep the searchbar for the text-driven categories', () => {
      componentRef.setInput('selectedCategory', 'bite');
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('ion-searchbar')).toBeTruthy();
      expect(
        fixture.nativeElement.querySelector(
          '[data-testid="search-country-field"]',
        ),
      ).toBeNull();
    });

    it('should prompt for a country while none is picked', () => {
      // The prompt comes from the template pipe, not from the computed: a
      // translate() call inside the computed would cache the raw key when the
      // catalog is not loaded yet.
      expect(component.selectedCountryName()).toBe('');
      expect(component.selectedCountryFlagClass()).toBe('');
    });

    it('should show the localized name and flag of the picked country', () => {
      componentRef.setInput('selectedCountryCode', 'CH');
      fixture.detectChanges();

      expect(component.selectedCountryName()).toBe('Switzerland');
      expect(component.selectedCountryFlagClass()).toBe('fi fi-ch');
      expect(
        fixture.nativeElement.querySelector(
          '[data-testid="search-country-field"]',
        ).textContent,
      ).toContain('Switzerland');
    });

    it('should emit the picked country and close the picker', () => {
      const emitSpy = jest.spyOn(component.countryChange, 'emit');
      const modal = { dismiss: jest.fn() };

      component.countrySelected('CH', modal as never);

      expect(emitSpy).toHaveBeenCalledWith('CH');
      expect(modal.dismiss).toHaveBeenCalled();
    });

    it('should offer the map for country results', () => {
      expect(component.canShowMap()).toBe(true);
    });
  });

  describe('searchbarInput', () => {
    it('should emit the entered search text', () => {
      const emitSpy = jest.spyOn(component.searchTextChange, 'emit');

      component.searchbarInput({
        detail: { value: 'Alice' },
      } as CustomEvent<SearchbarInputEventDetail>);

      expect(emitSpy).toHaveBeenCalledWith('Alice');
    });

    it('should emit an empty string when the input has no value', () => {
      const emitSpy = jest.spyOn(component.searchTextChange, 'emit');

      component.searchbarInput({
        detail: { value: null },
      } as CustomEvent<SearchbarInputEventDetail>);

      expect(emitSpy).toHaveBeenCalledWith('');
    });
  });

  describe('map view', () => {
    it('should only offer a map for location-aware search categories', () => {
      expect(component.canShowMap()).toBe(false);

      componentRef.setInput('selectedCategory', 'bite');

      expect(component.canShowMap()).toBe(true);
    });

    it('should map positioned results to map markers', () => {
      componentRef.setInput('selectedCategory', 'bite');
      componentRef.setInput('results', [
        {
          category: 'bite',
          value: {
            id: 'bite-1',
            name: 'Butter Chicken',
            place: 'Tandoori House',
            position: { latitude: 46.948, longitude: 7.447 },
          },
        },
        {
          category: 'bite',
          value: {
            id: 'bite-2',
            name: 'No position',
            place: 'Tandoori House',
          },
        },
      ]);

      expect(component.mapPositions()).toEqual([
        { id: 'bite-bite-1', latitude: 46.948, longitude: 7.447 },
      ]);
    });

    it('should carry the rating into the marker so it matches other maps', () => {
      componentRef.setInput('selectedCategory', 'bite');
      componentRef.setInput('results', [
        {
          category: 'bite',
          value: {
            id: 'bite-1',
            name: 'Butter Chicken',
            place: 'Tandoori House',
            position: { latitude: 46.948, longitude: 7.447 },
            rating: 5,
          },
        },
      ]);

      expect(component.mapPositions()).toEqual([
        { id: 'bite-bite-1', latitude: 46.948, longitude: 7.447, rating: 5 },
      ]);
    });

    it('should leave an unrated bite without a rating rather than a zero', () => {
      componentRef.setInput('selectedCategory', 'bite');
      componentRef.setInput('results', [
        {
          category: 'bite',
          value: {
            id: 'bite-1',
            name: 'Butter Chicken',
            place: 'Tandoori House',
            position: { latitude: 46.948, longitude: 7.447 },
          },
        },
      ]);

      expect(component.mapPositions()[0]).not.toHaveProperty('rating');
    });

    it('should run the page full width only while the map is showing', () => {
      componentRef.setInput('selectedCategory', 'bite');
      expect(component.isMapView()).toBe(false);

      component.viewModeChange('map');
      expect(component.isMapView()).toBe(true);

      // A user category has no map, so the page keeps its reading column even
      // though the map toggle was left switched on.
      componentRef.setInput('selectedCategory', 'user');
      expect(component.isMapView()).toBe(false);
    });

    describe('marker preview (#2078)', () => {
      const result = {
        category: 'bite' as const,
        value: {
          id: 'bite-1',
          name: 'Margherita',
          place: 'Italian Restaurant Bern',
          position: { latitude: 46.948, longitude: 7.447 },
        },
      };
      const marker = { id: 'bite-bite-1', latitude: 0, longitude: 0 };
      const originalMatchMedia = window.matchMedia;

      const mockMatchMedia = (wide: boolean): void => {
        window.matchMedia = jest.fn().mockImplementation((query: string) => ({
          matches: query === '(min-width: 768px)' ? wide : false,
          addEventListener: jest.fn(),
          removeEventListener: jest.fn(),
        }));
      };

      const query = (testId: string): HTMLElement | null =>
        fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);

      const openMapWithResult = (): void => {
        createPage();
        componentRef.setInput('selectedCategory', 'bite');
        componentRef.setInput('hasSearched', true);
        componentRef.setInput('results', [result]);
        component.viewModeChange('map');
        fixture.detectChanges();
      };

      beforeEach(() => {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
          imports: [SearchPage],
          providers: [
            provideIonicAngular(getIonicConfig()),
            { provide: TranslocoService, useValue: MockTranslocoService },
          ],
        }).overrideComponent(SearchPage, {
          remove: { imports: [MapComponent] },
          add: { imports: [MapStubComponent] },
        });
      });

      // matchMedia is read when the page is built, so each test builds its own.
      const createPage = (): void => {
        fixture = TestBed.createComponent(SearchPage);
        component = fixture.componentInstance;
        componentRef = fixture.componentRef;
      };

      afterEach(() => {
        window.matchMedia = originalMatchMedia;
      });

      it('should preview the tapped result instead of opening it', () => {
        createPage();
        const emitSpy = jest.spyOn(component.resultClick, 'emit');
        componentRef.setInput('results', [result]);

        component.mapMarkerClick(marker);

        expect(component.selectedResult()).toEqual(result);
        expect(emitSpy).not.toHaveBeenCalled();
      });

      it('should close the preview on a tap on the map background', () => {
        createPage();
        componentRef.setInput('results', [result]);
        component.mapMarkerClick(marker);

        component.mapMarkerClick(undefined);

        expect(component.selectedResult()).toBeUndefined();
      });

      it('should drop the preview when the results or the view change', () => {
        createPage();
        componentRef.setInput('results', [result]);
        component.mapMarkerClick(marker);
        componentRef.setInput('results', [{ ...result }]);
        expect(component.selectedResult()).toBeUndefined();

        component.mapMarkerClick(marker);
        component.viewModeChange('list');
        expect(component.selectedResult()).toBeUndefined();
      });

      it('should open the preview in the bottom drawer on a phone', () => {
        mockMatchMedia(false);
        openMapWithResult();

        component.mapMarkerClick(marker);
        fixture.detectChanges();

        expect(query('map-snap-drawer')).toBeTruthy();
        expect(query('map-side-panel')).toBeFalsy();
        expect(component.hasSidePanel()).toBe(false);
      });

      it('should open the preview in the side panel on a wide screen', () => {
        mockMatchMedia(true);
        openMapWithResult();

        component.mapMarkerClick(marker);
        fixture.detectChanges();

        expect(query('map-side-panel')?.textContent).toContain('Margherita');
        expect(query('map-snap-drawer')).toBeFalsy();
        expect(component.hasSidePanel()).toBe(true);

        query('map-side-panel-close')?.click();
        fixture.detectChanges();
        expect(query('map-side-panel')).toBeFalsy();
      });

      it('should open the result when its preview is tapped', () => {
        mockMatchMedia(true);
        openMapWithResult();
        const emitSpy = jest.spyOn(component.resultClick, 'emit');
        component.mapMarkerClick(marker);
        fixture.detectChanges();

        (
          fixture.nativeElement.querySelector(
            '[data-testid="map-side-panel"] bt-bite ion-card',
          ) as HTMLElement
        ).click();

        expect(emitSpy).toHaveBeenCalledWith(result);
      });
    });

    it('should change between list and map views', () => {
      component.viewModeChange('map');
      expect(component.viewMode()).toBe('map');

      component.viewModeChange('unexpected');
      expect(component.viewMode()).toBe('map');
    });
  });
});
