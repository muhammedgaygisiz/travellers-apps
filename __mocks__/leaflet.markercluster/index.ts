// leaflet.markercluster 2 exports the group as a class instead of patching
// `L.markerClusterGroup` (issue #2444).
export const MarkerClusterGroup = jest.fn(() => ({
  addLayers: jest.fn(() => ({
    addTo: jest.fn(),
  })),
}));
