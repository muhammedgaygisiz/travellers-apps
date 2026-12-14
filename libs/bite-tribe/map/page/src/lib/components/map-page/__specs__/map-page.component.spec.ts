import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ComponentRef, provideZonelessChangeDetection } from '@angular/core';
import { provideIonicAngular } from '@ionic/angular';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { MapPageComponent } from '../map-page.component';
import type { Bite, Restaurant, Spot } from 'model';
import { TranslocoTestingModule } from '@jsverse/transloco';
import type { Mock } from 'vitest';

addNecessaryIcons();

const createBite = (
  id: string,
  latitude: number,
  longitude: number,
  rating?: number,
): Bite => ({
  id,
  name: `Bite ${id}`,
  image: '',
  place: 'Test Place',
  price: 0,
  position: { latitude, longitude },
  rating,
});

describe('MapPageComponent', () => {
  let component: MapPageComponent;
  let fixture: ComponentFixture<MapPageComponent>;
  let componentRef: ComponentRef<MapPageComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: { 'map-food-trucks-layer': 'Food trucks' } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideZonelessChangeDetection(),
        provideIonicAngular(getIonicConfig()),
      ],
    });
    fixture = TestBed.createComponent(MapPageComponent);
    component = fixture.componentInstance;
    componentRef = fixture.componentRef;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('positions', () => {
    it('should return undefined if bites is undefined', () => {
      componentRef.setInput('bites', undefined);
      expect(component.positions()).toBeUndefined();
    });

    it('should return empty array if bites is empty', () => {
      componentRef.setInput('bites', []);
      expect(component.positions()).toEqual([]);
    });

    it('should return array of positions if bites has positions', () => {
      const bites = [createBite('1', 1, 2), createBite('2', 3, 4)];
      componentRef.setInput('bites', bites);
      expect(component.positions()).toEqual([
        { id: '1', latitude: 1, longitude: 2 },
        { id: '2', latitude: 3, longitude: 4 },
      ]);
    });

    it('should include rating if bite has rating', () => {
      const bites = [
        createBite('1', 1, 2, 5),
        createBite('2', 3, 4, 0),
        createBite('3', 5, 6),
      ];
      componentRef.setInput('bites', bites);
      expect(component.positions()).toEqual([
        { id: '1', latitude: 1, longitude: 2, rating: 5 },
        { id: '2', latitude: 3, longitude: 4 },
        { id: '3', latitude: 5, longitude: 6 },
      ]);
    });

    it('should not include rating if bite has rating = 0', () => {
      const bites = [createBite('1', 1, 2, 0)];
      componentRef.setInput('bites', bites);
      expect(component.positions()).toEqual([
        { id: '1', latitude: 1, longitude: 2 },
      ]);
    });

    it('should not include rating if bite is missing rating', () => {
      const bites = [createBite('1', 1, 2)];
      componentRef.setInput('bites', bites);
      expect(component.positions()).toEqual([
        { id: '1', latitude: 1, longitude: 2 },
      ]);
    });
  });

  describe('onMyPositionClick', () => {
    const setMap = (map: { recenterOnGps: Mock } | undefined): void => {
      (component as unknown as { map: () => unknown }).map = (): unknown => map;
    };

    it('should recenter the map on gps and emit myPositionClick', () => {
      const recenterOnGps = vi.fn();
      setMap({ recenterOnGps });
      const emitSpy = vi.spyOn(component.myPositionClick, 'emit');

      component.onMyPositionClick();

      expect(recenterOnGps).toHaveBeenCalledTimes(1);
      expect(emitSpy).toHaveBeenCalledTimes(1);
    });

    it('should still emit myPositionClick when the map is not ready', () => {
      setMap(undefined);
      const emitSpy = vi.spyOn(component.myPositionClick, 'emit');

      component.onMyPositionClick();

      expect(emitSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('onGeopointSelection', () => {
    const bites = [createBite('1', 1, 2), createBite('2', 3, 4)];

    it('should set selectedBite if bite with geopoint id is found', () => {
      componentRef.setInput('bites', bites);
      component.onGeopointSelection({ id: '1', latitude: 1, longitude: 2 });
      expect(component.selectedBite).toEqual(bites[0]);
    });

    it('should set selectedBite to undefined if bite with geopoint id is not found', () => {
      componentRef.setInput('bites', bites);
      component.onGeopointSelection({ id: '3', latitude: 5, longitude: 6 });
      expect(component.selectedBite).toBeUndefined();
    });

    it('should set selectedBite to undefined if bites is undefined', () => {
      componentRef.setInput('bites', undefined);
      component.onGeopointSelection({ id: '1', latitude: 1, longitude: 2 });
      expect(component.selectedBite).toBeUndefined();
    });

    it('should set selectedBite to undefined if bite is missing', () => {
      component.selectedBite = bites[0];
      component.onGeopointSelection(undefined);
      expect(component.selectedBite).toBeUndefined();
    });
  });

  describe('closeSelectedBite', () => {
    it('should clear the selected bite', () => {
      component.selectedBite = createBite('1', 1, 2);
      component.closeSelectedBite();
      expect(component.selectedBite).toBeUndefined();
    });
  });

  describe('keepTouchOnMap', () => {
    it('should stop a touch on the map from reaching the swipe-back gesture', () => {
      fixture.detectChanges();
      const outletListener = vi.fn();
      fixture.nativeElement.addEventListener('touchstart', outletListener);
      const map: HTMLElement = fixture.nativeElement.querySelector('bt-map');

      map.dispatchEvent(new Event('touchstart', { bubbles: true }));

      expect(outletListener).not.toHaveBeenCalled();
    });

    it('should let a touch outside the map through', () => {
      fixture.detectChanges();
      const outletListener = vi.fn();
      fixture.nativeElement.addEventListener('touchstart', outletListener);
      const content: HTMLElement =
        fixture.nativeElement.querySelector('ion-content');

      content.dispatchEvent(new Event('touchstart', { bubbles: true }));

      expect(outletListener).toHaveBeenCalledTimes(1);
    });
  });

  /** The home map's "Food trucks" layer (GitHub issue #2343). */
  describe('food trucks layer', () => {
    const vendor = (
      id: string,
      overrides: Partial<Restaurant> = {},
    ): Restaurant =>
      ({
        id,
        name: id,
        mobile: true,
        position: { latitude: 1, longitude: 1 },
        currentPosition: {
          latitude: 47.1,
          longitude: 8.1,
          mode: 'manual',
          setAtTimestamp: Date.now() - 60_000,
          staleAtTimestamp: Date.now() + 60_000,
        },
        ...overrides,
      }) as Restaurant;

    const chip = (): HTMLElement | null =>
      fixture.nativeElement.querySelector(
        '[data-testid="map-food-trucks-chip"]',
      );

    it('is not offered on a map that does not pass it', () => {
      fixture.detectChanges();

      expect(chip()).toBeNull();
    });

    it('draws no vendor while off, and its chip turns it on', () => {
      componentRef.setInput('showFoodTrucksLayer', true);
      componentRef.setInput('vendors', [vendor('taco')]);
      const emitted: boolean[] = [];
      component.foodTrucksLayerChange.subscribe((on) => emitted.push(on));
      fixture.detectChanges();

      expect(component.vendorPositions()).toEqual([]);
      expect(chip()?.getAttribute('aria-pressed')).toBe('false');

      chip()?.click();

      expect(emitted).toEqual([true]);
    });

    it('draws each vendor at its current position while on', () => {
      componentRef.setInput('showFoodTrucksLayer', true);
      componentRef.setInput('foodTrucksLayer', true);
      componentRef.setInput('vendors', [vendor('taco')]);

      expect(component.vendorPositions()).toEqual([
        { id: 'taco', latitude: 47.1, longitude: 8.1 },
      ]);
    });

    it('leaves out a vendor whose position is stale, and one that is not mobile', () => {
      componentRef.setInput('showFoodTrucksLayer', true);
      componentRef.setInput('foodTrucksLayer', true);
      componentRef.setInput('vendors', [
        vendor('stale', {
          currentPosition: {
            latitude: 47.1,
            longitude: 8.1,
            mode: 'tracked',
            setAtTimestamp: Date.now() - 20 * 60_000,
            staleAtTimestamp: Date.now() - 60_000,
          },
        }),
        vendor('fixed', { mobile: false }),
      ]);

      expect(component.vendorPositions()).toEqual([]);
    });

    it('keeps the Bites the same with the layer on or off', () => {
      componentRef.setInput('bites', [createBite('1', 1, 2)]);
      componentRef.setInput('showFoodTrucksLayer', true);
      const off = component.positions();

      componentRef.setInput('foodTrucksLayer', true);
      componentRef.setInput('vendors', [vendor('taco')]);

      expect(component.positions()).toEqual(off);
    });

    it('reports the vendor whose marker was tapped', () => {
      const taco = vendor('taco');
      componentRef.setInput('vendors', [taco]);
      const clicked: Restaurant[] = [];
      component.vendorClick.subscribe((value) => clicked.push(value));

      component.onVendorSelection({ id: 'taco', latitude: 0, longitude: 0 });
      component.onVendorSelection({ id: 'gone', latitude: 0, longitude: 0 });

      expect(clicked).toEqual([taco]);
    });
  });

  /** A trip plan's spots beside the route (GitHub issue #2504). */
  describe('spots', () => {
    const spot = {
      placeId: 'jay-fai',
      name: 'Jay Fai',
      address: 'Bangkok',
      position: { latitude: 13.75, longitude: 100.5 },
    } as Spot;
    const legend = (): HTMLElement | null =>
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="map-legend"]',
      );

    it('names only the spots on a trip without Bites', () => {
      componentRef.setInput('bites', []);
      componentRef.setInput('spots', [spot]);
      fixture.detectChanges();

      expect(legend()?.querySelector('.legend-stop')).toBeNull();
    });

    it('shows a tapped spot in the panel and closes an open Bite', () => {
      const clicked: string[] = [];
      component.spotClick.subscribe((id) => clicked.push(id));
      componentRef.setInput('spots', [spot]);
      component.selectedBite = createBite('1', 1, 1);

      component.onSpotSelection({
        id: 'jay-fai',
        latitude: 13.75,
        longitude: 100.5,
      });

      expect(component.selectedSpot).toBe(spot);
      expect(component.selectedBite).toBeUndefined();
      expect(clicked).toEqual([]);
    });
  });
});
