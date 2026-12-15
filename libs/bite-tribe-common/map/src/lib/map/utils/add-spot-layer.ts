import L from 'leaflet';
import type { Geopoint } from 'model';

/** A spot pin's colour: the plan list's spot icon, apart from the vendors. */
export const SPOT_MARKER_COLOR = '#f08c00';

/**
 * A plan's spot still to try (GitHub issue #2504): a white badge with the
 * place icon, un-numbered, so it never reads as a stop on the route or as a
 * food truck's filled badge.
 */
export const getSpotMarkerIcon = (): L.DivIcon => {
  const style = `
  background-color: #FFFFFF;
  width: 2.25rem;
  height: 2.25rem;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 3px solid ${SPOT_MARKER_COLOR};
  box-sizing: border-box;
  color: ${SPOT_MARKER_COLOR};
  font-size: 1.2rem`;

  return L.divIcon({
    className: 'bt-spot-marker',
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    html: `<span style="${style}"><ion-icon name="location-outline"></ion-icon></span>`,
  });
};

/**
 * Puts the spots on the map in a layer of their own and returns it, so the
 * next update can remove them together. Never clustered and never joined to
 * the route. A tap reports the spot.
 */
export const addSpotLayer = (
  spots: Geopoint[],
  map: L.Map,
  onClick: (spot: Geopoint) => void,
): L.FeatureGroup => {
  const markers = spots.map((spot) => {
    const marker = L.marker([spot.latitude, spot.longitude], {
      title: spot.id,
      icon: getSpotMarkerIcon(),
      zIndexOffset: 900,
    });
    marker.on('click', () => onClick(spot));
    return marker;
  });

  const layer = L.featureGroup(markers);
  layer.addTo(map);
  return layer;
};
