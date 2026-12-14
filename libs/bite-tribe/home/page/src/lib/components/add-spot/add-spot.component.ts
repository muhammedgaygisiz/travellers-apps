import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import {
  IonButton,
  IonCard,
  IonCardContent,
  IonIcon,
  IonToggle,
} from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { MapComponent } from 'bite-tribe-common/map';
import type { Geopoint, GooglePlace, Restaurant } from 'model';
import {
  RestaurantSelectorComponent,
  type RestaurantOption,
} from 'restaurant-selector';

export type AddSpotView = 'list' | 'map';

/** One pin on the results map: a Google place or a known restaurant. */
interface ResultPin {
  id: string;
  name: string;
  address: string;
  position: Geopoint;
}

const GOOGLE_PIN = 'google:';
const RESTAURANT_PIN = 'restaurant:';

/**
 * "Add spot" (issue #2502, canvas screens 1d and 1e): the restaurant search of
 * Create Bite, titled for a plan, with its results as a list or on a map. A
 * typed name alone is not offered, since a spot needs a real place. Picking a
 * row, or "Add as spot" on a pin, hands the place on; the host adds it and
 * closes the sheet.
 */
@Component({
  selector: 'bt-add-spot',
  templateUrl: './add-spot.component.html',
  styleUrl: './add-spot.component.scss',
  imports: [
    IonButton,
    IonCard,
    IonCardContent,
    IonIcon,
    IonToggle,
    MapComponent,
    RestaurantSelectorComponent,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddSpotComponent {
  readonly googlePlaces = input<readonly GooglePlace[]>([]);
  readonly googlePlacesLoading = input(false);
  readonly knownRestaurants = input<readonly Restaurant[]>([]);
  /** Where the device is: a dot on the map when it is in view, nothing more. */
  readonly userPosition = input<Geopoint | undefined>();
  /** Starts on the map, for stories. */
  readonly initialView = input<AddSpotView>('list');

  readonly searchPlaces = output<string>();
  readonly addPlace = output<GooglePlace>();
  readonly addRestaurant = output<string>();
  readonly closeSheet = output<void>();

  private readonly chosenView = signal<AddSpotView | undefined>(undefined);
  protected readonly view = computed(
    () => this.chosenView() ?? this.initialView(),
  );

  protected readonly selectedPinId = signal<string | undefined>(undefined);

  /** Known restaurants, as rows above the Google results. */
  protected readonly restaurantRows = computed<RestaurantOption[]>(() =>
    this.knownRestaurants().map((restaurant) => ({
      name: restaurant.name,
      position: restaurant.position,
      restaurantId: restaurant.id,
    })),
  );

  protected readonly pins = computed<ResultPin[]>(() => [
    ...this.knownRestaurants().map((restaurant) => ({
      id: `${RESTAURANT_PIN}${restaurant.id}`,
      name: restaurant.name,
      address: [restaurant.address?.street, restaurant.address?.city]
        .filter(Boolean)
        .join(', '),
      position: restaurant.position,
    })),
    ...this.googlePlaces().map((place) => ({
      id: `${GOOGLE_PIN}${place.placeId}`,
      name: place.name,
      address: place.address,
      position: place.position,
    })),
  ]);

  /** The List and Map toggle shows once there are results to place. */
  protected readonly hasResults = computed(() => this.pins().length > 0);

  protected readonly geopoints = computed<Geopoint[]>(() =>
    this.pins().map(({ id, position }) => ({
      id,
      latitude: position.latitude,
      longitude: position.longitude,
    })),
  );

  protected readonly selectedPin = computed(() =>
    this.pins().find(({ id }) => id === this.selectedPinId()),
  );

  protected setView(view: AddSpotView): void {
    this.chosenView.set(view);
    this.selectedPinId.set(undefined);
  }

  protected onSearch(text: string): void {
    this.selectedPinId.set(undefined);
    this.searchPlaces.emit(text);
  }

  protected selectPin(geopoint: Geopoint | undefined): void {
    this.selectedPinId.set(geopoint?.id);
  }

  protected pickRestaurant(row: RestaurantOption): void {
    if (row.restaurantId) {
      this.addRestaurant.emit(row.restaurantId);
    }
  }

  protected addSelectedPin(): void {
    const id = this.selectedPinId() ?? '';

    if (id.startsWith(RESTAURANT_PIN)) {
      this.addRestaurant.emit(id.slice(RESTAURANT_PIN.length));
      return;
    }

    const place = this.googlePlaces().find(
      ({ placeId }) => `${GOOGLE_PIN}${placeId}` === id,
    );

    if (place) {
      this.addPlace.emit(place);
    }
  }
}
