import { Component, input, output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { MapComponent } from 'bite-tribe-common/map';
import type { Bite, Geopoint, Spot } from 'model';
import { addNecessaryIcons, getIonicConfig } from 'utils';
import { MapPageComponent } from '../map-page.component';

addNecessaryIcons();

/** Leaflet does not draw in jsdom; the legend only needs the inputs. */
@Component({ selector: 'bt-map', template: '' })
class StubMapComponent {
  readonly enableZoom = input<unknown>();
  readonly geopoints = input<unknown>();
  readonly markerLabels = input<unknown>();
  readonly showRoute = input<unknown>();
  readonly clusterMarkers = input<unknown>();
  readonly gpsPosition = input<unknown>();
  readonly vendors = input<unknown>();
  readonly spots = input<unknown>();
  readonly dishes = input<unknown>();
  readonly readonly = input<unknown>();
  readonly emitMarkerClick = input<unknown>();
  readonly clickOnMarker = output<Geopoint | undefined>();
  readonly clickOnVendor = output<Geopoint>();
  readonly clickOnSpot = output<Geopoint>();
  readonly clickOnDish = output<Geopoint>();
}

/** The legend of a map with spots (GitHub issue #2504). */
describe('MapPageComponent legend', () => {
  let fixture: ComponentFixture<MapPageComponent>;
  const spot = {
    placeId: 'jay-fai',
    name: 'Jay Fai',
    address: 'Bangkok',
    position: { latitude: 13.75, longitude: 100.5 },
  } as Spot;
  const pin = { id: 'jay-fai', latitude: 13.75, longitude: 100.5 };
  const bite = {
    id: '1',
    name: 'Pad thai',
    position: { latitude: 13.75, longitude: 100.5 },
  } as Bite;

  const legend = (): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="map-legend"]',
    );

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideIonicAngular(getIonicConfig())],
    }).overrideComponent(MapPageComponent, {
      remove: { imports: [MapComponent] },
      add: { imports: [StubMapComponent] },
    });
    fixture = TestBed.createComponent(MapPageComponent);
  });

  it('has no legend without spots', () => {
    fixture.componentRef.setInput('bites', [bite]);
    fixture.detectChanges();

    expect(legend()).toBeNull();
  });

  it('shows a legend with the route and the spots', () => {
    fixture.componentRef.setInput('bites', [bite]);
    fixture.componentRef.setInput('spots', [spot]);
    fixture.componentRef.setInput('showRoute', true);
    fixture.detectChanges();

    expect(legend()?.querySelector('.legend-stop')).not.toBeNull();
    expect(legend()?.querySelector('.legend-spot')).not.toBeNull();
  });

  it('names only the spots beside Bites that are no route', () => {
    fixture.componentRef.setInput('bites', [bite]);
    fixture.componentRef.setInput('spots', [spot]);
    fixture.detectChanges();

    expect(legend()?.querySelector('.legend-stop')).toBeNull();
    expect(legend()?.querySelector('.legend-spot')).not.toBeNull();
  });

  /** See GitHub issue #2506. */
  it('names the saved dishes still to try beside the route', () => {
    fixture.componentRef.setInput('bites', [bite]);
    fixture.componentRef.setInput('dishes', [bite]);
    fixture.componentRef.setInput('showRoute', true);
    fixture.detectChanges();

    expect(legend()?.querySelector('.legend-stop')).not.toBeNull();
    expect(legend()?.querySelector('.legend-spot')).toBeNull();
    expect(legend()?.querySelector('.legend-dish')).not.toBeNull();
  });

  it('opens a tapped dish pin in the side panel, like a Bite marker', () => {
    fixture.componentRef.setInput('dishes', [bite]);
    fixture.detectChanges();

    fixture.componentInstance.onDishSelection({
      id: '1',
      latitude: 13.75,
      longitude: 100.5,
    });

    expect(fixture.componentInstance.selectedBite).toBe(bite);
  });

  /** See GitHub issue #2506. */
  it('opens a tapped spot pin in the side panel, and its card reports it', () => {
    const clicked: string[] = [];
    fixture.componentInstance.spotClick.subscribe((id) => clicked.push(id));
    fixture.componentRef.setInput('spots', [spot]);
    fixture.detectChanges();

    fixture.componentInstance.onSpotSelection(pin);

    expect(fixture.componentInstance.selectedSpot).toBe(spot);
    expect(fixture.componentInstance.selectedBite).toBeUndefined();
    expect(clicked).toEqual([]);

    fixture.componentInstance.onGeopointSelection(undefined);
    expect(fixture.componentInstance.selectedSpot).toBeUndefined();
  });
});
