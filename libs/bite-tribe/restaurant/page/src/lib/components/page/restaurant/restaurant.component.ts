import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { PageComponent } from 'common/ui/page';
import {
  IonButton,
  IonCard,
  IonContent,
  IonIcon,
  IonLabel,
  IonSkeletonText,
} from '@ionic/angular';
import {
  Bite,
  DEFAULT_DIETARY_FILTER_SETTINGS,
  DietaryFilterSettings,
  DietaryFilterSource,
  DietaryLabel,
  LikeClick,
  MenuDietarySummary,
  linkNetworkIcon,
  linkNetworkName,
  openTimeRangesOf,
  Menu,
  MenuItem,
  Restaurant,
  RestaurantCurrentPosition,
  restaurantCategoriesOf,
  restaurantDietaryStatementsOf,
} from 'model';
import { MapComponent } from 'bite-tribe-common/map';
import { DietaryFilterComponent } from 'bite-tribe/dietary-filter';
import { EnsureProtocolPipe } from '../../../pipes/ensure-protocol.pipe';
import { RestaurantImageComponent } from '../../restaurant-image/restaurant-image.component';
import { getPosition } from '../../../utils/get-position';
import { getDistance } from '../../../utils/get-distance';
import { DistanceComponent } from 'common/distance';
import { uniqueBitesByName } from '../../../utils/unique-bites-by-name';
import { uniqueTagsFromBites } from '../../../utils/unique-tags-from-bites';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { averageRatingOf, ratedBitesOf } from 'utils';
import { TagsInputComponent } from 'common/ui/tags';

