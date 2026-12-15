import { Component, input, output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { MapComponent } from 'bite-tribe-common/map';
import type { Bite, Geopoint } from 'model';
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
  readonly readonly = input<unknown>();
  readonly emitMarkerClick = input<unknown>();
  readonly clickOnMarker = output<Geopoint | undefined>();
  readonly clickOnVendor = output<Geopoint>();
  readonly clickOnSpot = output<Geopoint>();
}

/** The trip map's legend (GitHub issue #2504). */
describe('MapPageComponent legend', () => {
  let fixture: ComponentFixture<MapPageComponent>;
  const spot = { id: 'jay-fai', latitude: 13.75, longitude: 100.5 };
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
    fixture.detectChanges();

    expect(legend()?.querySelector('.legend-stop')).not.toBeNull();
    expect(legend()?.querySelector('.legend-spot')).not.toBeNull();
  });
});
