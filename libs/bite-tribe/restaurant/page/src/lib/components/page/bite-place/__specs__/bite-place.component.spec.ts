import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component, ComponentRef, input } from '@angular/core';
import { MapComponent } from 'bite-tribe-common/map';
import { provideIonicAngular } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { of } from 'rxjs';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { BitePlaceComponent } from '../bite-place.component';
import { Bite, Spot } from 'model';

const getDistanceMock = vi.hoisted(() => vi.fn());
vi.mock('../../../../utils/get-distance', () => ({
  getDistance: (...args: unknown[]): void => getDistanceMock(...args),
}));

const getPositionMock = vi.hoisted(() => vi.fn());
vi.mock('../../../../utils/get-position', () => ({
  getPosition: (...args: unknown[]): void => getPositionMock(...args),
}));

const uniqueBitesByNameMock = vi.hoisted(() => vi.fn());
vi.mock('../../../../utils/unique-bites-by-name', () => ({
  uniqueBitesByName: (...args: unknown[]): void =>
    uniqueBitesByNameMock(...args),
}));

addNecessaryIcons();

const MockTranslocoService = {
  translate: vi.fn((key: string): string => key),
  config: {
    reRenderOnLangChange: vi.fn(),
  },
  langChanges$: of(),
};

/** Leaflet does not draw in jsdom; the page only hands the map its point. */
@Component({ selector: 'bt-map', template: '' })
class StubMapComponent {
  readonly geopoints = input<unknown>();
  readonly readonly = input<unknown>();
}

