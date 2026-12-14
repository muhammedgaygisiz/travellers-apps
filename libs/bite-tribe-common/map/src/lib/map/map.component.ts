import {
  afterRenderEffect,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  OnDestroy,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import L from 'leaflet';
import { Geopoint } from 'model';
import { zoomToGpsOrDefault } from './utils/zoom-to-gps-or-default';
import { fitMapToMarkers } from './utils/fit-map-to-markers';
import { clearMarkers } from './utils/clear-markers';
import { geopointsToMarkers } from './utils/geopoints-to-markers';
import { WORLD_ZOOM, zoomToGeopoint } from './utils/zoom-to-geopoint';
import { createMap } from './utils/create-map';
import { TILE_LAYER_FACTORY } from './tile-layer.token';
import { zoomToMarkers } from './utils/zoom-to-markers';
import { focusMarker } from './utils/focus-marker';
import { drawRoute } from './utils/draw-route';
import { addMarkerLayer } from './utils/add-marker-layer';
import { createMarkerClusterGroup } from './utils/create-marker-cluster-group';
import { addGpsMarker } from './utils/add-gps-marker';
import { removeGpsMarker } from './utils/remove-gps-marker';
import { MarkerColor } from './model/marker-color.enum';
import { addVendorLayer } from './utils/add-vendor-layer';
import { addSpotLayer } from './utils/add-spot-layer';

// Fix for marker icons
const iconUrl = 'assets/leaflet/marker-icon.png';
const shadowUrl = 'assets/leaflet/marker-shadow.png';
const iconDefault = L.icon({
  iconUrl,
  shadowUrl,
  iconSize: [38, 58], // Increased size
  iconAnchor: [19, 58], // Adjusted anchor
  popupAnchor: [1, -44], // Adjusted popup anchor
  tooltipAnchor: [24, -38], // Adjusted tooltip anchor
  shadowSize: [58, 58], // Increased shadow size
});
L.Marker.prototype.options.icon = iconDefault;

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'bt-map',
  styleUrl: './map.component.scss',
  templateUrl: './map.component.html',
})
export class MapComponent implements OnDestroy {
  geopoints = input<Geopoint[] | null | undefined>([]);
  readonly = input(false, { transform: booleanAttribute });
  dragging = input(true, { transform: booleanAttribute });
  emitMarkerClick = input(false, { transform: booleanAttribute });
  enableZoom = input(true, { transform: booleanAttribute });
  refitOnGeopointChanges = input(false, { transform: booleanAttribute });
  /**
   * Frames the markers on the first load even when a GPS position is known,
   * which otherwise owns the camera. The position still shows as its dot when
   * it is in view. For search results far from the device, such as the places
   * of a trip's plan searched at home (issue #2502).
   */
  fitToMarkers = input(false, { transform: booleanAttribute });
  clickOnMap = output<Geopoint>();
  clickOnMarker = output<Geopoint | undefined>();
  gpsPosition = input<Geopoint | null | undefined>();

  /**
   * Marker colour per geopoint id. Ids without an entry stay on the default
   * red, so maps that do not colour their markers are unaffected.
   */
  markerColors = input<Record<string, MarkerColor>>({});

  /**
   * Clustering folds nearby markers into a single bubble. Turn it off where the
   * whole point of the map is comparing markers that sit close together.
   */
  clusterMarkers = input(true, { transform: booleanAttribute });

  /**
   * Text drawn in a marker in place of its rating, per geopoint id, such as a
   * stop's number on a route. Ids without an entry keep the rating.
   */
  markerLabels = input<Record<string, string>>({});

  /**
   * Joins the geopoints with a straight line in the order they are given, to
   * show a route. Off by default. A route's markers are never clustered, so
   * every stop shows, even two at the same place; see `addMarkerLayer`.
   */
  showRoute = input(false, { transform: booleanAttribute });

  /**
   * Id of the geopoint the host has selected. The map moves to it and grows its
   * marker, so a selection made outside the map - a row in a list - leaves the
   * map in the same state as clicking that marker does. Maps that leave it
   * unset keep the marker-click-only focus they always had.
   */
  focusedGeopointId = input<string | null | undefined>();

