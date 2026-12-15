import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ComponentRef } from '@angular/core';
import { MapComponent } from '../map.component';
import { Geopoint } from 'model';
import { DEFAULT_ZOOM } from '../model/default-zoom';
import L from 'leaflet';
import SpyInstance = MockInstance;
import type { Mock, MockInstance } from 'vitest';

interface MockMarker {
  on: Mock;
  options: L.MarkerOptions;
}

const mockMap = {
  setView: vi.fn(),
  getZoom: vi.fn().mockReturnValue(DEFAULT_ZOOM),
  fitBounds: vi.fn(),
  remove: vi.fn(),
  on: vi.fn(),
  removeLayer: vi.fn(),
  invalidateSize: vi.fn(),
};

const zoomToGpsOrDefaultMock = vi.hoisted(() => vi.fn());
vi.mock('../utils/zoom-to-gps-or-default', () => ({
  zoomToGpsOrDefault: (...args: unknown[]): void =>
    zoomToGpsOrDefaultMock(...args),
}));

const fitMapToMarkersMock = vi.hoisted(() => vi.fn());
vi.mock('../utils/fit-map-to-markers', () => ({
  fitMapToMarkers: (...args: unknown[]): void => fitMapToMarkersMock(...args),
}));

const geopointsToMarkersMock = vi.hoisted(() => vi.fn());
vi.mock('../utils/geopoints-to-markers', () => ({
  geopointsToMarkers: (...args: unknown[]): void =>
    geopointsToMarkersMock(...args),
}));

const clearMarkersMock = vi.hoisted(() => vi.fn());
vi.mock('../utils/clear-markers', () => ({
  clearMarkers: (...args: unknown[]): void => clearMarkersMock(...args),
}));

const createMapMock = vi.hoisted(() => vi.fn());
vi.mock('../utils/create-map', () => ({
  createMap: (...args: unknown[]): void => createMapMock(...args),
}));

const createOpenstreetmapLayerMock = vi.hoisted(() => vi.fn());
vi.mock('../utils/create-openstreetmap-layer', () => ({
  createOpenstreetmapLayer: (...args: unknown[]): void =>
    createOpenstreetmapLayerMock(...args),
}));

const zoomToMarkersMock = vi.hoisted(() => vi.fn());
vi.mock('../utils/zoom-to-markers', () => ({
  zoomToMarkers: (...args: unknown[]): void => zoomToMarkersMock(...args),
}));

const zoomToGeopointMock = vi.hoisted(() => vi.fn());
vi.mock('../utils/zoom-to-geopoint', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  zoomToGeopoint: (...args: unknown[]): void => zoomToGeopointMock(...args),
}));

const focusMarkerMock = vi.hoisted(() => vi.fn());
vi.mock('../utils/focus-marker', () => ({
  focusMarker: (...args: unknown[]): void => focusMarkerMock(...args),
}));

const addGpsMarkerMock = vi.hoisted(() => vi.fn());
vi.mock('../utils/add-gps-marker', () => ({
  addGpsMarker: (...args: unknown[]): void => addGpsMarkerMock(...args),
}));

const drawRouteMock = vi.hoisted(() => vi.fn());
vi.mock('../utils/draw-route', () => ({
  drawRoute: (...args: unknown[]): unknown => drawRouteMock(...args),
}));

const removeGpsMarkerMock = vi.hoisted(() => vi.fn());
vi.mock('../utils/remove-gps-marker', () => ({
  removeGpsMarker: (...args: unknown[]): void => removeGpsMarkerMock(...args),
}));

const addVendorLayerMock = vi.hoisted(() => vi.fn());
vi.mock('../utils/add-vendor-layer', () => ({
  addVendorLayer: (...args: unknown[]): unknown => addVendorLayerMock(...args),
}));
const addSpotLayerMock = vi.hoisted(() => vi.fn());
vi.mock('../utils/add-spot-layer', () => ({
  addSpotLayer: (...args: unknown[]): unknown => addSpotLayerMock(...args),
}));