import { SpotActionsComponent } from '../../spot-actions/spot-actions.component';
@Component({
  selector: 'restaurant',
  templateUrl: 'restaurant.component.html',
  styleUrl: './restaurant.component.scss',
  imports: [
    DietaryFilterComponent,
    PageComponent,
    IonContent,
    IonButton,
    IonCard,
    IonIcon,
    IonSkeletonText,
    MapComponent,
    IonLabel,
    EnsureProtocolPipe,
    RestaurantImageComponent,
    DistanceComponent,
    TranslocoPipe,
    TagsInputComponent,
    SpotActionsComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RestaurantComponent {
  /** How each link is shown: its logo and name (#2224). */
  protected readonly linkNetworkIcon = linkNetworkIcon;
  protected readonly linkNetworkName = linkNetworkName;
  /** A day's hours as guests see them (#2227). */
  protected readonly openTimeRangesOf = openTimeRangesOf;

  bite = input<Bite>();
  bites = input<Bite[]>();
  userId = input<string>();
  restaurant = input<Restaurant>();
  /**
   * Where a mobile vendor stands now, as `currentPositionOf` reads it, or
   * nothing while that is unknown (GitHub issue #2343). Ignored for a
   * restaurant that is not mobile.
   */
  currentPosition = input<RestaurantCurrentPosition>();
  menu = input<Menu>();
  /** The route's Bites have not arrived yet (first load only). */
  bitesLoading = input(false);
  /** The route's restaurant id resolved to nothing, or could not be read. */
  notFound = input(false);
  /**
   * Whether the guest follows the restaurant, or `undefined` while that is not
   * known, which hides the button (GitHub issue #2132).
   */
  following = input<boolean>();
  /** A follow or unfollow is being written. */
  followPending = input(false);

  /** The labels among the member's dietary choices (GitHub issue #2200). */
  dietaryLabels = input<readonly DietaryLabel[]>([]);
  dietarySettings = input<DietaryFilterSettings>(
    DEFAULT_DIETARY_FILTER_SETTINGS,
  );

  /**
   * How many dishes fit the member's dietary filter, and by whose claim, or
   * nothing while no filter is in force or the menu is not read yet.
   */
  dietarySummary = input<MenuDietarySummary | undefined>(undefined);

  readonly dietaryEnabledChange = output<boolean>();
  readonly dietarySourceChange = output<DietaryFilterSource>();

  readonly createBiteClick = output<MenuItem>();
  readonly showMenuClick = output<Restaurant | undefined>();
  readonly followClick = output<void>();
  readonly showBitesClick = output<Restaurant | undefined>();
  readonly biteClick = output<Bite>();
  readonly likeButtonClick = output<LikeClick>();
  readonly backClick = output<void>();

  /**
   * Opened from a plan (issue #2506), the restaurant is one of its spots:
   * the page then adds the spot's actions under its rating, named after the
   * plan's list. Elsewhere it is unset and the page is as it always was.
   */
  readonly spotListName = input<string>();
  /** The owner's Bite that tried the spot, once tried. */
  readonly spotTriedWith = input<string>();
  readonly spotCreateBiteClick = output<void>();
  readonly spotNavigateClick = output<void>();
  readonly spotRemoveClick = output<void>();
  readonly selectedSegment = signal<'bites' | 'menu'>('bites');

  /**
   * The restaurant document has not arrived yet. The page used to assemble
   * itself as the reads landed, which put its empty states and its menu button
   * on screen before it was known whether the restaurant was loaded at all. It
   * now holds a skeleton until the document resolves, the same way Bite details
   * does. See GitHub issue #1381.
   *
   * It also waits for the Bites. The rating, the Bite count and the tags come
   * from them, and they arrive separately, so those parts used to pop in after
   * the skeleton had gone. A restaurant that cannot be found ends the wait in
   * the not-found state instead of a skeleton that never resolves. See GitHub
   * issue #2124.
   */
  isLoading = computed(
    () => !this.notFound() && (!this.restaurant() || this.bitesLoading()),
  );

  /**
   * Whether the loaded restaurant carries a menu to navigate to. Without one
   * `navigateToMenu` falls back to a route keyed by place name, which lands on
   * the empty-menu page even for a restaurant that has a menu, so the button is
   * gated on this the way the Bites link is gated on its Bite count.
   */
  hasMenu = computed(() => !!this.restaurant()?.menuId);

  /** The shared rule the owner's dashboard reads too (GitHub issue #2133). */
  ratedBites = computed(() => ratedBitesOf(this.bites() || []));

  ratedBiteCount = computed(() => this.ratedBites().length);

  bitesCount = computed(() => this.uniqueBites().length);

  averageBiteRating = computed(() => averageRatingOf(this.bites() || []));

  placeName = computed(() => {
    const bite = this.bite();
    const restaurant = this.restaurant();
    return restaurant?.name || bite?.place;
  });

  private readonly transloco = inject(TranslocoService);

  private readonly activeLang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang?.() || 'en',
  });

  /** A food truck or another vendor that moves (GitHub issue #2343). */
  isMobile = computed(() => !!this.restaurant()?.mobile);

  /** The time of day a mobile vendor's current position was set. */
  hereSince = computed(() => {
    const current = this.currentPosition();

    return current
      ? new Intl.DateTimeFormat(this.activeLang(), {
          hour: 'numeric',
          minute: '2-digit',
        }).format(current.setAtTimestamp)
      : '';
  });

  /**
   * A mobile vendor is measured to where it stands now, and shows no
   * distance while that is unknown: neither its fixed address nor the Bite
   * that led here says where it is (issue #2343).
   */
  placeDistance = computed(() => {
    const bite = this.bite();
    const restaurant = this.restaurant();

    if (restaurant?.mobile) {
      return this.currentPosition() ? restaurant.distance : undefined;
    }

    return getDistance(restaurant, bite);
  });

  /** The map's pin: a mobile vendor's current position, or none. */
  position = computed(() => {
    const bite = this.bite();
    const restaurant = this.restaurant();

    if (this.isMobile()) {
      const current = this.currentPosition();

      return current
        ? { latitude: current.latitude, longitude: current.longitude }
        : null;
    }

    return getPosition(restaurant, bite);
  });

  uniqueBites = computed(() => {
    const bites = this.bites() || [];
    return uniqueBitesByName(bites).sort(
      (a, b) => (a.price || 0) - (b.price || 0),
    );
  });

  uniqueTags = computed(() => uniqueTagsFromBites(this.bites() || []));

  /**
   * The kind of venue, as the restaurant states it (issue #2131). Empty for a
   * restaurant that has not said, and then nothing is shown.
   */
  categories = computed(() => restaurantCategoriesOf(this.restaurant()));

  /**
   * What the restaurant says about its whole kitchen (issue #2194), and its
   * cross-contamination note. Both shown as declared by the restaurant.
   */
  dietaryStatements = computed(() =>
    restaurantDietaryStatementsOf(this.restaurant()?.dietaryStatements),
  );

  crossContaminationNote = computed(
    () => this.restaurant()?.crossContaminationNote?.trim() ?? '',
  );

  setSelectedSegment(selectedSegment: unknown): void {
    if (selectedSegment !== 'bites' && selectedSegment !== 'menu') {
      return;
    }
    this.selectedSegment.set(selectedSegment);
  }
}