  /**
   * Mobile vendors at their current position (GitHub issue #2343), drawn as
   * a marker of their own in a layer of their own: never clustered with the
   * geopoints, never part of the camera's fit, and never selected on the map.
   * A tap reports the vendor through {@link clickOnVendor}.
   */
  vendors = input<Geopoint[]>([]);
  clickOnVendor = output<Geopoint>();

  /**
   * A plan's spots still to try (GitHub issue #2504), as un-numbered pins in a
   * layer of their own: never clustered and never joined to the route. The
   * first time there are some, the camera frames them with the geopoints, so
   * a trip with spots and no Bites yet opens on its spots. A tap reports the
   * spot through {@link clickOnSpot}.
   */
  spots = input<Geopoint[]>([]);
  clickOnSpot = output<Geopoint>();

  /**
   * A plan's saved dishes still to try (issue #2506): blue pins beside the
   * spots, in a layer of their own and framed with them. A tap reports the
   * dish through {@link clickOnDish}.
   */
  dishes = input<Geopoint[]>([]);
  clickOnDish = output<Geopoint>();

  private readonly createTileLayer = inject(TILE_LAYER_FACTORY);
  private map!: L.Map;
  private markerClusterGroup: L.Layer = createMarkerClusterGroup();
  private markers: L.Marker[] = [];
  private routeLine: L.Polyline | undefined;
  private vendorLayer: L.Layer | undefined;
  private spotLayer: L.Layer | undefined;
  private dishLayer: L.Layer | undefined;
  private hasFramedSpots = false;
  private hasAutoFitted = false;
  private centeredGeopointId?: string;
  private resizeObserver?: ResizeObserver;
  private readonly mapChild = viewChild<ElementRef>('map');

  /** The selected geopoint, resolved from {@link focusedGeopointId}. */
  private readonly focusedGeopoint = computed(() => {
    const focusedId = this.focusedGeopointId();

    return focusedId
      ? this.cleanUpPoints().find((geopoint) => geopoint.id === focusedId)
      : undefined;
  });

  isReadonly = computed(() => {
    const positionsList = this.geopoints();
    const moreThenOnePosition = positionsList && positionsList.length > 1;
    return this.readonly() || moreThenOnePosition;
  });

  createMapEffect = afterRenderEffect(() => {
    const mapElement = this.mapChild();

    if (!mapElement || !!this.map) {
      return;
    }

    this.map = createMap(mapElement, this.enableZoom(), this.dragging());
    this.createTileLayer().addTo(this.map);

    const gpsPosition = this.gpsPosition();
    const geopoints = this.cleanUpPoints();

    if (geopoints && geopoints.length > 0) {
      this.updateMarkers(geopoints);

      // A focused geopoint owns the camera and `focusedGeopointEffect` moves it
      // there. The automatic fit ends on a timer and would otherwise win, which
      // is how the source modal opened on the device position while a candidate
      // 1500 km away was selected (issue #1306).
      if (this.fitToMarkers()) {
        this.fitCameraToGeopoints(geopoints);
      } else if (!this.focusedGeopoint()) {
        zoomToMarkers(gpsPosition, geopoints, this.markers, this.map);
      }

      this.hasAutoFitted = true;
    } else if (gpsPosition) {
      zoomToGpsOrDefault(gpsPosition, this.markers, geopoints, this.map);
    } else {
      this.map.setView([0, 0], 2);
    }

    this.addMapClickEvent();

    this.observeContainerResize(mapElement);
    this.forceMapRedraw();
  });

  /**
   * Keeps exactly one GPS marker on the map and moves it whenever a fresh
   * position arrives. Runs after `createMapEffect` so the map already exists on
   * the first pass.
   */
  gpsMarkerEffect = afterRenderEffect(() => {
    const gpsPosition = this.gpsPosition();

    if (!this.map) {
      return;
    }

    if (!gpsPosition) {
      removeGpsMarker(this.map);
      return;
    }

    addGpsMarker(gpsPosition, this.map);

    // A map still on the world view with nothing to show moves to the device
    // once its position arrives (GitHub issue #2226): the position picker of
    // a restaurant without a position, opened before the GPS answered.
    if (
      !this.cleanUpPoints().length &&
      (this.map.getZoom() ?? 0) <= WORLD_ZOOM
    ) {
      zoomToGeopoint(gpsPosition, this.map);
    }
  });

