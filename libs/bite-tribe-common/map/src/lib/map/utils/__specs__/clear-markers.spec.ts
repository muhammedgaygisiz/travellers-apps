import { clearMarkers } from '../clear-markers';
import L from 'leaflet';
import { createMarkerClusterGroup } from '../create-marker-cluster-group';
import type { Mock } from 'vitest';

describe('clearMarkers', () => {
  let map: L.Map & { removeLayer: Mock };
  let markers: L.MarkerClusterGroup;

  beforeEach(() => {
    map = {
      removeLayer: vi.fn(),
    } as unknown as L.Map & { removeLayer: Mock };
    markers = createMarkerClusterGroup();
  });

  it('should remove all markers from the map', () => {
    clearMarkers(markers, map);
    expect(map.removeLayer).toHaveBeenCalledWith(markers);
  });

  it('should not call removeLayer if there are no markers', () => {
    clearMarkers(null, map);
    expect(map.removeLayer).not.toHaveBeenCalled();
  });
});
