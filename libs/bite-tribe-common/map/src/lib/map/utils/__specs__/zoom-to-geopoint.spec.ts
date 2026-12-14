import { zoomToGeopoint } from '../zoom-to-geopoint';
import * as L from 'leaflet';
import { DEFAULT_ZOOM } from '../../model/default-zoom';
import type { MockInstance } from 'vitest';

describe('zoomToGeopoint', () => {
  let map: L.Map;
  let setViewSpy: MockInstance;
  let getZoomSpy: MockInstance;

  beforeEach(() => {
    map = {
      getZoom: vi.fn(),
      setView: vi.fn(),
    } as unknown as L.Map;

    getZoomSpy = vi.spyOn(map, 'getZoom');
    setViewSpy = vi.spyOn(map, 'setView');
  });

  it('should set the view to the geopoint with current zoom', () => {
    const geopoint = { latitude: 40.7128, longitude: -74.006 };
    getZoomSpy.mockReturnValue(10);

    zoomToGeopoint(geopoint, map);

    expect(getZoomSpy).toHaveBeenCalled();
    expect(setViewSpy).toHaveBeenCalledWith([40.7128, -74.006], 10);
  });

  it('should set the view to the geopoint with default zoom if current zoom is undefined', () => {
    const geopoint = { latitude: 34.0522, longitude: -118.2437 };
    getZoomSpy.mockReturnValue(undefined);

    zoomToGeopoint(geopoint, map);

    expect(getZoomSpy).toHaveBeenCalled();
    expect(setViewSpy).toHaveBeenCalledWith([34.0522, -118.2437], DEFAULT_ZOOM);
  });

  /** GitHub issue #2226: a position arriving after the world view. */
  it.each([2, 1, 0])(
    'goes to street level from the world view (zoom %s)',
    (zoom) => {
      getZoomSpy.mockReturnValue(zoom);

      zoomToGeopoint({ latitude: 48.137, longitude: 11.575 }, map);

      expect(setViewSpy).toHaveBeenCalledWith([48.137, 11.575], DEFAULT_ZOOM);
    },
  );
});
