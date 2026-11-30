import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import {
  IonBadge,
  IonChip,
  IonIcon,
  IonModal,
  IonSelect,
  IonSelectOption,
  IonText,
} from '@ionic/angular/standalone';
import { TranslocoPipe } from '@jsverse/transloco';
import { DietaryFilterComponent } from 'bite-tribe/dietary-filter';
import {
  DEFAULT_DIETARY_FILTER_SETTINGS,
  type DietaryFilterSettings,
  type DietaryFilterSource,
  type DietaryLabel,
} from 'model';
import { TypeaheadComponent } from '../../type-ahead/type-ahead.component';

@Component({
  selector: 'bt-home-feed-controls',
  templateUrl: 'home-feed-controls.component.html',
  styleUrl: 'home-feed-controls.component.scss',
  imports: [
    DietaryFilterComponent,
    IonBadge,
    IonChip,
    IonIcon,
    IonModal,
    IonSelect,
    IonSelectOption,
    IonText,
    TranslocoPipe,
    TypeaheadComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomeFeedControlsComponent {
  showFilters = input(true);
  selectedFilters = input<string[]>([]);
  distance = input<number | undefined>();
  maxPriceFilter = input(0);
  showSearchChip = input(false);
  showMap = input(true);
  /** Off where the list has one fixed order, such as a trip's (issue #2354). */
  showSorting = input(true);
  sorting = input<string>('distance');
  allTags = input<string[]>([]);
  preferedCurrency = input('EUR');
  /**
   * The labels among the member's dietary choices (issue #2200). Only the
   * home feed passes them; every other list keeps its controls as they were.
   */
  dietaryLabels = input<readonly DietaryLabel[]>([]);
  dietarySettings = input<DietaryFilterSettings>(
    DEFAULT_DIETARY_FILTER_SETTINGS,
  );

  readonly gotoSearch = output<void>();
  readonly openMapView = output<void>();
  readonly sortingChange = output<string>();
  readonly filtersChanged = output<{
    tagFilters: string[];
    distanceFilter: string;
    priceFilter: number;
  }>();
  readonly filterCleared = output<void>();
  readonly dietaryEnabledChange = output<boolean>();
  readonly dietarySourceChange = output<DietaryFilterSource>();

  sortingLabelKey = computed(() => {
    switch (this.sorting()) {
      case 'distance':
        return 'distance';
      case 'likes':
        return 'likes';
      case 'createdAt':
        return 'date';
      case 'price':
        return 'price';
      case 'rating':
        return 'rating';
      default:
        return 'distance';
    }
  });

  numberOfFilters = computed(() => {
    const selectedFilters = this.selectedFilters();
    const distance = this.distance();
    const priceFilter = this.maxPriceFilter();

    return (
      selectedFilters.length + (distance ? 1 : 0) + (priceFilter > 0 ? 1 : 0)
    );
  });

  hasActiveFilters = computed(() => this.numberOfFilters() > 0);

  emitSortingChange(event: { detail?: { value: string } }): void {
    if (event.detail) {
      this.sortingChange.emit(event.detail.value);
    }
  }

  onFilterChange(
    filterSelection: {
      tagFilters: string[];
      distanceFilter: string;
      priceFilter: number;
    },
    modal: Pick<IonModal, 'dismiss'>,
  ): void {
    modal.dismiss();

    if (filterSelection) {
      this.filtersChanged.emit(filterSelection);
    }
  }

  onFiltersClear(modal: Pick<IonModal, 'dismiss'>): void {
    modal.dismiss();
    this.filterCleared.emit();
  }
}
