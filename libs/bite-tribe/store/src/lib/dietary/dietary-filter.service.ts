import {
  computed,
  effect,
  inject,
  Injectable,
  signal,
  untracked,
  type Signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { BiteTribeApiService } from 'bite-tribe/api';
import {
  DEFAULT_DIETARY_FILTER_SETTINGS,
  dietaryFilterLabelsOf,
  dietaryRestaurantIdsOf,
  dishDietaryReportsOf,
  filterByDiet,
  statementDietaryLabelsOf,
  type ActiveDietaryFilter,
  type DietaryChoice,
  type DietaryFilterable,
  type DietaryFilterSettings,
  type DietaryFilterSource,
  type DietaryLabel,
  type RestaurantDietaryEvidence,
} from 'model';
import { dietaryChoices } from '../app/selectors';
import { FilteringAndSortingActions } from '../filtering-and-sorting/actions';
import {
  activeDietaryFilter,
  dietaryFilterSettings,
} from '../filtering-and-sorting/selectors';
import { menuIdOfRestaurant } from '../utils/restaurant-menu.guard';

const NO_EVIDENCE: RestaurantDietaryEvidence = { statementLabels: [] };

/**
 * The dietary filters of GitHub issue #2200: the member's choices, their
 * switch and reach, and what each restaurant declares.
 *
 * A Bite carries its creator's labels, but what the restaurant declares for
 * the dish lives on the restaurant - its statements - and on its menu, which
 * `withMenuDietary` reads so a removed label is never among a dish's labels
 * (`UC - Find Dishes That Fit A Dietary Choice` `R-12`). So the restaurants
 * behind a list are read here, once each per session, and only while a
 * filter is in force: a member without one costs no read at all. Copying the
 * labels onto every Bite instead would need a backend to keep them in step
 * with every menu save, removal and restoration.
 *
 * Nothing here is sent anywhere: the choices are matched on the device and
 * never logged (`R-9`).
 */
@Injectable({ providedIn: 'root' })
export class DietaryFilterService {
  private readonly store = inject(Store);
  private readonly api = inject(BiteTribeApiService);

  private readonly choices = toSignal(this.store.select(dietaryChoices), {
    initialValue: [] as DietaryChoice[],
  });

  /**
   * The labels among the member's choices: what the filter asks for, and
   * nothing for a member whose choices are only avoidances.
   */
  readonly labels = computed(() => dietaryFilterLabelsOf(this.choices()));

  /** The switch and the reach, as the member left them on this device. */
  readonly settings = toSignal(this.store.select(dietaryFilterSettings), {
    initialValue: DEFAULT_DIETARY_FILTER_SETTINGS,
  });

  /** The filter in force, or nothing. */
  readonly active = toSignal(this.store.select(activeDietaryFilter), {
    initialValue: undefined as ActiveDietaryFilter | undefined,
  });

  private readonly evidence = signal<Record<string, RestaurantDietaryEvidence>>(
    {},
  );
  private readonly requested = new Set<string>();

  /** What each restaurant read so far declares, by restaurant id. */
  readonly restaurants = this.evidence.asReadonly();

  private readonly reports = signal<
    Record<string, Record<string, DietaryLabel[]>>
  >({});
  private readonly reportsRequested = new Set<string>();

  setEnabled(enabled: boolean): void {
    this.save({ ...this.settings(), enabled });
  }

  setSource(source: DietaryFilterSource): void {
    this.save({ ...this.settings(), source });
  }

  private save(settings: DietaryFilterSettings): void {
    this.store.dispatch(
      FilteringAndSortingActions.setDietaryFilter({ settings }),
    );
  }

  /** What one restaurant declares, or nothing until it has been read. */
  restaurant(restaurantId: string | undefined): RestaurantDietaryEvidence {
    return (restaurantId && this.evidence()[restaurantId]) || NO_EVIDENCE;
  }

  /**
   * Reads the restaurants not read yet: each one, then its menu. A failed
   * read declares nothing, so its Bites are judged on their own labels - the
   * filter then shows less, never a dish on a claim it could not check.
   */
  ensureRestaurants(restaurantIds: readonly string[]): void {
    [...new Set(restaurantIds)]
      .filter((id) => !this.requested.has(id))
      .forEach((id) => {
        this.requested.add(id);
        void this.readRestaurant(id).then((evidence) =>
          this.evidence.update((all) => ({ ...all, [id]: evidence })),
        );
      });
  }

  private async readRestaurant(
    restaurantId: string,
  ): Promise<RestaurantDietaryEvidence> {
    try {
      const restaurant = await this.api.loadRestaurant(restaurantId);
      const menuId = menuIdOfRestaurant(restaurant);
      const menu = menuId ? await this.api.loadMenu(menuId) : undefined;

      return {
        statementLabels: statementDietaryLabelsOf(
          restaurant?.dietaryStatements,
        ),
        ...(menu ? { menu } : {}),
      };
    } catch (error) {
      console.error('Error loading what a restaurant declares:', error);

      return NO_EVIDENCE;
    }
  }

  /**
   * What the Bites of each of a restaurant's dishes claim, by menu item id,
   * once the restaurant's Bites have been read. Read only for a filter that
   * reaches reports.
   */
  dishReports(
    restaurantId: string | undefined,
  ): Record<string, DietaryLabel[]> {
    return (restaurantId && this.reports()[restaurantId]) || {};
  }

  ensureDishReports(restaurantId: string): void {
    if (this.reportsRequested.has(restaurantId)) {
      return;
    }

    this.reportsRequested.add(restaurantId);
    void this.api
      .loadBitesForRestaurant(restaurantId)
      .catch((error: unknown) => {
        console.error("Error loading a restaurant's Bites:", error);

        return [];
      })
      .then((bites) =>
        this.reports.update((all) => ({
          ...all,
          [restaurantId]: dishDietaryReportsOf(bites),
        })),
      );
  }

  /**
   * Reads the restaurants a list needs while a filter is in force. Call in
   * an injection context, as from a field of a root service.
   */
  watch(source: Signal<readonly DietaryFilterable[]>): void {
    effect(() => {
      if (!this.active()) {
        return;
      }

      const ids = dietaryRestaurantIdsOf(source());

      untracked(() => this.ensureRestaurants(ids));
    });
  }

  /** A list as the filter shows it, reading the restaurants it needs. */
  filtered<T extends DietaryFilterable>(source: Signal<T[]>): Signal<T[]> {
    this.watch(source);

    return computed(() =>
      filterByDiet(source(), this.active(), this.evidence()),
    );
  }
}