describe('MapComponent', () => {
  let component: MapComponent;
  let fixture: ComponentFixture<MapComponent>;
  let componentRef: ComponentRef<MapComponent>;

  const mockGeopoint: Geopoint = { latitude: 51.505, longitude: -0.09 };
  const mockMultipleGeopoints: Geopoint[] = [
    { latitude: 51.505, longitude: -0.09 },
    { latitude: 52.505, longitude: -1.09 },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MapComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(MapComponent);
    component = fixture.componentInstance;
    componentRef = fixture.componentRef;

    createOpenstreetmapLayerMock.mockReturnValue({ addTo: vi.fn() });
    createMapMock.mockReturnValue(mockMap);
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('isReadonly', () => {
    it('should return true if readonly input is true', () => {
      componentRef.setInput('readonly', true);
      componentRef.setInput('geopoints', []);
      expect(component.isReadonly()).toBe(true);
    });

    it('should return true if more than one geopoint is provided', () => {
      componentRef.setInput('readonly', false);
      componentRef.setInput('geopoints', mockMultipleGeopoints);
      expect(component.isReadonly()).toBe(true);
    });

    it('should return false if readonly input is false and one or no geopoint is provided', () => {
      componentRef.setInput('readonly', false);
      componentRef.setInput('geopoints', [mockGeopoint]);
      expect(component.isReadonly()).toBe(false);

      componentRef.setInput('geopoints', []);
      expect(component.isReadonly()).toBe(false);
    });
  });

  describe('enableZoom', () => {
    let mapDiv: HTMLDivElement;

    beforeEach(() => {
      mapDiv = document.createElement('div');
      mapDiv.setAttribute('data-testid', 'map');
      fixture.nativeElement.appendChild(mapDiv);
      createMapMock.mockClear();
    });

    it('should pass enableZoom as true to createMap by default', () => {
      fixture.detectChanges();

      expect(createMapMock).toHaveBeenCalledWith(
        expect.any(Object),
        true,
        true,
      );
    });

    it('should pass enableZoom as true when explicitly set to true', () => {
      componentRef.setInput('enableZoom', true);
      fixture.detectChanges();

      expect(createMapMock).toHaveBeenCalledWith(
        expect.any(Object),
        true,
        true,
      );
    });

    it('should pass enableZoom as false when set to false', () => {
      componentRef.setInput('enableZoom', false);
      fixture.detectChanges();

      expect(createMapMock).toHaveBeenCalledWith(
        expect.any(Object),
        false,
        true,
      );
    });
  });

  describe('createMapEffect', () => {
    let mapDiv: HTMLDivElement;
    let emitMarkerClickSpy: SpyInstance;

    beforeEach(() => {
      mapDiv = document.createElement('div');
      mapDiv.setAttribute('data-testid', 'map');
      fixture.nativeElement.appendChild(mapDiv);
      mockMap.on.mockClear();
      createMapMock.mockClear();
      createOpenstreetmapLayerMock.mockClear();
      emitMarkerClickSpy = vi
        .spyOn(component.clickOnMarker, 'emit')
        .mockImplementation(() => undefined);
    });

    it('should create map and add OSM layer on first render', () => {
      fixture.detectChanges();

      expect(createMapMock).toHaveBeenCalledTimes(1);
      expect(createOpenstreetmapLayerMock).toHaveBeenCalledTimes(1);
    });

    it('should not recreate map if it already exists', () => {
      fixture.detectChanges(); // First render
      fixture.detectChanges(); // Second render

      expect(createMapMock).toHaveBeenCalledTimes(1);
    });

    it('should update markers and zoom if geopoints are provided', () => {
      componentRef.setInput('geopoints', [mockGeopoint]);
      componentRef.setInput('gpsPosition', null);

      fixture.detectChanges();

      expect(geopointsToMarkersMock).toHaveBeenCalled();
      expect(zoomToMarkersMock).toHaveBeenCalled();
    });

    it('should call zoomToGpsOrDefault if no geopoints are provided', () => {
      componentRef.setInput('geopoints', []);
      componentRef.setInput('gpsPosition', mockGeopoint);

      fixture.detectChanges();

      expect(zoomToGpsOrDefaultMock).toHaveBeenCalled();
    });

    it('should add click event if not readonly', () => {
      componentRef.setInput('readonly', false);
      componentRef.setInput('geopoints', [mockGeopoint]);

      fixture.detectChanges();

      expect(mockMap.on).toHaveBeenCalledWith('click', expect.any(Function));
    });

    describe('addMapClickEvent via createMapEffect', () => {
      let mapDiv: HTMLDivElement;
      let mockClickEvent: { latlng: { lat: number; lng: number } };
      let emitClickOnMapSpy: SpyInstance;
      let emitClickOnMarkerSpy: SpyInstance;

      beforeEach(() => {
        mapDiv = document.createElement('div');
        mapDiv.setAttribute('data-testid', 'map');
        fixture.nativeElement.appendChild(mapDiv);

        mockClickEvent = {
          latlng: {
            lat: 51.505,
            lng: -0.09,
          },
        };

        emitClickOnMapSpy = vi
          .spyOn(component.clickOnMap, 'emit')
          .mockImplementation(() => undefined);
        emitClickOnMarkerSpy = vi
          .spyOn(component.clickOnMarker, 'emit')
          .mockImplementation(() => undefined);

        mockMap.on.mockClear();
        focusMarkerMock.mockClear();
        geopointsToMarkersMock.mockClear();
        clearMarkersMock.mockClear();
      });

      it('should add click event listener to map', () => {
        fixture.detectChanges();

        expect(mockMap.on).toHaveBeenCalledWith('click', expect.any(Function));
      });

      it('should emit clickOnMarker with undefined when map is clicked', () => {
        fixture.detectChanges();

        const clickHandler = mockMap.on.mock.calls[0][1];
        clickHandler(mockClickEvent);

        expect(emitClickOnMarkerSpy).toHaveBeenCalledWith(undefined);
        expect(focusMarkerMock).toHaveBeenCalledWith(
          undefined,
          [],
          expect.any(Object),
        );
      });

      it('should emit clickOnMap and update markers when not readonly', () => {
        componentRef.setInput('readonly', false);
        componentRef.setInput('geopoints', []);
        fixture.detectChanges();

        const clickHandler = mockMap.on.mock.calls[0][1];
        clickHandler(mockClickEvent);

        const expectedPosition = {
          latitude: 51.505,
          longitude: -0.09,
        };

        expect(emitClickOnMapSpy).toHaveBeenCalledWith(expectedPosition);
        expect(geopointsToMarkersMock).toHaveBeenCalledWith(
          [expectedPosition],
          {},
          {},
        );
      });

      it('should not emit clickOnMap when readonly', () => {
        componentRef.setInput('readonly', true);
        fixture.detectChanges();

        const clickHandler = mockMap.on.mock.calls[0][1];
        clickHandler(mockClickEvent);

        expect(emitClickOnMapSpy).not.toHaveBeenCalled();
        expect(geopointsToMarkersMock).not.toHaveBeenCalled();
      });

      it('should convert click coordinates to geopoint correctly', () => {
        const customClickEvent = {
          latlng: {
            lat: 40.7128,
            lng: -74.006,
          },
        };

        componentRef.setInput('readonly', false);
        componentRef.setInput('geopoints', []);
        fixture.detectChanges();

        const clickHandler = mockMap.on.mock.calls[0][1];
        clickHandler(customClickEvent);

        const expectedPosition = {
          latitude: 40.7128,
          longitude: -74.006,
        };

        expect(emitClickOnMapSpy).toHaveBeenCalledWith(expectedPosition);
        expect(geopointsToMarkersMock).toHaveBeenCalledWith(
          [expectedPosition],
          {},
          {},
        );
      });

      it('should clear existing markers when map is clicked and not readonly', () => {
        componentRef.setInput('readonly', false);
        componentRef.setInput('geopoints', []);
        fixture.detectChanges();

        const clickHandler = mockMap.on.mock.calls[0][1];
        clickHandler(mockClickEvent);

        expect(clearMarkersMock).toHaveBeenCalledTimes(1);
      });
    });

    describe('addMarkerClickEvent via createMapEffect', () => {
      let mapDiv: HTMLDivElement;
      let mockMarker1: MockMarker;
      let mockMarker2: MockMarker;

      beforeEach(() => {
        mapDiv = document.createElement('div');
        mapDiv.setAttribute('data-testid', 'map');
        fixture.nativeElement.appendChild(mapDiv);

        mockMarker1 = {
          on: vi.fn(),
          options: { title: 'marker1' },
        };
        mockMarker2 = {
          on: vi.fn(),
          options: { title: 'marker2' },
        };

        emitMarkerClickSpy = vi
          .spyOn(component.clickOnMarker, 'emit')
          .mockImplementation(() => undefined);

        geopointsToMarkersMock.mockImplementation(() => {
          component['markers'] = [
            mockMarker1 as unknown as L.Marker,
            mockMarker2 as unknown as L.Marker,
          ];
          return [mockMarker1, mockMarker2];
        });

        mockMap.on.mockClear();
        focusMarkerMock.mockClear();
      });

      it('should add click events to markers when emitMarkerClick is true', () => {
        const geopoints = [
          { id: 'marker1', latitude: 51.505, longitude: -0.09 },
          { id: 'marker2', latitude: 52.505, longitude: -1.09 },
        ];

        componentRef.setInput('emitMarkerClick', true);
        componentRef.setInput('geopoints', geopoints);
        fixture.detectChanges();

        expect(mockMarker1.on).toHaveBeenCalledWith(
          'click',
          expect.any(Function),
        );
        expect(mockMarker2.on).toHaveBeenCalledWith(
          'click',
          expect.any(Function),
        );
      });

      it('should not add click events to markers when emitMarkerClick is false', () => {
        const geopoints = [
          { id: 'marker1', latitude: 51.505, longitude: -0.09 },
          { id: 'marker2', latitude: 52.505, longitude: -1.09 },
        ];

        componentRef.setInput('emitMarkerClick', false);
        componentRef.setInput('geopoints', geopoints);
        componentRef.changeDetectorRef.detectChanges();

        expect(mockMarker1.on).not.toHaveBeenCalled();
        expect(mockMarker2.on).not.toHaveBeenCalled();
        expect(focusMarkerMock).not.toHaveBeenCalled();
      });

      it('should emit clickOnMarker when marker is clicked and geopoint is found', () => {
        const geopoints = [
          { id: 'marker1', latitude: 51.505, longitude: -0.09 },
          { id: 'marker2', latitude: 52.505, longitude: -1.09 },
        ];

        componentRef.setInput('emitMarkerClick', true);
        componentRef.setInput('geopoints', geopoints);
        fixture.detectChanges();

        const clickHandler = mockMarker1.on.mock.calls[0][1];
        clickHandler();

        expect(emitMarkerClickSpy).toHaveBeenCalledWith({
          id: 'marker1',
          latitude: 51.505,
          longitude: -0.09,
        });
        expect(focusMarkerMock).toHaveBeenCalledTimes(1);
      });

      it('should not emit clickOnMarker when geopoint is not found', () => {
        const geopoints = [
          { id: 'marker1', latitude: 51.505, longitude: -0.09 },
        ];

        componentRef.setInput('emitMarkerClick', true);
        componentRef.setInput('geopoints', geopoints);
        fixture.detectChanges();

        const clickHandler = mockMarker2.on.mock.calls[0][1];
        clickHandler();

        expect(emitMarkerClickSpy).not.toHaveBeenCalled();
        expect(focusMarkerMock).not.toHaveBeenCalled();
      });

      it('should not emit clickOnMarker when geopoints is undefined', () => {
        const geopoints: Geopoint[] | undefined = undefined;

        componentRef.setInput('emitMarkerClick', true);
        componentRef.setInput('geopoints', geopoints);
        component['markers'] = [mockMarker2 as unknown as L.Marker];
        componentRef.changeDetectorRef.detectChanges();

        const clickHandler = mockMarker2.on;
        clickHandler();

        expect(emitMarkerClickSpy).not.toHaveBeenCalled();
        expect(focusMarkerMock).not.toHaveBeenCalled();
      });

      it('should only add click events to markers with titles', () => {
        const mockMarkerWithoutTitle = {
          on: vi.fn(),
          options: {},
        };

        geopointsToMarkersMock.mockImplementation(() => {
          component['markers'] = [
            mockMarker1 as unknown as L.Marker,
            mockMarkerWithoutTitle as unknown as L.Marker,
          ];
          return [mockMarker1, mockMarkerWithoutTitle];
        });

        const geopoints = [
          { id: 'marker1', latitude: 51.505, longitude: -0.09 },
        ];

        componentRef.setInput('emitMarkerClick', true);
        componentRef.setInput('geopoints', geopoints);
        fixture.detectChanges();

        expect(mockMarker1.on).toHaveBeenCalledWith(
          'click',
          expect.any(Function),
        );
        expect(mockMarkerWithoutTitle.on).not.toHaveBeenCalled();
        expect(focusMarkerMock).not.toHaveBeenCalled();
      });

      it('should handle multiple marker clicks correctly', () => {
        const geopoints = [
          { id: 'marker1', latitude: 51.505, longitude: -0.09 },
          { id: 'marker2', latitude: 52.505, longitude: -1.09 },
        ];

        componentRef.setInput('emitMarkerClick', true);
        componentRef.setInput('geopoints', geopoints);
        fixture.detectChanges();

        // Click marker1
        const clickHandler1 = mockMarker1.on.mock.calls[0][1];
        clickHandler1();

        expect(emitMarkerClickSpy).toHaveBeenCalledWith(geopoints[0]);

        // Click marker2
        const clickHandler2 = mockMarker2.on.mock.calls[0][1];
        clickHandler2();

        expect(emitMarkerClickSpy).toHaveBeenCalledWith(geopoints[1]);
        expect(emitMarkerClickSpy).toHaveBeenCalledTimes(2);
        expect(focusMarkerMock).toHaveBeenCalledTimes(2);
      });

      it('should handle empty geopoints array when marker is clicked', () => {
        componentRef.setInput('emitMarkerClick', true);
        componentRef.setInput('geopoints', []);
        componentRef.changeDetectorRef.detectChanges();

        // Manually trigger marker click since no markers would be created
        geopointsToMarkersMock.mockImplementation(() => {
          component['markers'] = [mockMarker1 as unknown as L.Marker];
          return [mockMarker1];
        });

        // Trigger createMapEffect again with markers but empty geopoints
        componentRef.setInput('geopoints', []);
        componentRef.changeDetectorRef.detectChanges();

        if (mockMarker1.on.mock.calls.length > 0) {
          const clickHandler = mockMarker1.on.mock.calls[0][1];
          clickHandler();

          expect(emitMarkerClickSpy).not.toHaveBeenCalled();
          expect(focusMarkerMock).not.toHaveBeenCalled();
        }
      });
    });

    it('should set map view to default if no geopoints or gpsPosition are provided', () => {
      componentRef.setInput('geopoints', []);
      componentRef.setInput('gpsPosition', null);

      componentRef.changeDetectorRef.detectChanges();

      expect(mockMap.setView).toHaveBeenCalledWith([0, 0], 2);
    });
  });

  describe('focusedGeopointId', () => {
    // The charter's `Posting later` case: the photo was taken in Ronda while
    // the device is in Bern, so the two candidates are ~1500 km apart.
    const photoPosition: Geopoint = {
      id: 'photo',
      latitude: 36.7422,
      longitude: -5.1667,
    };
    const gpsPosition: Geopoint = {
      id: 'gps',
      latitude: 46.948,
      longitude: 7.4474,
    };
    const candidates = [photoPosition, gpsPosition];

    let photoMarker: MockMarker;
    let gpsMarker: MockMarker;

    beforeEach(() => {
      const mapDiv = document.createElement('div');
      mapDiv.setAttribute('data-testid', 'map');
      fixture.nativeElement.appendChild(mapDiv);

      photoMarker = { on: vi.fn(), options: { title: 'photo' } };
      gpsMarker = { on: vi.fn(), options: { title: 'gps' } };

      geopointsToMarkersMock.mockImplementation(() => [photoMarker, gpsMarker]);

      mockMap.on.mockClear();
      zoomToGeopointMock.mockClear();
      zoomToMarkersMock.mockClear();
      focusMarkerMock.mockClear();
    });

    it('should centre on the focused geopoint instead of the device position', () => {
      componentRef.setInput('geopoints', candidates);
      componentRef.setInput('gpsPosition', gpsPosition);
      componentRef.setInput('focusedGeopointId', 'photo');

      fixture.detectChanges();

      expect(zoomToGeopointMock).toHaveBeenCalledWith(
        photoPosition,
        expect.any(Object),
      );
      expect(zoomToMarkersMock).not.toHaveBeenCalled();
    });

    it('should grow the focused marker', () => {
      componentRef.setInput('geopoints', candidates);
      componentRef.setInput('focusedGeopointId', 'photo');

      fixture.detectChanges();

      expect(focusMarkerMock).toHaveBeenCalledWith(
        photoMarker,
        [photoMarker, gpsMarker],
        expect.any(Object),
      );
    });

    it('should follow a change of selection', () => {
      componentRef.setInput('geopoints', candidates);
      componentRef.setInput('focusedGeopointId', 'photo');
      fixture.detectChanges();

      zoomToGeopointMock.mockClear();
      focusMarkerMock.mockClear();

      componentRef.setInput('focusedGeopointId', 'gps');
      fixture.detectChanges();

      expect(zoomToGeopointMock).toHaveBeenCalledWith(
        gpsPosition,
        expect.any(Object),
      );
      expect(focusMarkerMock).toHaveBeenCalledWith(
        gpsMarker,
        [photoMarker, gpsMarker],
        expect.any(Object),
      );
    });

    it('should keep the focus when the map background is tapped', () => {
      componentRef.setInput('geopoints', candidates);
      componentRef.setInput('focusedGeopointId', 'photo');
      fixture.detectChanges();

      focusMarkerMock.mockClear();

      const clickHandler = mockMap.on.mock.calls[0][1];
      clickHandler({ latlng: { lat: 51.505, lng: -0.09 } });

      expect(focusMarkerMock).toHaveBeenCalledWith(
        photoMarker,
        [photoMarker, gpsMarker],
        expect.any(Object),
      );
    });

    it('should not move the camera when the focused position moves under an unchanged selection', () => {
      componentRef.setInput('geopoints', candidates);
      componentRef.setInput('focusedGeopointId', 'photo');
      fixture.detectChanges();

      zoomToGeopointMock.mockClear();
      focusMarkerMock.mockClear();

      // A manual pick follows the taps on the map, so the marker moves while
      // the selection stays where it is.
      componentRef.setInput('geopoints', [
        { ...photoPosition, latitude: 36.75 },
        gpsPosition,
      ]);
      fixture.detectChanges();

      expect(zoomToGeopointMock).not.toHaveBeenCalled();
      expect(focusMarkerMock).toHaveBeenCalled();
    });

    it('should fit the markers as before when nothing is focused', () => {
      componentRef.setInput('geopoints', candidates);
      componentRef.setInput('gpsPosition', gpsPosition);

      fixture.detectChanges();

      expect(zoomToMarkersMock).toHaveBeenCalled();
      expect(focusMarkerMock).not.toHaveBeenCalled();
    });

    it('should leave the markers untouched on geopoint changes when nothing is focused', () => {
      componentRef.setInput('geopoints', candidates);
      fixture.detectChanges();

      focusMarkerMock.mockClear();

      componentRef.setInput('geopoints', [photoPosition]);
      fixture.detectChanges();

      expect(focusMarkerMock).not.toHaveBeenCalled();
    });
  });

  describe('setGeopointsEffect', () => {
    beforeEach(async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      vi.clearAllMocks();
      mockMap.remove.mockClear();
      vi.useFakeTimers();
    });

    afterAll(() => {
      vi.useRealTimers();
    });

    it('should update markers and zoom when geopoints input changes', () => {
      componentRef.setInput('geopoints', [mockGeopoint]);

      fixture.detectChanges();

      expect(geopointsToMarkersMock).toHaveBeenCalled();
      expect(zoomToGeopointMock).toHaveBeenCalledWith(
        mockGeopoint,
        expect.any(Object),
      );
    });

    it('should clear markers and reset view if geopoints is empty', () => {
      componentRef.setInput('geopoints', []);

      fixture.detectChanges();

      expect(clearMarkersMock).toHaveBeenCalled();
      expect(mockMap.setView).toHaveBeenCalledWith([0, 0], 2);
    });

    it('should handle undefined geopoints input', () => {
      componentRef.setInput('geopoints', undefined);

      fixture.detectChanges();

      expect(clearMarkersMock).toHaveBeenCalled();
      expect(mockMap.setView).toHaveBeenCalledWith([0, 0], 2);
    });

    it('should zoom to first geopoint if only one geopoint is provided', () => {
      componentRef.setInput('geopoints', [mockGeopoint]);

      fixture.detectChanges();

      expect(zoomToGeopointMock).toHaveBeenCalledWith(
        mockGeopoint,
        expect.any(Object),
      );
      expect(fitMapToMarkersMock).not.toHaveBeenCalled();
    });

    it('should zoom to markers if multiple geopoints are provided', () => {
      componentRef.setInput('geopoints', mockMultipleGeopoints);
      componentRef.setInput('gpsPosition', null);

      fixture.detectChanges();
      vi.runAllTimers();

      expect(zoomToGeopointMock).toHaveBeenCalledWith(
        mockMultipleGeopoints[0],
        expect.any(Object),
      );
      expect(fitMapToMarkersMock).toHaveBeenCalled();
    });

    it('should not move the camera when geopoints change after the first fit', () => {
      // First data load fits the camera once.
      componentRef.setInput('geopoints', [mockGeopoint]);
      fixture.detectChanges();
      vi.runAllTimers();

      zoomToGeopointMock.mockClear();
      fitMapToMarkersMock.mockClear();

      // A new bite arriving must update markers without touching the camera.
      componentRef.setInput('geopoints', mockMultipleGeopoints);
      fixture.detectChanges();
      vi.runAllTimers();

      expect(geopointsToMarkersMock).toHaveBeenCalled();
      expect(zoomToGeopointMock).not.toHaveBeenCalled();
      expect(fitMapToMarkersMock).not.toHaveBeenCalled();
    });

    it('should refit the camera when configured to follow geopoint changes', () => {
      componentRef.setInput('refitOnGeopointChanges', true);
      componentRef.setInput('geopoints', [mockGeopoint]);
      fixture.detectChanges();
      vi.runAllTimers();

      zoomToGeopointMock.mockClear();

      const selectedRestaurantPosition = {
        latitude: 48.137154,
        longitude: 11.576124,
      };
      componentRef.setInput('geopoints', [selectedRestaurantPosition]);
      fixture.detectChanges();

      expect(zoomToGeopointMock).toHaveBeenCalledWith(
        selectedRestaurantPosition,
        expect.any(Object),
      );
    });

    it('should fit the camera again after geopoints are cleared and repopulated', () => {
      componentRef.setInput('geopoints', [mockGeopoint]);
      fixture.detectChanges();
      vi.runAllTimers();

      // Clearing resets the one-time fit guard.
      componentRef.setInput('geopoints', []);
      fixture.detectChanges();

      zoomToGeopointMock.mockClear();

      componentRef.setInput('geopoints', [mockGeopoint]);
      fixture.detectChanges();

      expect(zoomToGeopointMock).toHaveBeenCalledWith(
        mockGeopoint,
        expect.any(Object),
      );
    });
  });

  describe('gpsMarkerEffect', () => {
    const mockGpsPosition: Geopoint = { latitude: 48.137, longitude: 11.575 };
    const movedGpsPosition: Geopoint = { latitude: 48.147, longitude: 11.585 };

    beforeEach(() => {
      const mapDiv = document.createElement('div');
      mapDiv.setAttribute('data-testid', 'map');
      fixture.nativeElement.appendChild(mapDiv);

      addGpsMarkerMock.mockClear();
      removeGpsMarkerMock.mockClear();
    });

    it('should add the gps marker once when a position is provided', () => {
      componentRef.setInput('gpsPosition', mockGpsPosition);

      fixture.detectChanges();

      expect(addGpsMarkerMock).toHaveBeenCalledTimes(1);
      expect(addGpsMarkerMock).toHaveBeenCalledWith(mockGpsPosition, mockMap);
    });

    it('should not add another marker while the position stays the same', () => {
      componentRef.setInput('gpsPosition', mockGpsPosition);

      fixture.detectChanges();
      fixture.detectChanges();

      expect(addGpsMarkerMock).toHaveBeenCalledTimes(1);
    });

    it('should move the marker when a fresh position arrives', () => {
      componentRef.setInput('gpsPosition', mockGpsPosition);
      fixture.detectChanges();

      componentRef.setInput('gpsPosition', movedGpsPosition);
      fixture.detectChanges();

      expect(addGpsMarkerMock).toHaveBeenCalledTimes(2);
      expect(addGpsMarkerMock).toHaveBeenLastCalledWith(
        movedGpsPosition,
        mockMap,
      );
    });

    it('should remove the marker when the position is cleared', () => {
      componentRef.setInput('gpsPosition', mockGpsPosition);
      fixture.detectChanges();

      componentRef.setInput('gpsPosition', null);
      fixture.detectChanges();

      expect(removeGpsMarkerMock).toHaveBeenCalledWith(mockMap);
    });
  });

  describe('recenterOnGps', () => {
    const mockGpsPosition: Geopoint = { latitude: 48.137, longitude: 11.575 };

    beforeEach(() => {
      zoomToGpsOrDefaultMock.mockClear();
    });

    it('should do nothing when the map does not exist yet', () => {
      component['map'] = undefined as unknown as L.Map;

      component.recenterOnGps();

      expect(zoomToGpsOrDefaultMock).not.toHaveBeenCalled();
    });

    it('should recenter on the current gps position when the map exists', () => {
      component['map'] = mockMap as unknown as L.Map;
      componentRef.setInput('gpsPosition', mockGpsPosition);
      componentRef.setInput('geopoints', [mockGeopoint]);

      component.recenterOnGps();

      expect(zoomToGpsOrDefaultMock).toHaveBeenCalledWith(
        mockGpsPosition,
        expect.any(Array),
        [mockGeopoint],
        mockMap,
      );
    });
  });

  describe('ngOnDestroy', () => {
    beforeEach(() => {
      mockMap.remove.mockClear();
    });

    it('should remove map when map exists', () => {
      component['map'] = mockMap as unknown as L.Map;

      component.ngOnDestroy();

      expect(mockMap.remove).toHaveBeenCalled();
    });

    it('should not throw error when map does not exist', () => {
      component['map'] = undefined as unknown as L.Map;

      expect(() => component.ngOnDestroy()).not.toThrow();
      expect(mockMap.remove).not.toHaveBeenCalled();
    });
  });

  describe('route (issue #2355)', () => {
    let removeLine: Mock;

    beforeEach(() => {
      const mapDiv = document.createElement('div');
      mapDiv.setAttribute('data-testid', 'map');
      fixture.nativeElement.appendChild(mapDiv);
      geopointsToMarkersMock.mockReturnValue([]);
      removeLine = vi.fn();
      drawRouteMock.mockReset();
      drawRouteMock.mockReturnValue({ remove: removeLine });
    });

    it('draws no line unless asked to', () => {
      componentRef.setInput('geopoints', mockMultipleGeopoints);

      fixture.detectChanges();

      expect(drawRouteMock).not.toHaveBeenCalled();
    });

    it('draws the route through the geopoints in the order given', () => {
      componentRef.setInput('showRoute', true);
      componentRef.setInput('geopoints', mockMultipleGeopoints);

      fixture.detectChanges();

      expect(drawRouteMock).toHaveBeenCalledWith(
        mockMultipleGeopoints,
        mockMap,
      );
    });

    it('replaces the line when the geopoints change, and removes it when they go', () => {
      componentRef.setInput('showRoute', true);
      componentRef.setInput('geopoints', mockMultipleGeopoints);
      fixture.detectChanges();

      componentRef.setInput('geopoints', [...mockMultipleGeopoints].reverse());
      fixture.detectChanges();
      expect(removeLine).toHaveBeenCalledTimes(1);
      expect(drawRouteMock).toHaveBeenCalledTimes(2);

      componentRef.setInput('geopoints', []);
      fixture.detectChanges();
      expect(removeLine).toHaveBeenCalledTimes(2);
    });

    it('hands the labels to the markers', () => {
      componentRef.setInput('markerLabels', { a: '1' });
      componentRef.setInput('geopoints', mockMultipleGeopoints);

      fixture.detectChanges();

      expect(geopointsToMarkersMock).toHaveBeenLastCalledWith(
        mockMultipleGeopoints,
        {},
        { a: '1' },
      );
    });
  });

  /** Mobile vendors in a layer of their own (GitHub issue #2343). */
  describe('vendors', () => {
    const vendor: Geopoint = { id: 'taco', latitude: 50.94, longitude: 6.96 };

    beforeEach(() => {
      vi.clearAllMocks();
      createMapMock.mockReturnValue(mockMap);
    });

    it('draws no vendor layer on a map without vendors', () => {
      componentRef.setInput('geopoints', [mockGeopoint]);
      fixture.detectChanges();

      expect(addVendorLayerMock).not.toHaveBeenCalled();
    });

    it('draws the vendors apart from the geopoints, and reports a tapped one', () => {
      const clicked: Geopoint[] = [];
      component.clickOnVendor.subscribe((value) => clicked.push(value));
      componentRef.setInput('geopoints', [mockGeopoint]);
      componentRef.setInput('vendors', [vendor]);
      fixture.detectChanges();

      expect(addVendorLayerMock).toHaveBeenCalledWith(
        [vendor],
        mockMap,
        expect.any(Function),
      );
      expect(geopointsToMarkersMock).not.toHaveBeenCalledWith(
        expect.arrayContaining([vendor]),
        expect.anything(),
        expect.anything(),
      );

      addVendorLayerMock.mock.calls[0][2](vendor);
      expect(clicked).toEqual([vendor]);
    });

    it('draws no vendor layer while there is no map to draw on', async () => {
      componentRef.setInput('geopoints', [mockGeopoint]);
      fixture.detectChanges();
      // Let the first render's redraw timer run while the map is still there.
      await new Promise((resolve) => setTimeout(resolve));
      // The guard for a pass that finds no map, as before the first render.
      (component as unknown as { map?: unknown }).map = undefined;

      componentRef.setInput('vendors', [vendor]);
      fixture.detectChanges();

      expect(addVendorLayerMock).not.toHaveBeenCalled();
    });

    it('removes the vendor layer when the vendors go, and leaves the camera', () => {
      const layer = {};
      addVendorLayerMock.mockReturnValue(layer);
      componentRef.setInput('geopoints', [mockGeopoint]);
      componentRef.setInput('vendors', [vendor]);
      fixture.detectChanges();
      mockMap.setView.mockClear();
      zoomToMarkersMock.mockClear();

      componentRef.setInput('vendors', []);
      fixture.detectChanges();

      expect(clearMarkersMock).toHaveBeenCalledWith(layer, mockMap);
      expect(mockMap.setView).not.toHaveBeenCalled();
      expect(zoomToMarkersMock).not.toHaveBeenCalled();
    });
  });

  /** A plan's spots still to try, as pins of their own (GitHub issue #2504). */
  describe('spots', () => {
    const spot: Geopoint = { id: 'jay-fai', latitude: 13.75, longitude: 100.5 };
    const other: Geopoint = { id: 'thip', latitude: 13.76, longitude: 100.51 };

    beforeEach(() => {
      vi.clearAllMocks();
      vi.useFakeTimers();
      createMapMock.mockReturnValue(mockMap);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('draws no spot layer on a map without spots', () => {
      componentRef.setInput('geopoints', [mockGeopoint]);
      fixture.detectChanges();

      expect(addSpotLayerMock).not.toHaveBeenCalled();
    });

    it('draws the spots, reports a tapped one, and frames one spot alone', () => {
      const clicked: Geopoint[] = [];
      component.clickOnSpot.subscribe((value) => clicked.push(value));
      componentRef.setInput('spots', [spot]);
      fixture.detectChanges();
      vi.advanceTimersByTime(200);

      expect(addSpotLayerMock).toHaveBeenCalledWith(
        [spot],
        mockMap,
        expect.any(Function),
      );
      addSpotLayerMock.mock.calls[0][2](spot);
      expect(clicked).toEqual([spot]);
      expect(zoomToGeopointMock).toHaveBeenCalledWith(spot, mockMap);
    });

    /** See GitHub issue #2506. */
    it('draws the dishes in a layer of their own and reports a tapped one', () => {
      const clicked: Geopoint[] = [];
      component.clickOnDish.subscribe((value) => clicked.push(value));
      componentRef.setInput('dishes', [other]);
      fixture.detectChanges();
      vi.advanceTimersByTime(200);

      expect(addSpotLayerMock).toHaveBeenCalledTimes(1);
      expect(addSpotLayerMock).toHaveBeenCalledWith(
        [other],
        mockMap,
        expect.any(Function),
        'dish',
      );
      addSpotLayerMock.mock.calls[0][2](other);
      expect(clicked).toEqual([other]);
      expect(zoomToGeopointMock).toHaveBeenCalledWith(other, mockMap);
    });

    it('frames the spots with the geopoints once, and clears the layer when they go', () => {
      const layer = {};
      addSpotLayerMock.mockReturnValue(layer);
      componentRef.setInput('geopoints', [mockGeopoint]);
      componentRef.setInput('spots', [spot, other]);
      fixture.detectChanges();
      vi.advanceTimersByTime(200);

      expect(mockMap.fitBounds).toHaveBeenCalledTimes(1);

      mockMap.fitBounds.mockClear();
      componentRef.setInput('spots', [spot]);
      fixture.detectChanges();
      componentRef.setInput('spots', []);
      fixture.detectChanges();
      vi.advanceTimersByTime(200);

      expect(clearMarkersMock).toHaveBeenCalledWith(layer, mockMap);
      expect(mockMap.fitBounds).not.toHaveBeenCalled();
    });

    it('draws no spots while there is no map to draw on', () => {
      componentRef.setInput('geopoints', [mockGeopoint]);
      fixture.detectChanges();
      (component as unknown as { map?: unknown }).map = undefined;

      componentRef.setInput('spots', [spot]);
      fixture.detectChanges();

      expect(addSpotLayerMock).not.toHaveBeenCalled();
    });
  });
});
