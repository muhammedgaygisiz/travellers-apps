// leaflet.markercluster 2 exports the group as a class instead of patching
// `L.markerClusterGroup` (issue #2444). The code calls it with `new`, which
// Vitest refuses on a mock whose implementation is an arrow function.
export const MarkerClusterGroup = vi.fn(function () {
  return {
    addLayers: vi.fn(() => ({
      addTo: vi.fn(),
    })),
  };
});
