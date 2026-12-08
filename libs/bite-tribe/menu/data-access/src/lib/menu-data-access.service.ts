import {
  computed,
  effect,
  inject,
  Injectable,
  Signal,
  untracked,
} from '@angular/core';
import { BiteTribeStoreService, DietaryFilterService } from 'bite-tribe/store';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  dietaryVoteScopeKey,
  menuDietaryLabelsOf,
  splitMenuByDiet,
  statementDietaryLabelsOf,
  withMenuIds,
} from 'model';
import type {
  Bite,
  DietaryFilterSource,
  DietaryLabelTallies,
  MenuDietarySplit,
  DietaryOwnVotes,
  LinkBiteToMenuItemRequest,
  LinkBiteToMenuItemResult,
  DismissUnlinkedBiteResult,
  LinkBiteToRestaurantResult,
  UnlinkedBite,
  Menu,
  DietaryRestorationDraft,
  DietaryRestorationOutcome,
  MenuItemStats,
  SaveMenuDietaryLabelsResult,
  VoteDietaryLabelRequest,
  VoteDietaryLabelResult,
} from 'model';
import type { Observable } from 'rxjs';
import { awaitFolderPhotoVerdict, BiteTribeApiService } from 'bite-tribe/api';
import { createEntityId } from 'utils';

@Injectable({
  providedIn: 'root',
})
export class MenuDataAccessService {
  private readonly storeService = inject(BiteTribeStoreService);
  private readonly api = inject(BiteTribeApiService);
  private readonly dietaryFilter = inject(DietaryFilterService);

  bite = toSignal(this.storeService.bite$);
  restaurant = toSignal(this.storeService.restaurant$);
  userId = toSignal(this.storeService.userId$, { initialValue: '' });
  isAuthenticated = toSignal(this.storeService.isAuthenticated$, {
    initialValue: false,
  });

  private readonly storedMenu = toSignal(this.storeService.menu$);

  /**
   * The route's menu, with an id on every category, item and variant.
   *
   * Menus written before issue #1099 carry none, and the admin backfill closes
   * that for the collection at rest - but only once an operator has pressed it,
   * and only for menus that existed when they did. Filling in what is missing
   * on read means the editor is keying by id from the first render either way,
   * and the ids it generated are persisted by the owner's next save.
   *
   * `withMenuIds` returns the menu it was given when nothing was missing, so a
   * menu that has been backfilled passes through by identity and the
   * `linkedSignal` chain the editor is built on is not restarted on every read.
   */
  menu: Signal<Menu | undefined> = computed(() => {
    const stored = this.storedMenu();

    return stored ? withMenuIds(stored, createEntityId) : stored;
  });

  /** The labels among the member's dietary choices (GitHub issue #2200). */
  dietaryLabels = this.dietaryFilter.labels;
  dietarySettings = this.dietaryFilter.settings;

  /**
   * The menu as the member's dietary filter shows it (GitHub issue #2200):
   * the dishes that fit as served, and apart from them those that can be
   * made to fit. Nothing without a filter in force, and the menu is shown
   * whole. A filter that reaches reports reads the restaurant's Bites once,
   * for the labels they carry on each dish.
   */
  dietarySplit: Signal<MenuDietarySplit | undefined> = computed(() => {
    const filter = this.dietaryFilter.active();
    const menu = this.menu();

    if (!filter || !menu) {
      return undefined;
    }

    const restaurant = this.restaurant();

    return splitMenuByDiet(
      menu,
      filter,
      statementDietaryLabelsOf(restaurant?.dietaryStatements),
      this.dietaryFilter.dishReports(restaurant?.id),
    );
  });

  constructor() {
    effect(() => {
      const restaurantId = this.restaurant()?.id;

      if (restaurantId && this.dietaryFilter.active()?.source === 'reported') {
        untracked(() => this.dietaryFilter.ensureDishReports(restaurantId));
      }
    });
  }

  setDietaryFilterEnabled(enabled: boolean): void {
    this.dietaryFilter.setEnabled(enabled);
  }

  setDietaryFilterSource(source: DietaryFilterSource): void {
    this.dietaryFilter.setSource(source);
  }

  /** True while the route's menu has neither arrived nor been given up on. */
  isMenuLoading = toSignal(this.storeService.isMenuLoading$, {
    initialValue: true,
  });

  /** True once the read settled and there is no menu to show (#1382). */
  isMenuUnavailable = toSignal(this.storeService.isMenuUnavailable$, {
    initialValue: false,
  });

  /**
   * The restaurant comes from the **route parameter**, not from the loaded
   * restaurant. Both menu routes carry `:restaurantId`, so the parameter is
   * always there; `restaurant` is only there once the restaurants have loaded.
   * Until issue #1653 it was also `undefined` whenever there was no GPS
   * position, and reading the id off it failed the save for anyone who had
   * declined the location permission. The rules that authorise the write read
   * this id (issue #1078), so the route stays the source either way.
   */
  async saveMenu(menu: Menu): Promise<SaveMenuDietaryLabelsResult> {
    const restaurantId = this.storeService.restaurantIdFromUrl();

    await this.api.saveMenu(menu, restaurantId);

    // The labels go second, through the callable, once the dishes they name
    // are stored (issue #2198). The menu write carries none of them.
    return this.api.saveMenuDietaryLabels({
      restaurantId: restaurantId ?? '',
      items: menuDietaryLabelsOf(menu),
    });
  }

