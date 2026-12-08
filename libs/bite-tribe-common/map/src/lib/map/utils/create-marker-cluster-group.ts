// An `import` of the package resolves to its own Leaflet 2 types. Only this
// reference loads @types/leaflet.markercluster, because the tsconfigs list
// their types explicitly.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference types="leaflet.markercluster" />
import L from 'leaflet';
import { MarkerClusterGroup } from 'leaflet.markercluster';

/**
 * A marker cluster group, typed for the Leaflet 1.9 the apps run on.
 *
 * leaflet.markercluster 2 exports the group as a class instead of adding
 * `L.markerClusterGroup`, and its own types are written for Leaflet 2. For
 * Leaflet 1.9 its README keeps @types/leaflet.markercluster, which types the
 * group as `L.MarkerClusterGroup` (issue #2444).
 */
export const createMarkerClusterGroup = (
  options?: L.MarkerClusterGroupOptions,
): L.MarkerClusterGroup =>
  new MarkerClusterGroup(options) as unknown as L.MarkerClusterGroup;
