import L from 'leaflet';
import { MarkerClusterGroup } from 'leaflet.markercluster';
import { addVendorLayer, getVendorMarkerIcon } from '../add-vendor-layer';

jest.mock('leaflet');

/** See GitHub issue #2343. */
describe('addVendorLayer', () => {
  beforeEach(() => jest.clearAllMocks());

  it('puts each vendor in one plain layer of its own, never a cluster', () => {
    const map = {} as L.Map;

    addVendorLayer(
      [
        { id: 'taco', latitude: 50.94, longitude: 6.96 },
        { id: 'banh-mi', latitude: 50.95, longitude: 6.97 },
      ],
      map,
      jest.fn(),
    );

    expect(L.marker).toHaveBeenCalledTimes(2);
    expect(L.marker).toHaveBeenCalledWith(
      [50.94, 6.96],
      expect.objectContaining({ title: 'taco' }),
    );
    expect(L.featureGroup).toHaveBeenCalledTimes(1);
    expect(MarkerClusterGroup).not.toHaveBeenCalled();
  });

  it('reports the vendor whose marker was tapped', () => {
    const onClick = jest.fn();
    const vendor = { id: 'taco', latitude: 50.94, longitude: 6.96 };

    addVendorLayer([vendor], {} as L.Map, onClick);
    const marker = jest.mocked(L.marker).mock.results[0].value;
    const [event, handler] = marker.on.mock.calls[0];
    handler();

    expect(event).toBe('click');
    expect(onClick).toHaveBeenCalledWith(vendor);
  });

  it('draws a round food badge, not a rated pin', () => {
    getVendorMarkerIcon();

    expect(L.divIcon).toHaveBeenCalledWith(
      expect.objectContaining({
        className: 'bt-vendor-marker',
        html: expect.stringContaining('fast-food-outline'),
      }),
    );
  });
});