describe('BitePlaceComponent', () => {
  let component: BitePlaceComponent;
  let fixture: ComponentFixture<BitePlaceComponent>;
  let componentRef: ComponentRef<BitePlaceComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(getIonicConfig()),
        { provide: TranslocoService, useValue: MockTranslocoService },
      ],
    }).overrideComponent(BitePlaceComponent, {
      remove: { imports: [MapComponent] },
      add: { imports: [StubMapComponent] },
    });

    fixture = TestBed.createComponent(BitePlaceComponent);
    component = fixture.componentInstance;
    componentRef = fixture.componentRef;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should only count rated bites and exclude 0/null/undefined ratings', () => {
    componentRef.setInput('bites', [
      { rating: 5 },
      { rating: 0 },
      { rating: null },
      { rating: undefined },
      { rating: 3 },
    ] as Bite[]);

    expect(component.ratedBiteCount()).toBe(2);
    expect(component.averageBiteRating()).toBe(4);
  });

  it('should keep total bites count independent from rated bites count', () => {
    componentRef.setInput('bites', [
      { rating: 0 },
      { rating: undefined },
    ] as Bite[]);

    expect(component.bitesCount()).toBe(2);
    expect(component.ratedBiteCount()).toBe(0);
    expect(component.averageBiteRating()).toBe(0);
  });

  it('should resolve place name from bite only', () => {
    componentRef.setInput('bite', { place: 'Only Bite Place' } as Bite);

    expect(component.placeName()).toBe('Only Bite Place');
  });

  it('should call distance and position utils with undefined restaurant and current bite', () => {
    const bite = { place: 'Bite Place' } as Bite;
    getDistanceMock.mockReturnValue('5 km');
    getPositionMock.mockReturnValue({ lat: 10, lng: 20 });
    componentRef.setInput('bite', bite);

    expect(component.placeDistance()).toBe('5 km');
    expect(component.position()).toEqual({ lat: 10, lng: 20 });
    expect(getDistanceMock).toHaveBeenCalledWith(undefined, bite);
    expect(getPositionMock).toHaveBeenCalledWith(undefined, bite);
  });

  it('should delegate unique bite extraction and sort by price', () => {
    const bites = [
      { name: 'A', price: 20 },
      { name: 'B', price: 10 },
    ] as Bite[];
    uniqueBitesByNameMock.mockReturnValue(bites);
    componentRef.setInput('bites', bites);

    expect(component.uniqueBites()).toEqual([
      { name: 'B', price: 10 },
      { name: 'A', price: 20 },
    ]);
    expect(uniqueBitesByNameMock).toHaveBeenCalledWith(bites);
  });

  describe('bites link', () => {
    const bitesLink = (): HTMLElement | null =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
        '[data-testid="place-bites-link"]',
      );
    const bite = {
      id: 'bite-1',
      name: 'Bite',
      place: 'Bite Place',
      rating: 4,
    } as Bite;

    beforeEach(() => {
      // No position, so the map renders no marker for the mocked leaflet.
      getPositionMock.mockReturnValue(undefined);
      getDistanceMock.mockReturnValue(undefined);
    });

    it('should link the rating count to the Bites and emit the current Bite', () => {
      uniqueBitesByNameMock.mockReturnValue([bite]);
      componentRef.setInput('bite', bite);
      componentRef.setInput('bites', [bite]);
      fixture.detectChanges();

      const emitted: unknown[] = [];
      component.showBitesClick.subscribe((value) => emitted.push(value));

      bitesLink()?.click();
      expect(emitted).toEqual([bite]);
    });

    it('should show the rating line as plain text when there are no Bites', () => {
      uniqueBitesByNameMock.mockReturnValue([]);
      componentRef.setInput('bites', []);
      fixture.detectChanges();

      expect(bitesLink()).toBeNull();
    });
  });

  describe('uniqueTags', () => {
    it('should return unique tags from all bites', () => {
      componentRef.setInput('bites', [
        { tags: ['vegan', 'spicy'] },
        { tags: ['spicy', 'sweet'] },
        { tags: ['vegan'] },
      ] as Bite[]);
      expect(component.uniqueTags()).toEqual(
        expect.arrayContaining(['vegan', 'spicy', 'sweet']),
      );
      expect(component.uniqueTags()).toHaveLength(3);
    });

    it('should return empty array if no bites have tags', () => {
      componentRef.setInput('bites', [
        { name: 'Bite A' },
        { name: 'Bite B' },
      ] as Bite[]);
      expect(component.uniqueTags()).toEqual([]);
    });

    it('should return empty array if bites is undefined', () => {
      componentRef.setInput('bites', undefined);
      expect(component.uniqueTags()).toEqual([]);
    });

    it('should handle bites with undefined tags gracefully', () => {
      componentRef.setInput('bites', [
        { tags: ['sushi'] },
        { tags: undefined },
      ] as Bite[]);
      expect(component.uniqueTags()).toEqual(['sushi']);
    });

    it('should deduplicate tags across the hash prefix and case', () => {
      componentRef.setInput('bites', [
        { tags: ['Chinawok', 'cologne', 'asianfood'] },
        { tags: ['#Chinawok', '#Cologne', '#asianfood'] },
      ] as Bite[]);
      expect(component.uniqueTags()).toEqual([
        'Chinawok',
        'cologne',
        'asianfood',
      ]);
    });
  });

  describe('loading and not found (issue #2125)', () => {
    const PLACE_BITE = { id: 'b-1', place: 'Einstein au Jardin' } as Bite;
    const query = (testId: string): HTMLElement | null =>
      (fixture.nativeElement as HTMLElement).querySelector(
        `[data-testid="${testId}"]`,
      );

    beforeEach(() => {
      uniqueBitesByNameMock.mockReturnValue([]);
    });

    it('shows a skeleton, not the banner and an empty name, while the Bites load', () => {
      componentRef.setInput('bitesLoading', true);
      fixture.detectChanges();

      expect(component.isLoading()).toBe(true);
      expect(query('place-loading')).toBeTruthy();
      expect(query('place-unverified-explainer')).toBeNull();
      expect(
        (fixture.nativeElement as HTMLElement).querySelector(
          'h1:not([aria-hidden])',
        ),
      ).toBeNull();
    });

    it('shows the place with its one-line explainer once loaded', () => {
      componentRef.setInput('bite', PLACE_BITE);
      componentRef.setInput('bites', [PLACE_BITE]);
      componentRef.setInput('bitesLoading', false);
      fixture.detectChanges();

      expect(component.isLoading()).toBe(false);
      expect(query('place-loading')).toBeNull();
      expect(query('place-unverified-explainer')).toBeTruthy();
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent,
      ).toContain('Einstein au Jardin');
    });

    it('shows the not-found state with a way back instead of the skeleton', () => {
      componentRef.setInput('notFound', true);
      fixture.detectChanges();

      expect(component.isLoading()).toBe(false);
      expect(query('place-loading')).toBeNull();
      expect(query('place-not-found')).toBeTruthy();

      const backClicks: unknown[] = [];
      component.backClick.subscribe(() => backClicks.push(true));
      query('place-not-found-back')?.click();
      expect(backClicks).toHaveLength(1);
    });
  });

  /** See GitHub issue #2506. */
  describe('opened from a spot', () => {
    const spot = {
      placeId: 'g-1',
      name: 'Wengihaus',
      address: 'Gerberngasse 9, Solothurn',
      position: { latitude: 47.2, longitude: 7.5 },
    } as Spot;
    const byTestId = (id: string): HTMLElement | null =>
      (fixture.nativeElement as HTMLElement).querySelector(
        `[data-testid="${id}"]`,
      );

    beforeEach(() => {
      componentRef.setInput('spot', spot);
      componentRef.setInput('spotDistance', '30.12');
      componentRef.setInput('bites', []);
      fixture.detectChanges();
    });

    it('names, places and measures the spot without a Bite', () => {
      expect(component.isLoading()).toBe(false);
      expect(component.placeName()).toBe('Wengihaus');
      expect(component.position()).toEqual(spot.position);
      expect(component.placeDistance()).toBe('30.12');
      expect(byTestId('place-address')?.textContent).toContain(
        'Gerberngasse 9',
      );
    });

    it("offers the spot's actions", () => {
      const created = vi.fn();
      const navigated = vi.fn();
      const removed = vi.fn();
      component.createBiteClick.subscribe(created);
      component.navigateClick.subscribe(navigated);
      component.removeSpotClick.subscribe(removed);

      byTestId('spot-create-bite')?.click();
      byTestId('spot-navigate')?.click();
      byTestId('spot-remove')?.click();

      expect(created).toHaveBeenCalledTimes(1);
      expect(navigated).toHaveBeenCalledTimes(1);
      expect(removed).toHaveBeenCalledTimes(1);
    });

    it('opens the Bites at the spot from its first one', () => {
      const shown = vi.fn();
      const bite = { id: 'b', place: 'Wengihaus', rating: 4 } as Bite;
      component.showBitesClick.subscribe(shown);
      componentRef.setInput('bites', [bite]);
      fixture.detectChanges();

      byTestId('place-bites-link')?.click();

      expect(shown).toHaveBeenCalledWith(bite);
    });
  });

  it('has no actions without a spot', () => {
    componentRef.setInput('bite', { place: 'Mo' } as Bite);
    componentRef.setInput('bites', []);
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="place-actions"]',
      ),
    ).toBeNull();
  });
});
