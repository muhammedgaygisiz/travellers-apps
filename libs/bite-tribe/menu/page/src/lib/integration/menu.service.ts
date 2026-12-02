import { computed, inject, Injectable, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MenuDataAccessService } from 'bite-tribe/menu-data-access';
import { DietaryDisputeService } from 'bite-tribe/dietary-vote';
import {
  isRestaurantOwner,
  menuItemDietaryOf,
  type Bite,
  type DietaryFilterSource,
  type DietaryLabel,
  type DietaryLabelTallies,
  type DietaryOwnVotes,
  type Menu,
  type MenuItem,
  type MenuItemStats,
} from 'model';
import { NavController } from '@ionic/angular';
import { distinctUntilChanged, of, switchMap } from 'rxjs';
import type {
  MenuDietaryVoteClick,
  MenuDietaryVotes,
} from '../components/menu-item/menu-item.component';

@Injectable({
  providedIn: 'root',
})
export class MenuService {
  dataAccess = inject(MenuDataAccessService);
  private readonly navController = inject(NavController);
  private readonly dietaryDispute = inject(DietaryDisputeService);

  bite = this.dataAccess.bite;
  restaurant = this.dataAccess.restaurant;
  menu = this.dataAccess.menu;
  isMenuLoading = this.dataAccess.isMenuLoading;
  isMenuUnavailable = this.dataAccess.isMenuUnavailable;
  dietaryLabels = this.dataAccess.dietaryLabels;
  dietarySettings = this.dataAccess.dietarySettings;
  dietarySplit = this.dataAccess.dietarySplit;

  private readonly itemStats = signal<Record<string, MenuItemStats>>({});
  private readonly dishBites = signal<Bite[]>([]);
  private readonly openDish = signal<MenuItem | undefined>(undefined);
  private readonly loadingBites = signal(false);

  private readonly restaurantId = computed(() => this.restaurant()?.id);

  /**
   * What diners said about the dishes' dietary labels, by menu item id, live
   * (GitHub issue #2197): a vote anybody casts reaches every open menu.
   */
  private readonly dietaryTallies = toSignal(
    toObservable(this.restaurantId).pipe(
      distinctUntilChanged(),
      switchMap((restaurantId) =>
        restaurantId
          ? this.dataAccess.dietaryLabelTallies$(restaurantId)
          : of({} as Record<string, DietaryLabelTallies>),
      ),
    ),
    { initialValue: {} as Record<string, DietaryLabelTallies> },
  );

  private readonly ownDietaryVotes = signal<Record<string, DietaryOwnVotes>>(
    {},
  );

  /**
   * The counts, the member's own disputes, and whether the dispute link is
   * offered: to a signed-in member who does not hold the restaurant
   * (issue #2414). The callable decides the rest of who may.
   */
  readonly dietaryVotes = computed<MenuDietaryVotes>(() => ({
    tallies: this.dietaryTallies(),
    own: this.ownDietaryVotes(),
    canVote:
      this.dataAccess.isAuthenticated() &&
      !isRestaurantOwner(this.restaurant(), this.dataAccess.userId()),
  }));

  /** What people thought of each dish, keyed by menu item id (issue #1113). */
  readonly stats = computed(() => this.itemStats());

  /** The dish whose Bites are open, or nothing. */
  readonly selectedDish = computed(() => this.openDish());

  /** The Bites of that dish, newest first. */
  readonly bitesForDish = computed(() => this.dishBites());

  readonly isLoadingBites = computed(() => this.loadingBites());

  /**
   * Loads the aggregates for this restaurant's dishes.
   *
   * One read for the whole menu rather than one per row, and a failure is an
   * empty map: the signal under a dish is worth having and is not worth a menu
   * that does not load.
   */
  async loadStats(): Promise<void> {
    const restaurantId = this.restaurant()?.id;

    if (!restaurantId) {
      return;
    }

    this.itemStats.set(await this.dataAccess.loadMenuItemStats(restaurantId));
  }

  /** The member's own votes on this restaurant's dishes (issue #2197). */
  async loadOwnDietaryVotes(): Promise<void> {
    const restaurantId = this.restaurantId();

    this.ownDietaryVotes.set(
      restaurantId
        ? await this.dataAccess.loadOwnDietaryVotes(restaurantId)
        : {},
    );
  }