  /**
   * Redraws the vendor layer whenever the vendors change, and leaves the
   * camera where it is. Registered after `createMapEffect`, so the map exists.
   */
  vendorLayerEffect = afterRenderEffect(() => {
    const vendors = this.vendors();

    if (!this.map) {
      return;
    }

    if (this.vendorLayer) {
      clearMarkers(this.vendorLayer, this.map);
    }

    this.vendorLayer = vendors.length
      ? addVendorLayer(vendors, this.map, (vendor) =>
          this.clickOnVendor.emit(vendor),
        )
      : undefined;
  });

  /**
   * Redraws the plan's pins, spots (issue #2504) and dishes (issue #2506),
   * whenever they change.
   */
  spotLayerEffect = afterRenderEffect(() => {
    const spots = this.spots();
    const dishes = this.dishes();

    if (!this.map) {
      return;
    }

    if (this.spotLayer) {
      clearMarkers(this.spotLayer, this.map);
    }

    this.spotLayer = spots.length
      ? addSpotLayer(spots, this.map, (spot) => this.clickOnSpot.emit(spot))
      : undefined;

    if (this.dishLayer) {
      clearMarkers(this.dishLayer, this.map);
    }

    this.dishLayer = dishes.length
      ? addSpotLayer(
          dishes,
          this.map,
          (dish) => this.clickOnDish.emit(dish),
          'dish',
        )
      : undefined;

    const planPins = [...spots, ...dishes];

    if (planPins.length && !this.hasFramedSpots) {
      this.hasFramedSpots = true;
      // After the geopoints' own fit, which ends on a 100 ms timer.
      const points = [...untracked(() => this.cleanUpPoints()), ...planPins];
      setTimeout(() => this.frame(points), 150);
    }
  });

  private frame(points: Geopoint[]): void {
    if (points.length === 1) {
      zoomToGeopoint(points[0], this.map);
      return;
    }

    this.map.fitBounds(
      L.latLngBounds(
        points.map(({ latitude, longitude }) => [latitude, longitude]),
      ),
      { padding: [50, 50] },
    );
  }

  /**
   * Moves the camera to the focused geopoint and grows its marker. Registered
   * after `createMapEffect` so the map and its markers already exist, and it
   * depends on the geopoints because rebuilt markers come back unfocused.
   */
  focusedGeopointEffect = afterRenderEffect(() => {
    const focusedGeopoint = this.focusedGeopoint();
    const focusedId = this.focusedGeopointId();

    // Maps that do not drive a selection keep their own focus handling: the
    // marker click focuses there, and repainting the icons would undo it.
    if (!this.map || !focusedId) {
      return;
    }

    focusMarker(this.findFocusedMarker(), this.markers, this.map);

    // Only a change of selection moves the camera. A focused position that
    // moves under an unchanged selection - the manual pick follows the taps on
    // the map - must leave the view where the user put it.
    if (focusedGeopoint && focusedId !== this.centeredGeopointId) {
      this.centeredGeopointId = focusedId;
      zoomToGeopoint(focusedGeopoint, this.map);
    }
  });

  private findFocusedMarker(): L.Marker | undefined {
    const focusedId = this.focusedGeopointId();

    return focusedId
      ? this.markers.find((marker) => marker.options.title === focusedId)
      : undefined;
  }

  private cleanUpPoints(): Geopoint[] {
    return (this.geopoints() || []).filter((point) => !!point);
  }

  /**
   * Recenters the camera on the current GPS position and shows the pulsing
   * user marker, mimicking the Google Maps "my location" button. Falls back to
   * fitting the existing markers when no GPS fix is available.
   */
  recenterOnGps(): void {
    if (!this.map) {
      return;
    }

    zoomToGpsOrDefault(
      this.gpsPosition(),
      this.markers,
      this.cleanUpPoints(),
      this.map,
    );
  }

