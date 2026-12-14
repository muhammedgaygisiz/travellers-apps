export default {
  map: vi.fn((nativeElement, options) => ({
    setView: vi.fn(() => ({
      eachLayer: vi.fn(),
      setView: vi.fn(),
      getZoom: vi.fn(),
      fitBounds: vi.fn(),
      remove: vi.fn(),
    })),
    remove: vi.fn(),
    eachLayer: vi.fn(),
    // The map component calls it from a timer after the map is built.
    invalidateSize: vi.fn(),
    options,
    on: vi.fn(),
  })),
  tileLayer: vi.fn((_, options) => ({
    addTo: vi.fn(),
    options,
  })),
  marker: vi.fn((coords, opts) => ({
    addTo: vi.fn(),
    on: vi.fn(),
    getLatLng: vi.fn(() => ({ lat: coords[0], lng: coords[1] })),
    options: opts,
  })),
  icon: vi.fn(),
  Marker: {
    prototype: {
      options: {
        icon: {},
      },
    },
  },
  circle: vi.fn(() => ({
    addTo: vi.fn(),
  })),
  polyline: vi.fn(() => ({
    addTo: vi.fn(),
    remove: vi.fn(),
  })),
  featureGroup: vi.fn(() => ({
    addTo: vi.fn(),
  })),
  latLngBounds: vi.fn(() => ({
    getWest: vi.fn(),
  })),
  latLng: vi.fn((lat, lng) => ({
    lat,
    lng,
  })),
  divIcon: vi.fn((opts) => ({
    options: {
      html: opts.html,
      iconAnchor: opts.iconAnchor,
    },
  })),
};
