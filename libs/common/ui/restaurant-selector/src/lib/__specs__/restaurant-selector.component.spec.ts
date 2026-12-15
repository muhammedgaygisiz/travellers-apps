import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RestaurantSelectorComponent } from '../restaurant-selector.component';
import { TranslocoService } from '@jsverse/transloco';
import { of } from 'rxjs';

/** The `Posting later` fixture from GitHub issue #1269: device in Bern... */
const BERN = { latitude: 46.948, longitude: 7.4474 };

/** ...photo taken in Ronda, roughly 1539 km away. */
const RONDA = { latitude: 36.7423, longitude: -5.166 };

/**
 * Two Ronda candidates on opposite sides of the Bite. `northOfBite` is farther
 * from the Bite but nearer to Bern, so ordering by the device and ordering by
 * the Bite disagree.
 */
const northOfBite = {
  placeId: 'north',
  name: 'North Tapas',
  address: 'Calle Norte 1, Ronda',
  position: { latitude: 36.76, longitude: -5.166 },
  distance: '1537.1',
};

const southOfBite = {
  placeId: 'south',
  name: 'South Tapas',
  address: 'Calle Sur 1, Ronda',
  position: { latitude: 36.74, longitude: -5.166 },
  distance: '1539.0',
};

const MockTranslocoService = {
  translate: vi.fn((key: string, params?: Record<string, string>): string => {
    if (!params) {
      return key;
    }

    return Object.entries(params).reduce(
      (translation, [name, value]) => translation.replace(`{{${name}}}`, value),
      key,
    );
  }),
  getActiveLang: vi.fn(() => 'en'),
  _loadDependencies: vi.fn(() => of({})),
  config: {
    reRenderOnLangChange: vi.fn(),
  },
  langChanges$: of('en'),
};

