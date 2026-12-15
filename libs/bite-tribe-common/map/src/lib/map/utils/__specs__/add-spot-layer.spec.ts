import L from 'leaflet';
import { MarkerClusterGroup } from 'leaflet.markercluster';
import { addSpotLayer, getSpotMarkerIcon } from '../add-spot-layer';

/** See GitHub issue #2504. */
describe('addSpotLayer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('puts each spot in one plain layer of its own, never a cluster', () => {
    addSpotLayer(
      [
        { id: 'jay-fai', latitude: 13.75, longitude: 100.5 },
        { id: 'thip-samai', latitude: 13.76, longitude: 100.51 },
      ],
      {} as L.Map,
      vi.fn(),
    );

    expect(L.marker).toHaveBeenCalledTimes(2);
    expect(L.marker).toHaveBeenCalledWith(
      [13.75, 100.5],
      expect.objectContaining({ title: 'jay-fai' }),
    );
    expect(L.featureGroup).toHaveBeenCalledTimes(1);
    expect(MarkerClusterGroup).not.toHaveBeenCalled();
  });

  it('reports the spot whose pin was tapped', () => {
    const onClick = vi.fn();
    const spot = { id: 'jay-fai', latitude: 13.75, longitude: 100.5 };

    addSpotLayer([spot], {} as L.Map, onClick);
    const marker = vi.mocked(L.marker).mock.results[0].value;
    const [event, handler] = marker.on.mock.calls[0];
    handler();

    expect(event).toBe('click');
    expect(onClick).toHaveBeenCalledWith(spot);
  });

  it('draws an un-numbered place badge', () => {
    getSpotMarkerIcon();

    expect(L.divIcon).toHaveBeenCalledWith(
      expect.objectContaining({
        className: 'bt-spot-marker',
        html: expect.stringContaining('location-outline'),
      }),
    );
  });

  /** See GitHub issue #2506. */
  it('draws a saved dish as a blue badge with a dish icon', () => {
    addSpotLayer(
      [{ id: 'pad-thai', latitude: 13.75, longitude: 100.5 }],
      {} as L.Map,
      vi.fn(),
      'dish',
    );

    expect(L.divIcon).toHaveBeenCalledWith(
      expect.objectContaining({
        className: 'bt-dish-marker',
        html: expect.stringMatching(/#4a90d9.*restaurant-outline/s),
      }),
    );
  });
});
