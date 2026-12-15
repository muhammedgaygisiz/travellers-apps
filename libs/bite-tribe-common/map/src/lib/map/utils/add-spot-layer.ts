import L from 'leaflet';
import type { Geopoint } from 'model';

/** A spot pin's colour: the plan list's spot icon, apart from the vendors. */
export const SPOT_MARKER_COLOR = '#f08c00';

/** A saved dish still to try: the app's primary blue, like its plan card. */
export const DISH_MARKER_COLOR = '#4a90d9';

/** What a pin of this layer stands for (issue #2506). */
export type PlanPinKind = 'spot' | 'dish';

const PIN_LOOK: Record<PlanPinKind, { color: string; icon: string }> = {
  spot: { color: SPOT_MARKER_COLOR, icon: 'location-outline' },
  dish: { color: DISH_MARKER_COLOR, icon: 'restaurant-outline' },
};

/**
 * A plan's spot still to try (GitHub issue #2504): a white badge with the
 * place icon, un-numbered, so it never reads as a stop on the route or as a
 * food truck's filled badge. A saved dish still to try wears the same badge
 * in blue with a dish icon (issue #2506).
 */
export const getSpotMarkerIcon = (kind: PlanPinKind = 'spot'): L.DivIcon => {
  const { color, icon } = PIN_LOOK[kind];
  const style = `
  background-color: #FFFFFF;
  width: 2.25rem;
  height: 2.25rem;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 3px solid ${color};
  box-sizing: border-box;
  color: ${color};
  font-size: 1.2rem`;

  return L.divIcon({
    className: kind === 'dish' ? 'bt-dish-marker' : 'bt-spot-marker',
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    html: `<span style="${style}"><ion-icon name="${icon}"></ion-icon></span>`,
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
  kind: PlanPinKind = 'spot',
): L.FeatureGroup => {
  const markers = spots.map((spot) => {
    const marker = L.marker([spot.latitude, spot.longitude], {
      title: spot.id,
      icon: getSpotMarkerIcon(kind),
      zIndexOffset: 900,
    });
    marker.on('click', () => onClick(spot));
    return marker;
  });

  const layer = L.featureGroup(markers);
  layer.addTo(map);
  return layer;
};
