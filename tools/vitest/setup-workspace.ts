/**
 * Runs before every Angular project's own `src/test-setup.ts` (issue #2507).
 *
 * Jest replaced these packages with the files in the root `__mocks__` folder
 * without being asked, because the preset listed that folder in `roots`.
 * Vitest only does that through `vi.mock`, and a `vi.mock` in a setup file
 * applies to every spec, so each one is declared here. A spec can still swap
 * one for its own factory, or call `vi.unmock` to use the real package.
 */
vi.mock(
  '@awesome-cordova-plugins/geolocation/ngx',
  () =>
    import('../../__mocks__/@awesome-cordova-plugins/geolocation/ngx/index'),
);
vi.mock(
  '@capacitor/filesystem',
  () => import('../../__mocks__/@capacitor/filesystem/index'),
);
vi.mock(
  '@capacitor/geolocation',
  () => import('../../__mocks__/@capacitor/geolocation/index'),
);
vi.mock(
  '@capacitor/share',
  () => import('../../__mocks__/@capacitor/share/index'),
);
vi.mock(
  '@capacitor-firebase/analytics',
  () => import('../../__mocks__/@capacitor-firebase/analytics/index'),
);
vi.mock(
  '@capacitor-firebase/authentication',
  () => import('../../__mocks__/@capacitor-firebase/authentication/index'),
);
vi.mock(
  '@capacitor-firebase/firestore',
  () => import('../../__mocks__/@capacitor-firebase/firestore/index'),
);
vi.mock(
  '@capacitor-firebase/storage',
  () => import('../../__mocks__/@capacitor-firebase/storage/index'),
);
vi.mock('flat', () => import('../../__mocks__/flat/index'));
vi.mock('leaflet', () => import('../../__mocks__/leaflet/index'));
vi.mock(
  'leaflet-usermarker',
  () => import('../../__mocks__/leaflet-usermarker/index'),
);
vi.mock(
  'leaflet.markercluster',
  () => import('../../__mocks__/leaflet.markercluster/index'),
);
vi.mock('memoizee', () => import('../../__mocks__/memoizee/index'));
vi.mock(
  'swiper/element/bundle',
  () => import('../../__mocks__/swiper/element/bundle'),
);
vi.mock('uuid', () => import('../../__mocks__/uuid/index'));

globalThis.fetch = vi.fn().mockImplementation(() =>
  Promise.resolve({
    ok: true,
    json: () => ({}),
  }),
);
globalThis.Response = vi.fn() as unknown as typeof Response;

class ResizeObserver {
  observe(): void {
    // jsdom lays nothing out, so there is nothing to observe.
  }
  unobserve(): void {
    // See observe().
  }
  disconnect(): void {
    // See observe().
  }
}
window.ResizeObserver = ResizeObserver;

// ion-icon resolves an icon that was not registered through addIcons() as
// `new URL('svg/<name>.svg', assetPath)`. Ionic leaves the asset path empty
// until an app sets it, and jsdom rejects an empty base, so every such icon
// logged an "Invalid base URL" stack trace and an Ionicons warning (#1814).
// Pointing it at the jsdom origin lets the lookup fall through to the fetch
// mock quietly instead. Projects that never load Ionic skip it.
try {
  const { setAssetPath } = await import('@ionic/core/components');
  setAssetPath(document.baseURI);
} catch {
  // not an Ionic project
}