  /**
   * Asks for a removed dietary label back on the route's restaurant (GitHub
   * issue #2199). With a photo, the request is sent first - it marks the
   * photo pending - and the photo is uploaded into the request's folder; the
   * answer says whether the image check passed it, refused it, or has not
   * answered yet. An upload that fails rejects, after the request was sent.
   */
  async requestDietaryLabelRestoration(
    draft: DietaryRestorationDraft,
  ): Promise<DietaryRestorationOutcome> {
    const result = await this.api.requestDietaryLabelRestoration({
      restaurantId: this.storeService.restaurantIdFromUrl() ?? '',
      menuItemId: draft.menuItemId,
      label: draft.label,
      explanation: draft.explanation,
      withPhoto: !!draft.photo,
    });

    if (result.status !== 'requested' || !draft.photo) {
      return result.status === 'requested'
        ? { status: 'requested' }
        : { status: 'not-removed' };
    }

    const verdict = awaitFolderPhotoVerdict(
      this.api.dietaryEvidenceVerdict$(result.removalId),
    );

    await this.api.uploadDietaryEvidence(result.removalId, draft.photo);

    return {
      status: 'requested',
      photo: (await verdict)?.imageStatus ?? 'checking',
    };
  }

  /**
   * The currency this menu's prices are stated in (GitHub issue #1102).
   *
   * Takes the restaurant off the route for the same reason {@link saveMenu}
   * does, and an empty `currency` means "not stated" - the field is removed
   * rather than emptied.
   */
  saveMenuCurrency(menuId: string, currency: string): Promise<void> {
    return this.api.saveMenuCurrency(
      menuId,
      this.storeService.restaurantIdFromUrl(),
      currency,
    );
  }

  /**
   * The owner takes a menu built from guests' Bites as their own (GitHub
   * issue #2214). The restaurant comes off the route, as for {@link saveMenu}.
   */
  confirmMenuAsOwn(menuId: string): Promise<void> {
    return this.api.confirmMenuAsOwn(
      menuId,
      this.storeService.restaurantIdFromUrl(),
    );
  }

  /**
   * Records that the account holding the route's restaurant saved its menu
   * (GitHub issue #2126), which ticks "Menu reviewed" on the business
   * dashboard. Called by the business menu editor only.
   */
  async markMenuReviewed(): Promise<void> {
    const restaurantId = this.storeService.restaurantIdFromUrl();

    if (restaurantId) {
      await this.api.markMenuReviewed(restaurantId);
    }
  }

  retryMenuLoad(): void {
    this.storeService.retryMenuLoad();
  }

  prepareBiteFromMenuItem(biteToBeCreated: Partial<Bite>): void {
    this.storeService.cacheBite(biteToBeCreated);
  }

  /** What people thought of each dish on one menu (GitHub issue #1113). */
  loadMenuItemStats(
    restaurantId: string,
  ): Promise<Record<string, MenuItemStats>> {
    return this.api.loadMenuItemStats(restaurantId);
  }

  /**
   * The dietary label counts of a restaurant's dishes, by menu item id, live
   * (GitHub issue #2197).
   */
  dietaryLabelTallies$(
    restaurantId: string,
  ): Observable<Record<string, DietaryLabelTallies>> {
    return this.api.dietaryLabelTallies$(
      dietaryVoteScopeKey({ type: 'menuItem', restaurantId, menuItemId: '' }),
    );
  }

  /** The signed-in member's own votes on a restaurant's dishes, by id. */
  loadOwnDietaryVotes(
    restaurantId: string,
  ): Promise<Record<string, DietaryOwnVotes>> {
    const uid = this.userId();

    return uid
      ? this.api.loadOwnDietaryVotes(
          dietaryVoteScopeKey({
            type: 'menuItem',
            restaurantId,
            menuItemId: '',
          }),
          uid,
        )
      : Promise.resolve({});
  }

  /** Disputes a dish's label (issue #2414) through `voteDietaryLabel`. */
  voteDietaryLabel(
    request: VoteDietaryLabelRequest,
  ): Promise<VoteDietaryLabelResult> {
    return this.api.voteDietaryLabel(request);
  }

  /** The Bites written about one dish, newest first. */
  /**
   * Every Bite about the route's restaurant, newest first (GitHub issue
   * #2216), for the business app's Guest Bites page.
   */
  loadBitesForRestaurant(): Promise<Bite[]> {
    return this.api.loadBitesForRestaurant(
      this.storeService.restaurantIdFromUrl() ?? '',
    );
  }

  /** An owner's link between a guest's Bite and a dish (issue #2216). */
  linkBiteToMenuItem(
    request: LinkBiteToMenuItemRequest,
  ): Promise<LinkBiteToMenuItemResult> {
    return this.api.linkBiteToMenuItem(request);
  }

  /**
   * The unlinked Bites naming the route's restaurant, a mobile vendor (GitHub
   * issue #2346), newest first.
   */
  listUnlinkedBitesForRestaurant(): Promise<UnlinkedBite[]> {
    return this.api.listUnlinkedBitesForRestaurant(
      this.storeService.restaurantIdFromUrl() ?? '',
    );
  }

  /** Links an earlier Bite to the route's mobile vendor (issue #2346). */
  linkBiteToRestaurant(biteId: string): Promise<LinkBiteToRestaurantResult> {
    return this.api.linkBiteToRestaurant({
      biteId,
      restaurantId: this.storeService.restaurantIdFromUrl() ?? '',
    });
  }

  /** Says an earlier Bite is not the route's vendor's (issue #2346). */
  dismissUnlinkedBite(biteId: string): Promise<DismissUnlinkedBiteResult> {
    return this.api.dismissUnlinkedBite({
      biteId,
      restaurantId: this.storeService.restaurantIdFromUrl() ?? '',
    });
  }

  loadBitesForMenuItem(menuItemId: string): Promise<Bite[]> {
    return this.api.loadBitesForMenuItem(menuItemId);
  }
}
