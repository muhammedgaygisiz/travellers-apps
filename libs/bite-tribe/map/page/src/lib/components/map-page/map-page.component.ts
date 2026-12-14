import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  viewChild,
} from '@angular/core';
import { PageComponent } from 'common/ui/page';
import {
  IonChip,
  IonContent,
  IonFab,
  IonFabButton,
  IonIcon,
  IonText,
} from '@ionic/angular';
import { MapComponent, MapSelectionComponent } from 'bite-tribe-common/map';
import {
  DEFAULT_DIETARY_FILTER_SETTINGS,
  type Bite,
  type DietaryFilterSettings,
  type DietaryFilterSource,
  type DietaryLabel,
  type Geopoint,
  type LikeClick,
  type Restaurant,
  currentPositionOf,
} from 'model';
import { DietaryFilterComponent } from 'bite-tribe/dietary-filter';
import { BiteComponent } from 'bite-tribe-common/bite';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  selector: 'map-page',
  templateUrl: './map-page.component.html',
  styleUrl: './map-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DietaryFilterComponent,
    PageComponent,
    IonChip,
    IonContent,
    IonText,
    IonFab,
    IonFabButton,
    IonIcon,
    MapComponent,
    BiteComponent,
    MapSelectionComponent,
    TranslocoPipe,
  ],
})
export class MapPageComponent {
  bites = input<Bite[]>();
  isAuthenticated = input(false);
  gpsPosition = input<Geopoint | null | undefined>();
  userId = input<string>();
  enableZoom = input(true);
  showMyPositionButton = input(false);
  /** Draws a label, such as a stop's number, in a Bite's marker. By Bite id. */
  markerLabels = input<Record<string, string>>({});
  /** Joins the Bites with a line in the order they are given. */
  showRoute = input(false);
  clusterMarkers = input(true);
  /**
   * The member's dietary filter over the home map (issue #2200), shown over
   * the map so a map with fewer Bites says why. Only the home map passes it.
   */
  dietaryLabels = input<readonly DietaryLabel[]>([]);
  dietarySettings = input<DietaryFilterSettings>(
    DEFAULT_DIETARY_FILTER_SETTINGS,
  );

  /**
   * Offers the "Food trucks" layer (GitHub issue #2343). Only the home feed's
   * map view passes it; every other map has no layer.
   */
  showFoodTrucksLayer = input(false);
  /** Whether the layer is on. Off by default. */
  foodTrucksLayer = input(false);
  /**
   * The mobile vendors the layer draws, at their current position. One whose
   * position is unknown right now is not drawn.
   */
  vendors = input<Restaurant[]>([]);

  readonly logoutClick = output();
  readonly likeButtonClick = output<LikeClick>();
  readonly biteClick = output<Bite>();
  readonly myPositionClick = output();
  readonly dietaryEnabledChange = output<boolean>();
  readonly dietarySourceChange = output<DietaryFilterSource>();
  readonly foodTrucksLayerChange = output<boolean>();
  readonly vendorClick = output<Restaurant>();

  /**
   * A trip plan's spots still to try (issue #2504), as un-numbered pins apart
   * from the route, with a legend telling the two apart. A tap reports the
   * spot's id, its `placeId`.
   */
  spots = input<Geopoint[]>([]);
  readonly spotClick = output<string>();

  private readonly map = viewChild(MapComponent);

  selectedBite: Bite | undefined | null;

  private readonly selection = viewChild(MapSelectionComponent);

  /** The open side panel covers the map's zoom control, which moves aside. */
  protected readonly hasSidePanel = computed(
    () => this.selection()?.isWideScreen() ?? false,
  );

  /**
   * Ionic's iOS swipe-back gesture listens on the router outlet for a touch
   * starting near the left edge, so a pinch with one finger there navigated
   * back instead of zooming. Leaflet has already handled the touch by the time
   * it reaches this host, so stopping it here keeps every map touch on the map.
   */
  keepTouchOnMap(event: Event): void {
    event.stopPropagation();
  }

  closeSelectedBite(): void {
    this.selectedBite = undefined;
  }

  /**
   * Recenters the map on the user's location and asks the container to refresh
   * nearby bites, matching the pull-to-refresh behavior of the home feed.
   */
  onMyPositionClick(): void {
    this.map()?.recenterOnGps();
    this.myPositionClick.emit();
  }

  positions = computed(() => {
    const bites = this.bites();
    return bites?.map(
      (bite: Bite) =>
        ({
          ...bite.position,
          id: bite.id,
          rating: this.getRating(bite),
        }) as Geopoint,
    );
  });

  /** Where each vendor stands now; nothing while the layer is off. */
  vendorPositions = computed((): Geopoint[] => {
    if (!this.showFoodTrucksLayer() || !this.foodTrucksLayer()) {
      return [];
    }

    return this.vendors().flatMap((vendor) => {
      const current = currentPositionOf(vendor);

      return current
        ? [
            {
              latitude: current.latitude,
              longitude: current.longitude,
              id: vendor.id,
            },
          ]
        : [];
    });
  });

  onVendorSelection(geopoint: Geopoint): void {
    const vendor = this.vendors().find(({ id }) => id === geopoint.id);

    if (vendor) {
      this.vendorClick.emit(vendor);
    }
  }

  onSpotSelection(spot: Geopoint): void {
    this.selectedBite = undefined;
    if (spot.id) {
      this.spotClick.emit(spot.id);
    }
  }

  onGeopointSelection(geopoint: Geopoint | undefined): void {
    if (!geopoint) {
      this.selectedBite = undefined;
      return;
    }

    this.selectedBite = this.bites()?.find(
      (bite: Bite) => bite.id === geopoint.id,
    );
  }

  private getRating(bite: Bite): number | undefined {
    if (!bite.rating || bite.rating === 0) return undefined;
    return bite.rating;
  }
}