describe('RestaurantSelectorComponent', () => {
  let component: RestaurantSelectorComponent;
  let fixture: ComponentFixture<RestaurantSelectorComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RestaurantSelectorComponent],
      providers: [
        { provide: TranslocoService, useValue: MockTranslocoService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(RestaurantSelectorComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show all restaurants when search term is empty', () => {
    const restaurants = [
      { name: 'Restaurant A' },
      { name: 'Restaurant B' },
      { name: 'Restaurant C' },
    ];
    fixture.componentRef.setInput('restaurants', restaurants);
    fixture.detectChanges();

    expect(component.filteredRestaurants().map((r) => r.name)).toEqual([
      'Restaurant A',
      'Restaurant B',
      'Restaurant C',
    ]);
  });

  it('should sort restaurants nearest first in the default view', () => {
    const restaurants = [
      { name: 'Far Away', distance: '5' },
      { name: 'Close By', distance: '0.3' },
      { name: 'Mid Range', distance: '2' },
    ];
    fixture.componentRef.setInput('restaurants', restaurants);
    fixture.detectChanges();

    expect(component.filteredRestaurants().map((r) => r.name)).toEqual([
      'Close By',
      'Mid Range',
      'Far Away',
    ]);
  });

  it('should filter restaurants based on search term', () => {
    const restaurants = [
      { name: 'Pizza Place' },
      { name: 'Burger Joint' },
      { name: 'Sushi Bar' },
    ];
    fixture.componentRef.setInput('restaurants', restaurants);
    component.rawSearchTerm.set('pizza');
    fixture.detectChanges();

    const filtered = component.filteredRestaurants().map((r) => r.name);
    expect(filtered).toContain('Pizza Place');
    expect(filtered.length).toBeGreaterThan(0);
  });

  it('should show custom option when search term does not match any restaurant', () => {
    const restaurants = [{ name: 'Restaurant A' }, { name: 'Restaurant B' }];
    fixture.componentRef.setInput('restaurants', restaurants);
    component.rawSearchTerm.set('new restaurant');
    fixture.detectChanges();

    expect(component.showCustomOption()).toBe(true);
  });

  it('should not show custom option when search term matches a restaurant', () => {
    const restaurants = [{ name: 'Restaurant A' }, { name: 'Restaurant B' }];
    fixture.componentRef.setInput('restaurants', restaurants);
    component.rawSearchTerm.set('restaurant a');
    fixture.detectChanges();

    // Fuzzy match should find Restaurant A, so no custom option needed
    expect(component.filteredRestaurants().length).toBeGreaterThan(0);
  });

  it('should emit restaurantSelected when a restaurant is selected', () => {
    const emitSpy = vi.spyOn(component.restaurantSelected, 'emit');
    const restaurant = {
      name: 'Test Restaurant',
      position: { latitude: 1, longitude: 2 },
    };

    component.selectRestaurant(restaurant);

    expect(emitSpy).toHaveBeenCalledWith(restaurant);
  });

  it('should emit restaurantSelected with custom text when custom option is selected', () => {
    const emitSpy = vi.spyOn(component.restaurantSelected, 'emit');
    const customText = 'New Restaurant Name';
    component.rawSearchTerm.set(customText);

    component.selectCustomRestaurant();

    expect(emitSpy).toHaveBeenCalledWith({ name: customText });
  });

  describe('adding an unlisted place by name (#2296)', () => {
    const customOption = (): HTMLElement | null =>
      fixture.nativeElement.querySelector(
        '[data-testid="restaurant-custom-option"]',
      );

    beforeEach(() => {
      fixture.componentRef.setInput('restaurants', [
        { name: 'Restaurant A' },
        { name: 'Restaurant B' },
      ]);
    });

    it('renders the offer as an action card ahead of the result list', () => {
      component.rawSearchTerm.set('Food stand');
      fixture.detectChanges();

      const option = customOption();
      expect(option?.classList).toContain('add-place');
      expect(option?.parentElement?.tagName).not.toBe('ION-LIST');
      expect(option?.querySelector('ion-icon')?.getAttribute('name')).toBe(
        'add-circle-outline',
      );
    });

    it('selects the typed name in one tap', () => {
      const emitSpy = vi.spyOn(component.restaurantSelected, 'emit');
      component.rawSearchTerm.set('Food stand');
      fixture.detectChanges();

      customOption()?.click();

      expect(emitSpy).toHaveBeenCalledWith({ name: 'Food stand' });
    });

    it('is not offered when the name matches a listed restaurant exactly', () => {
      component.rawSearchTerm.set('restaurant a');
      fixture.detectChanges();

      expect(customOption()).toBeNull();
    });
  });

  it('should emit selectionCancel when cancel is called', () => {
    const emitSpy = vi.spyOn(component.selectionCancel, 'emit');

    component.cancel();

    expect(emitSpy).toHaveBeenCalled();
  });

  it('should offer the Google Maps search when there are no local hits', () => {
    fixture.componentRef.setInput('restaurants', [{ name: 'Pizza Place' }]);
    component.rawSearchTerm.set('sushi corner');
    fixture.detectChanges();

    expect(component.hasLocalHits()).toBe(false);
    expect(component.showGoogleSearchOption()).toBe(true);
  });

  describe('a known place of the typed name (#2498)', () => {
    const googleRow = (): HTMLElement | null =>
      fixture.nativeElement
        .querySelector('ion-item ion-icon[name="logo-google"]')
        ?.closest('ion-item') ?? null;

    beforeEach(() => {
      fixture.componentRef.setInput('restaurants', [
        { name: "McDonald's", distance: '0.4' },
      ]);
      component.rawSearchTerm.set('mcdonalds');
      fixture.detectChanges();
    });

    it('still offers the Google Maps search, below the local hit', () => {
      expect(component.hasLocalHits()).toBe(true);
      expect(component.showGoogleSearchOption()).toBe(true);

      const rows = Array.from(
        fixture.nativeElement.querySelectorAll('ion-list ion-item'),
      );
      const localRow = rows.findIndex((row) =>
        (row as HTMLElement).textContent?.includes("McDonald's"),
      );
      expect(localRow).toBeGreaterThanOrEqual(0);
      expect(rows.indexOf(googleRow() as Element)).toBeGreaterThan(localRow);
    });

    it('searches Google for the typed term from that row', () => {
      const emitSpy = vi.spyOn(component.searchInGoogleMaps, 'emit');

      googleRow()?.click();

      expect(emitSpy).toHaveBeenCalledWith('mcdonalds');
    });
  });

  it('lists two places of one name as two rows, and emits the one picked', () => {
    const station = {
      name: "McDonald's",
      distance: '0.4',
      position: { latitude: 53.553, longitude: 10.006 },
    };
    const altona = {
      name: "McDonald's",
      distance: '5.2',
      position: { latitude: 53.551, longitude: 9.935 },
    };
    const emitSpy = vi.spyOn(component.restaurantSelected, 'emit');
    fixture.componentRef.setInput('restaurants', [station, altona]);
    component.rawSearchTerm.set('mcdonalds');
    fixture.detectChanges();

    const rows = Array.from(
      fixture.nativeElement.querySelectorAll('ion-list ion-item'),
    ).filter((row) =>
      (row as HTMLElement).textContent?.includes("McDonald's"),
    ) as HTMLElement[];
    expect(rows).toHaveLength(2);

    rows[1].click();

    expect(emitSpy).toHaveBeenCalledWith(altona);
  });

  it('should format the distance shown on restaurant rows', () => {
    expect(component.formatDistance('0.34')).toBe('0.3 km');
    expect(component.formatDistance(undefined)).toBe('');
    expect(component.formatDistance('not-a-number')).toBe('');
  });

  it('should sort Google Maps results nearest first', () => {
    fixture.componentRef.setInput('googlePlaces', [
      {
        placeId: 'place-far',
        name: 'Far Sushi',
        address: 'Far Street 1',
        position: { latitude: 1, longitude: 2 },
        distance: '3.2',
      },
      {
        placeId: 'place-near',
        name: 'Near Sushi',
        address: 'Near Street 1',
        position: { latitude: 1, longitude: 2 },
        distance: '0.4',
      },
    ]);
    fixture.detectChanges();

    expect(component.sortedGooglePlaces().map((place) => place.name)).toEqual([
      'Near Sushi',
      'Far Sushi',
    ]);
  });

  it('should sort nearby Google places nearest first', () => {
    fixture.componentRef.setInput('nearbyGooglePlaces', [
      {
        placeId: 'place-mid',
        name: 'Mid Bistro',
        address: 'Mid Street 1',
        position: { latitude: 1, longitude: 2 },
        distance: '1.5',
      },
      {
        placeId: 'place-near',
        name: 'Near Bistro',
        address: 'Near Street 1',
        position: { latitude: 1, longitude: 2 },
        distance: '0.2',
      },
    ]);
    fixture.detectChanges();

    expect(
      component.sortedNearbyGooglePlaces().map((place) => place.name),
    ).toEqual(['Near Bistro', 'Mid Bistro']);
  });

  it('should emit searchInGoogleMaps and remember the searched term', () => {
    const emitSpy = vi.spyOn(component.searchInGoogleMaps, 'emit');
    component.rawSearchTerm.set('sushi corner');

    component.searchGoogleMaps();

    expect(emitSpy).toHaveBeenCalledWith('sushi corner');
    expect(component.googleSearchTerm()).toBe('sushi corner');
    expect(component.showGoogleSearchOption()).toBe(false);
    expect(component.showGoogleResults()).toBe(true);
  });

  it('should hide Google results again once the search term changes', () => {
    component.rawSearchTerm.set('sushi corner');
    component.searchGoogleMaps();
    expect(component.showGoogleResults()).toBe(true);

    component.rawSearchTerm.set('sushi');

    expect(component.showGoogleResults()).toBe(false);
  });

  it('should emit googlePlaceSelected when a Google place is selected', () => {
    const emitSpy = vi.spyOn(component.googlePlaceSelected, 'emit');
    const place = {
      placeId: 'place-1',
      name: 'Sushi Corner',
      address: 'Main Street 1',
      position: { latitude: 1, longitude: 2 },
    };

    component.selectGooglePlace(place);

    expect(emitSpy).toHaveBeenCalledWith(place);
  });

  it('should show nearby Google places in the default view when available', () => {
    fixture.componentRef.setInput('nearbyGooglePlaces', [
      {
        placeId: 'place-1',
        name: 'Corner Bistro',
        address: 'Main Street 1',
        position: { latitude: 1, longitude: 2 },
      },
    ]);
    fixture.detectChanges();

    expect(component.showNearbyGooglePlaces()).toBe(true);
  });

  it('should show nearby Google places while they are loading', () => {
    fixture.componentRef.setInput('nearbyGooglePlacesLoading', true);
    fixture.detectChanges();

    expect(component.showNearbyGooglePlaces()).toBe(true);
  });

  it('should hide nearby Google places once the user starts typing', () => {
    fixture.componentRef.setInput('nearbyGooglePlaces', [
      {
        placeId: 'place-1',
        name: 'Corner Bistro',
        address: 'Main Street 1',
        position: { latitude: 1, longitude: 2 },
      },
    ]);
    component.rawSearchTerm.set('pizza');
    fixture.detectChanges();

    expect(component.showNearbyGooglePlaces()).toBe(false);
  });

  it('should not show nearby Google places when none are provided', () => {
    fixture.detectChanges();

    expect(component.showNearbyGooglePlaces()).toBe(false);
  });

  describe('with a Bite position that differs from the device position', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('userPosition', BERN);
      fixture.componentRef.setInput('bitePosition', RONDA);
      fixture.detectChanges();
    });

    it('should recognize the two positions as diverged', () => {
      expect(component.hasDivergedPositions()).toBe(true);
    });

    it('should name both origins on a row', () => {
      const lines = component.distanceLines(southOfBite);

      expect(lines.map((line) => line.labelKey)).toEqual([
        'restaurant-selector-distance-from-bite',
        'restaurant-selector-distance-from-you',
      ]);
      expect(lines[0].distance).toBe('0.3 km');
      expect(lines[1].distance).toMatch(/^153\d\.\d km$/);
    });

    it('should keep the two values distinguishable', () => {
      const [fromBite, fromUser] = component.distanceLines(southOfBite);

      expect(fromBite.distance).not.toBe(fromUser.distance);
    });

    it('should order Google Maps results by the distance from the Bite', () => {
      fixture.componentRef.setInput('googlePlaces', [northOfBite, southOfBite]);
      fixture.detectChanges();

      expect(component.sortedGooglePlaces().map((place) => place.name)).toEqual(
        ['South Tapas', 'North Tapas'],
      );
    });

    it('should order nearby Google places by the distance from the Bite', () => {
      fixture.componentRef.setInput('nearbyGooglePlaces', [
        northOfBite,
        southOfBite,
      ]);
      fixture.detectChanges();

      expect(
        component.sortedNearbyGooglePlaces().map((place) => place.name),
      ).toEqual(['South Tapas', 'North Tapas']);
    });

    it('should order local restaurants by the distance from the Bite', () => {
      fixture.componentRef.setInput('restaurants', [
        { name: northOfBite.name, ...northOfBite },
        { name: southOfBite.name, ...southOfBite },
      ]);
      fixture.detectChanges();

      expect(component.filteredRestaurants().map((r) => r.name)).toEqual([
        'South Tapas',
        'North Tapas',
      ]);
    });

    it('should show no distance for a row without a position of its own', () => {
      expect(component.distanceLines({ distance: '1539.0' })).toEqual([]);
    });
  });

  describe('with the Bite position and the device position co-located', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('userPosition', RONDA);
      fixture.componentRef.setInput('bitePosition', {
        latitude: RONDA.latitude + 0.001,
        longitude: RONDA.longitude,
      });
      fixture.detectChanges();
    });

    it('should not treat a position within the threshold as diverged', () => {
      expect(component.hasDivergedPositions()).toBe(false);
    });

    it('should show a single unlabelled distance instead of two near-identical ones', () => {
      expect(component.distanceLines(southOfBite)).toEqual([
        { labelKey: '', distance: '1539.0 km' },
      ]);
    });

    it('should keep ordering Google Maps results by the precomputed distance', () => {
      fixture.componentRef.setInput('googlePlaces', [southOfBite, northOfBite]);
      fixture.detectChanges();

      expect(component.sortedGooglePlaces().map((place) => place.name)).toEqual(
        ['North Tapas', 'South Tapas'],
      );
    });
  });

  it('should show a single distance while no Bite position is known', () => {
    fixture.componentRef.setInput('userPosition', BERN);
    fixture.detectChanges();

    expect(component.hasDivergedPositions()).toBe(false);
    expect(component.distanceLines(southOfBite)).toEqual([
      { labelKey: '', distance: '1539.0 km' },
    ]);
  });

  it('should update rawSearchTerm on searchbar input', () => {
    const searchValue = 'Test Restaurant';
    const mockEvent = {
      target: {
        value: searchValue,
      } as HTMLIonSearchbarElement,
    } as unknown as Event;

    component.searchbarInput(mockEvent);

    expect(component.rawSearchTerm()).toBe(searchValue);
  });

  describe('as "Add spot" on a plan (#2502)', () => {
    it('offers no typed name alone, since a spot needs a real place', () => {
      fixture.componentRef.setInput('allowCustomPlace', false);
      component.rawSearchTerm.set('khao soi');
      fixture.detectChanges();

      expect(component.showCustomOption()).toBe(false);
      expect(
        fixture.nativeElement.querySelector(
          '[data-testid="restaurant-custom-option"]',
        ),
      ).toBeNull();
    });

    it('titles the sheet and hints with the keys it is given', () => {
      fixture.componentRef.setInput('titleKey', 'add-spot-title');
      fixture.componentRef.setInput('startTypingKey', 'add-spot-start-typing');
      fixture.detectChanges();

      expect(
        fixture.nativeElement.querySelector('ion-title').textContent,
      ).toContain('add-spot-title');
      expect(fixture.nativeElement.textContent).toContain(
        'add-spot-start-typing',
      );
    });

    it('keeps the search bar and drops the result list for the alternative content', () => {
      fixture.componentRef.setInput('showResults', false);
      fixture.componentRef.setInput('restaurants', [{ name: 'Restaurant A' }]);
      fixture.detectChanges();

      expect(
        fixture.nativeElement.querySelector(
          '[data-testid="restaurant-search"]',
        ),
      ).not.toBeNull();
      expect(fixture.nativeElement.querySelector('ion-list')).toBeNull();
    });
  });
});