  setGeopointsEffect = effect(() => {
    const geopoints = this.geopoints();

    if (!this.map) return;

    if (!geopoints?.length) {
      this.map.setView([0, 0], 2);
      clearMarkers(this.markerClusterGroup, this.map);
      this.markers = [];
      this.updateRoute([]);
      this.hasAutoFitted = false;
      return;
    }

    this.updateMarkers(geopoints);

    // Only fit the camera to the markers on the first data load. Subsequent
    // updates (e.g. a new bite arriving via the live stream) must leave the
    // camera untouched so the user keeps their current pan/zoom.
    if (this.hasAutoFitted && !this.refitOnGeopointChanges()) {
      return;
    }

    // The focused geopoint owns the camera, see `createMapEffect`.
    if (this.focusedGeopoint()) {
      this.hasAutoFitted = true;
      return;
    }

    this.fitCameraToGeopoints(geopoints);
    this.hasAutoFitted = true;
  });

  private fitCameraToGeopoints(geopoints: Geopoint[]): void {
    const firstPosition = geopoints[0];

    // First focus on the first position briefly
    zoomToGeopoint(firstPosition, this.map);

    if (geopoints.length > 1) {
      // Then fit all markers after a short delay
      setTimeout(() => {
        fitMapToMarkers(this.markers, geopoints, this.map);
      }, 100);
    }
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();

    if (this.map) {
      this.map.remove();
    }
  }

  private forceMapRedraw(): void {
    setTimeout(() => {
      this.map.invalidateSize();
    }, 0);
  }

  /**
   * Leaflet caches the container size and only paints tiles for the area it
   * knew about, so a container that changes width after the map was built ends
   * up with the new size and the old tiles - blank space beside the map. The
   * single `invalidateSize` on creation cannot cover that, because the layout
   * driving the width can settle after it (the search page widens its column
   * when it switches into map view).
   */
  private observeContainerResize(element: ElementRef): void {
    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    this.resizeObserver = new ResizeObserver(() => {
      this.map?.invalidateSize();

      // A map that frames its markers frames them again at its settled size:
      // the first fit can run while a sheet is still sizing (issue #2502).
      const points = this.cleanUpPoints();

      if (this.map && this.fitToMarkers() && points.length > 1) {
        fitMapToMarkers(this.markers, points, this.map);
      }
    });
    this.resizeObserver.observe(element.nativeElement);
  }

  private updateMarkers(positions: Geopoint[]): void {
    clearMarkers(this.markerClusterGroup, this.map);
    this.markers = geopointsToMarkers(
      positions,
      this.markerColors(),
      this.markerLabels(),
    );
    this.markerClusterGroup = addMarkerLayer(this.markers, this.map, {
      clusterMarkers: this.clusterMarkers(),
      showRoute: this.showRoute(),
    });

    this.updateRoute(positions);

    if (this.emitMarkerClick()) {
      this.addMarkerClickEvent();
    }
  }

  /** Redraws the route line, or removes it when there is no route to show. */
  private updateRoute(positions: Geopoint[]): void {
    this.routeLine?.remove();
    this.routeLine = undefined;

    if (this.showRoute()) {
      this.routeLine = drawRoute(positions, this.map);
    }
  }

  private addMapClickEvent(): void {
    this.map.on('click', (e: L.LeafletMouseEvent) => {
      const position: Geopoint = {
        latitude: e.latlng.lat,
        longitude: e.latlng.lng,
      };

      // A host-driven focus survives a background tap: the selection lives
      // outside the map, so the map must not silently drop its mark. Without
      // `focusedGeopointId` this clears the focus exactly as it always did.
      focusMarker(this.findFocusedMarker(), this.markers, this.map);
      this.clickOnMarker.emit(undefined);

      if (!this.isReadonly()) {
        this.updateMarkers([position]);
        this.clickOnMap.emit(position);
      }
    });
  }

  private addMarkerClickEvent(): void {
    this.markers
      .filter((marker) => !!marker.options.title)
      .forEach((marker) => {
        marker.on('click', () => {
          const geopoint = this.geopoints()?.find(
            (gp) => gp.id === marker.options.title,
          );
          if (geopoint) {
            this.clickOnMarker.emit(geopoint);
            focusMarker(marker, this.markers, this.map);
          }
        });
      });
  }
}
