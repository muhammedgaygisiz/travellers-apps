import { Component, Injectable, input, output } from '@angular/core';
import { MapComponent } from 'bite-tribe-common/map';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular';
import {
  provideTransloco,
  Translation,
  TranslocoLoader,
} from '@jsverse/transloco';
import type { Geopoint, GooglePlace, Restaurant } from 'model';
import { of } from 'rxjs';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { AddSpotComponent } from '../add-spot.component';

addNecessaryIcons();

@Injectable()
class EmptyLoader implements TranslocoLoader {
  getTranslation(): ReturnType<TranslocoLoader['getTranslation']> {
    return of({} as Translation);
  }
}

/** Leaflet does not draw in jsdom; the sheet only hands the map its pins. */
@Component({ selector: 'bt-map', template: '' })
class StubMapComponent {
  readonly geopoints = input<Geopoint[]>();
  readonly gpsPosition = input<Geopoint>();
  readonly clusterMarkers = input(true);
  readonly fitToMarkers = input<unknown>();
  readonly refitOnGeopointChanges = input<unknown>();
  readonly emitMarkerClick = input<unknown>();
  readonly clickOnMarker = output<Geopoint | undefined>();
}

const place: GooglePlace = {
  placeId: 'g-1',
  name: 'Jay Fai',
  address: 'Maha Chai Rd, Bangkok',
  position: { latitude: 13.75, longitude: 100.5 },
};
const known = {
  id: 'r-1',
  name: 'Mae Manee',
  position: { latitude: 18.8, longitude: 98.98 },
  address: { street: 'Chang Phueak', city: 'Chiang Mai' },
} as Restaurant;

type Sheet = {
  view: () => string;
  pins: () => { id: string; address: string }[];
  geopoints: () => Geopoint[];
  hasResults: () => boolean;
  selectedPin: () => { id: string } | undefined;
  setView: (view: 'list' | 'map') => void;
  onSearch: (text: string) => void;
  selectPin: (geopoint: Geopoint | undefined) => void;
  pickRestaurant: (row: { name: string; restaurantId?: string }) => void;
  addSelectedPin: () => void;
  restaurantRows: () => { restaurantId?: string }[];
};

describe(AddSpotComponent.name, () => {
  let fixture: ComponentFixture<AddSpotComponent>;
  let sheet: Sheet;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular(getIonicConfig()),
        provideTransloco({
          config: {
            availableLangs: ['en'],
            defaultLang: 'en',
            missingHandler: { logMissingKey: false },
          },
          loader: EmptyLoader,
        }),
      ],
    }).overrideComponent(AddSpotComponent, {
      remove: { imports: [MapComponent] },
      add: { imports: [StubMapComponent] },
    });
    fixture = TestBed.createComponent(AddSpotComponent);
    fixture.componentRef.setInput('googlePlaces', [place]);
    fixture.componentRef.setInput('knownRestaurants', [known]);
    fixture.detectChanges();
    sheet = fixture.componentInstance as unknown as Sheet;
  });

  it('starts on the list, and on the map when asked to', () => {
    expect(sheet.view()).toBe('list');

    fixture.componentRef.setInput('initialView', 'map');
    expect(sheet.view()).toBe('map');

    sheet.setView('list');
    expect(sheet.view()).toBe('list');
  });

  it('pins the known restaurants and the Google results', () => {
    expect(sheet.pins().map(({ id }) => id)).toEqual([
      'restaurant:r-1',
      'google:g-1',
    ]);
    expect(sheet.pins()[0].address).toBe('Chang Phueak, Chiang Mai');
    expect(sheet.geopoints()[1]).toEqual({
      id: 'google:g-1',
      latitude: 13.75,
      longitude: 100.5,
    });
    expect(sheet.restaurantRows()[0].restaurantId).toBe('r-1');
    expect(sheet.hasResults()).toBe(true);
  });

  it('adds the pinned Google place or known restaurant', () => {
    const addPlace = vi.fn();
    const addRestaurant = vi.fn();
    fixture.componentInstance.addPlace.subscribe(addPlace);
    fixture.componentInstance.addRestaurant.subscribe(addRestaurant);

    sheet.selectPin({ id: 'google:g-1', latitude: 0, longitude: 0 });
    sheet.addSelectedPin();
    sheet.selectPin({ id: 'restaurant:r-1', latitude: 0, longitude: 0 });
    sheet.addSelectedPin();

    expect(addPlace).toHaveBeenCalledWith(place);
    expect(addRestaurant).toHaveBeenCalledWith('r-1');
  });

  it('adds nothing for a pin that is gone, or none', () => {
    const addPlace = vi.fn();
    fixture.componentInstance.addPlace.subscribe(addPlace);

    sheet.addSelectedPin();
    sheet.selectPin({ id: 'google:gone', latitude: 0, longitude: 0 });
    sheet.addSelectedPin();
    sheet.selectPin(undefined);

    expect(addPlace).not.toHaveBeenCalled();
    expect(sheet.selectedPin()).toBeUndefined();
  });

  it('adds a known restaurant picked from the rows, and ignores a row without id', () => {
    const addRestaurant = vi.fn();
    fixture.componentInstance.addRestaurant.subscribe(addRestaurant);

    sheet.pickRestaurant({ name: 'Mae Manee', restaurantId: 'r-1' });
    sheet.pickRestaurant({ name: 'Typed' });

    expect(addRestaurant).toHaveBeenCalledTimes(1);
  });

  it('passes a search on and drops the pin picked before it', () => {
    const search = vi.fn();
    fixture.componentInstance.searchPlaces.subscribe(search);
    sheet.selectPin({ id: 'google:g-1', latitude: 0, longitude: 0 });

    sheet.onSearch('jay fai');

    expect(search).toHaveBeenCalledWith('jay fai');
    expect(sheet.selectedPin()).toBeUndefined();
  });

  it('has no map without results', () => {
    fixture.componentRef.setInput('googlePlaces', []);
    fixture.componentRef.setInput('knownRestaurants', [
      { ...known, address: undefined },
    ]);
    expect(sheet.pins()[0].address).toBe('');

    fixture.componentRef.setInput('knownRestaurants', []);
    expect(sheet.hasResults()).toBe(false);
  });
});
