import L from 'leaflet';
import type { Geopoint } from 'model';

/** A vendor marker's fill: apart from every Bite marker colour (issue #2343). */
export const VENDOR_MARKER_COLOR = '#e8a317';

/**
 * A mobile vendor's marker (GitHub issue #2343): a round badge with the food
 * icon, so it never reads as a Bite's rated pin.
 */
export const getVendorMarkerIcon = (): L.DivIcon => {
  const style = `
  background-color: ${VENDOR_MARKER_COLOR};
  width: 2.25rem;
  height: 2.25rem;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 2px solid #FFFFFF;
  box-sizing: border-box;
  color: #3d2600;
  font-size: 1.2rem`;

  return L.divIcon({
    className: 'bt-vendor-marker',
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    html: `<span style="${style}"><ion-icon name="fast-food-outline"></ion-icon></span>`,
  });
};

/**
 * Puts the vendors on the map in a layer of their own and returns it, so the
 * next update can remove them together. Never clustered, and never folded in
 * with the Bite markers; drawn above them. A tap reports the vendor.
 */
export const addVendorLayer = (
  vendors: Geopoint[],
  map: L.Map,
  onClick: (vendor: Geopoint) => void,
): L.FeatureGroup => {
  const markers = vendors.map((vendor) => {
    const marker = L.marker([vendor.latitude, vendor.longitude], {
      title: vendor.id,
      icon: getVendorMarkerIcon(),
      zIndexOffset: 1000,
    });
    // A marker does not pass its click on to the map, so this never reads
    // as a tap on the map, which would close the selected Bite's panel.
    marker.on('click', () => onClick(vendor));
    return marker;
  });

  const layer = L.featureGroup(markers);
  layer.addTo(map);
  return layer;
};