  /**
   * Opens the sheet to dispute a dish's labels (GitHub issue #2414), with
   * the label the member tapped ticked, sends one dispute per label ticked, says what came of it, and reads
   * the member's disputes again once one counted.
   */
  async voteDietaryLabel({
    item,
    label: preselected,
  }: MenuDietaryVoteClick): Promise<void> {
    const restaurantId = this.restaurantId();
    const { labels } = menuItemDietaryOf(item);

    if (!restaurantId || !item.id || !labels.length) {
      return;
    }

    const own = this.ownDietaryVotes()[item.id] ?? {};

    const results = await this.dietaryDispute.run(
      {
        labels,
        ownDisputes: (Object.keys(own) as DietaryLabel[]).filter(
          (label) => own[label] === 'dispute',
        ),
        tallies: this.dietaryTallies()[item.id] ?? {},
        preselected,
      },
      (dispute) =>
        this.dataAccess.voteDietaryLabel({
          target: { type: 'menuItem', restaurantId, menuItemId: item.id },
          vote: 'dispute',
          ...dispute,
        }),
    );

    if (results?.some((result) => result?.status === 'saved')) {
      await this.loadOwnDietaryVotes();
    }
  }

  setDietaryFilterEnabled(enabled: boolean): void {
    this.dataAccess.setDietaryFilterEnabled(enabled);
  }

  setDietaryFilterSource(source: DietaryFilterSource): void {
    this.dataAccess.setDietaryFilterSource(source);
  }

  /** Opens what people said about one dish. */
  async openBitesFor(item: MenuItem): Promise<void> {
    if (!item.id) {
      return;
    }

    this.openDish.set(item);
    this.dishBites.set([]);
    this.loadingBites.set(true);

    try {
      this.dishBites.set(await this.dataAccess.loadBitesForMenuItem(item.id));
    } finally {
      this.loadingBites.set(false);
    }
  }

  /** Closes it, dropping the Bites so the next dish starts from nothing. */
  closeBites(): void {
    this.openDish.set(undefined);
    this.dishBites.set([]);
  }

  /**
   * Leaves the menu only once the save has landed. A menu save can be refused
   * by the ownership-scoped rules (issue #1078), and navigating back on a
   * refusal would report success for a change that was thrown away.
   */
  async saveMenu(menu: Menu): Promise<void> {
    await this.dataAccess.saveMenu(menu);

    this.navController.back();
  }

  /**
   * Reads the menu again after a failed read, which is worth offering because a
   * failure says nothing about the menu itself - a timeout or an offline device
   * leaves it perfectly intact. See GitHub issue #1382.
   */
  retryMenuLoad(): void {
    this.dataAccess.retryMenuLoad();
  }

  /** Leaves a menu that cannot be shown, rather than stranding the user on it. */
  goBack(): void {
    this.navController.back();
  }

  prepareBiteFromMenuItem(menuItem: MenuItem): void {
    const restaurant = this.restaurant();

    // The menu's own currency (issue #1102), so a dish priced in Swiss francs
    // is not recorded as euros (issue #2129). A menu that states none passes
    // none, and the Bite form fills it the way it does for any new Bite -
    // from the location or the user's preferred currency, where the user sees
    // and can change it - instead of the euro this used to hardcode.
    const currency = this.menu()?.currency;
    const biteToBeCreated: Partial<Bite> = {
      ...(currency ? { currency } : {}),
      name: menuItem.name,
      place: restaurant?.name || '',
      position: restaurant?.position || { latitude: 0, longitude: 0 },
      price: menuItem.price,
      userId: '',
      restaurantId: restaurant?.id,
      // The same link a Bite made from an order carries (issue #1113). This
      // path has had the `MenuItem` in hand since before that issue, and it is
      // the one that works today: table ordering needs a floor plan and
      // printed codes, and a menu needs neither - so without this the counts
      // under a menu row would be empty for everybody.
      ...(menuItem.id ? { menuItemId: menuItem.id } : {}),
    };

    this.dataAccess.prepareBiteFromMenuItem(biteToBeCreated);

    this.navController.navigateForward(['new-bite']);
  }
}
