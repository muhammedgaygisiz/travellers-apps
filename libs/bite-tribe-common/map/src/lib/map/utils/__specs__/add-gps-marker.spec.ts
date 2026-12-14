import { addGpsMarker } from '../add-gps-marker';
import { GPS_MARKER_TAG } from '../gps-marker';
import { Geopoint } from 'model';
import L from 'leaflet';
import { GpsMarker } from '../gps-marker';
import type { Mock } from 'vitest';

const geopointToLatLngMock = vi.hoisted(() => vi.fn());
vi.mock('../geopoint-to-lat-lng', () => ({
  geopointToLatLng: (...args: unknown[]): void => geopointToLatLngMock(...args),
}));

const removeGpsMarkerMock = vi.hoisted(() => vi.fn());
vi.mock('../remove-gps-marker', () => ({
  removeGpsMarker: (...args: unknown[]): void => removeGpsMarkerMock(...args),
}));

type MockGpsMarker = GpsMarker & { addTo: Mock };

describe('addGpsMarker', () => {
  let mockMap: L.Map;
  let mockMarker: MockGpsMarker;
  let mockGeopoint: Geopoint;

  beforeEach(() => {
    mockMap = {} as L.Map;
    mockMarker = {
      addTo: vi.fn().mockReturnThis(),
    } as unknown as MockGpsMarker;
    mockGeopoint = { latitude: 51.505, longitude: -0.09 };

    (L as unknown as { userMarker: Mock }).userMarker = vi
      .fn()
      .mockReturnValue(mockMarker);
    geopointToLatLngMock.mockReturnValue([51.505, -0.09]);
    removeGpsMarkerMock.mockClear();
  });

  it('should not add a marker if gpsPosition is null', () => {
    addGpsMarker(null, mockMap);
    expect(mockMarker.addTo).not.toHaveBeenCalled();
  });

  it('should not add a marker if map is null', () => {
    addGpsMarker(mockGeopoint, null);
    expect(mockMarker.addTo).not.toHaveBeenCalled();
  });

  it('should add a GPS user marker to the map at the correct location', () => {
    addGpsMarker(mockGeopoint, mockMap);

    expect(geopointToLatLngMock).toHaveBeenCalledWith(mockGeopoint);
    expect(
      (L as unknown as { userMarker: Mock }).userMarker,
    ).toHaveBeenCalledWith(
      [51.505, -0.09],
      expect.objectContaining({ pulsing: true, smallIcon: true }),
    );
    expect(mockMarker.addTo).toHaveBeenCalledWith(mockMap);
  });

  it('should create the GPS marker with leaflet-usermarker options', () => {
    addGpsMarker(mockGeopoint, mockMap);

    expect(
      (L as unknown as { userMarker: Mock }).userMarker,
    ).toHaveBeenCalledWith(
      [51.505, -0.09],
      expect.objectContaining({ pulsing: true, smallIcon: true }),
    );
  });

  it('should tag the marker with GPS_MARKER_TAG', () => {
    addGpsMarker(mockGeopoint, mockMap);

    expect(mockMarker[GPS_MARKER_TAG]).toBe(true);
  });

  it('should remove a previous GPS marker before adding the new one', () => {
    addGpsMarker(mockGeopoint, mockMap);

    expect(removeGpsMarkerMock).toHaveBeenCalledTimes(1);
    expect(removeGpsMarkerMock).toHaveBeenCalledWith(mockMap);
    expect(removeGpsMarkerMock.mock.invocationCallOrder[0]).toBeLessThan(
      mockMarker.addTo.mock.invocationCallOrder[0],
    );
  });

  it('should not remove the previous GPS marker when there is no position', () => {
    addGpsMarker(null, mockMap);

    expect(removeGpsMarkerMock).not.toHaveBeenCalled();
  });
});
