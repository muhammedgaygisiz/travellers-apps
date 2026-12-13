import { TestBed } from '@angular/core/testing';
import { MenuDataAccessService } from '../menu-data-access.service';
import { BiteTribeStoreService, DietaryFilterService } from 'bite-tribe/store';
import { signal, Signal } from '@angular/core';
import type { ActiveDietaryFilter, DietaryLabel } from 'model';
import { BiteTribeApiService } from 'bite-tribe/api';
import { Menu } from 'model';
import { of } from 'rxjs';

jest.mock('@capacitor-firebase/firestore');
jest.mock('@capacitor-firebase/analytics');

const dietaryFilter = {
  labels: signal<DietaryLabel[]>([]),
  settings: signal({ enabled: true, source: 'reported' }),
  active: signal<ActiveDietaryFilter | undefined>(undefined),
  dishReports: jest.fn((): Record<string, DietaryLabel[]> => ({})),
  ensureDishReports: jest.fn(),
  setEnabled: jest.fn(),
  setSource: jest.fn(),
};

describe(MenuDataAccessService.name, () => {
  let service: MenuDataAccessService;
  let apiMock: {
    saveMenu: jest.Mock;
    saveMenuDietaryLabels: jest.Mock;
    requestDietaryLabelRestoration: jest.Mock;
    uploadDietaryEvidence: jest.Mock;
    dietaryEvidenceVerdict$: jest.Mock;
    confirmMenuAsOwn: jest.Mock;
    loadMenuItemStats: jest.Mock;
    loadBitesForMenuItem: jest.Mock;
    loadBitesForRestaurant: jest.Mock;
    linkBiteToMenuItem: jest.Mock;
    listUnlinkedBitesForRestaurant: jest.Mock;
    linkBiteToRestaurant: jest.Mock;
    dismissUnlinkedBite: jest.Mock;
    dietaryLabelTallies$: jest.Mock;
    loadOwnDietaryVotes: jest.Mock;
    voteDietaryLabel: jest.Mock;
  };
  let storeMock: {
    bite: Signal<unknown>;
    restaurant: Signal<unknown>;
    menu: Signal<unknown>;
    isMenuLoading: Signal<boolean>;
    isMenuUnavailable: Signal<boolean>;
    restaurantIdFromUrl: jest.Mock;
    cacheBite: jest.Mock;
    retryMenuLoad: jest.Mock;
    userId: Signal<string>;
    isAuthenticated: Signal<boolean>;
  };

  beforeEach(() => {
    dietaryFilter.active.set(undefined);
    dietaryFilter.dishReports.mockReturnValue({});
    dietaryFilter.ensureDishReports.mockClear();
    apiMock = {
      saveMenu: jest.fn().mockResolvedValue(undefined),
      saveMenuDietaryLabels: jest
        .fn()
        .mockResolvedValue({ status: 'saved', locked: [], pending: [] }),
      requestDietaryLabelRestoration: jest
        .fn()
        .mockResolvedValue({ status: 'requested', removalId: 'r1__m1__vegan' }),
      uploadDietaryEvidence: jest.fn().mockResolvedValue(undefined),
      dietaryEvidenceVerdict$: jest
        .fn()
        .mockReturnValue(
          of({ imageStatus: 'uploaded', imagePath: 'https://p' }),
        ),
      confirmMenuAsOwn: jest.fn().mockResolvedValue(undefined),
      loadMenuItemStats: jest.fn().mockResolvedValue({}),
      loadBitesForMenuItem: jest.fn().mockResolvedValue([]),
      loadBitesForRestaurant: jest.fn().mockResolvedValue([]),
      linkBiteToMenuItem: jest.fn().mockResolvedValue({}),
      listUnlinkedBitesForRestaurant: jest.fn().mockResolvedValue([]),
      linkBiteToRestaurant: jest.fn().mockResolvedValue({}),
      dismissUnlinkedBite: jest.fn().mockResolvedValue({}),
      dietaryLabelTallies$: jest.fn().mockReturnValue(of({})),
      loadOwnDietaryVotes: jest.fn().mockResolvedValue({ m1: {} }),
      voteDietaryLabel: jest.fn().mockResolvedValue({ status: 'saved' }),
    };
    storeMock = {
      bite: signal(undefined),
      restaurant: signal(undefined),
      menu: signal(undefined),
      isMenuLoading: signal(true),
      isMenuUnavailable: signal(false),
      restaurantIdFromUrl: jest.fn().mockReturnValue('restaurant-1'),
      cacheBite: jest.fn(),
      retryMenuLoad: jest.fn(),
      userId: signal('member-1'),
      isAuthenticated: signal(true),
    };

    TestBed.configureTestingModule({
      providers: [
        MenuDataAccessService,
        { provide: BiteTribeApiService, useValue: apiMock },
        { provide: BiteTribeStoreService, useValue: storeMock },
        { provide: DietaryFilterService, useValue: dietaryFilter },
      ],
    });

    service = TestBed.inject(MenuDataAccessService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  /**
   * Menus written before issue #1099 carry no ids, and the admin backfill only
   * reaches the collection once an operator presses it. Filling in what is
   * missing on read means the editor keys by id from the first render either
   * way, and the ids it generated are persisted by the owner's next save.
   */
  describe('menu', () => {
    /** A second service over a store whose menu is the one under test. */
    const serviceReading = (menu: unknown): MenuDataAccessService => {
      TestBed.resetTestingModule();

      TestBed.configureTestingModule({
        providers: [
          MenuDataAccessService,
          { provide: BiteTribeApiService, useValue: apiMock },
          {
            provide: BiteTribeStoreService,
            useValue: { ...storeMock, menu: signal(menu) },
          },
          { provide: DietaryFilterService, useValue: dietaryFilter },
        ],
      });

      return TestBed.inject(MenuDataAccessService);
    };

    it('gives a legacy menu an id on every category, item and variant', () => {
      const [category] =
        serviceReading({
          id: 'menu-1',
          categories: [
            {
              title: 'Pizza',
              items: [
                { name: 'Margherita', price: 12, variants: [{ name: 'L' }] },
              ],
            },
          ],
        }).menu()?.categories ?? [];

      expect(category.id).toBeTruthy();
      expect(category.items[0].id).toBeTruthy();
      expect(category.items[0].variants?.[0].id).toBeTruthy();
    });

    it('passes a menu that already has ids through untouched', () => {
      const stored = {
        id: 'menu-1',
        categories: [
          {
            id: 'category-pizza',
            title: 'Pizza',
            items: [{ id: 'item-margherita', name: 'Margherita', price: 12 }],
          },
        ],
      } as unknown as Menu;

      expect(serviceReading(stored).menu()).toBe(stored);
    });

    it('leaves an absent menu absent', () => {
      expect(serviceReading(undefined).menu()).toBeUndefined();
    });
  });

  describe('saveMenu', () => {
    /**
     * The restaurant is passed alongside the menu because the ownership-scoped
     * Firestore rules read the write's authority from it: a menu document says
     * nothing about who may write it (issue #1078).
     *
     * `restaurant` is deliberately empty here. The id comes from the route
     * parameter, and the loaded restaurant is a derived selector that is empty
     * until the restaurants have loaded — reading the id off it would fail the
     * save whenever it had not.
     */
    it('should call saveMenu on BiteTribeApiService with the restaurant from the route', async () => {
      const menu = { id: 'menu-1', categories: [] } as unknown as Menu;

      await service.saveMenu(menu);

      expect(apiMock.saveMenu).toHaveBeenCalledWith(menu, 'restaurant-1');
    });

    /**
     * The labels go through the callable once the menu is stored (issue
     * #2198), and its answer is what the editor reports.
     */
    it('sends every dish’s labels to the callable after the menu, and returns its answer', async () => {
      const menu = {
        id: 'menu-1',
        categories: [
          {
            id: 'c1',
            title: 'Mains',
            items: [{ id: 'm1', name: 'Pad Thai', dietaryLabels: ['vegan'] }],
          },
        ],
      } as unknown as Menu;
      apiMock.saveMenu.mockImplementation(async () => {
        expect(apiMock.saveMenuDietaryLabels).not.toHaveBeenCalled();
      });

      await expect(service.saveMenu(menu)).resolves.toEqual({
        status: 'saved',
        locked: [],
        pending: [],
      });
      expect(apiMock.saveMenuDietaryLabels).toHaveBeenCalledWith({
        restaurantId: 'restaurant-1',
        items: { m1: { labels: ['vegan'], options: [] } },
      });
    });

    it('sends no labels when the menu save is refused', async () => {
      apiMock.saveMenu.mockRejectedValue(new Error('permission-denied'));

      await expect(
        service.saveMenu({ id: 'menu-1', categories: [] } as unknown as Menu),
      ).rejects.toThrow('permission-denied');
      expect(apiMock.saveMenuDietaryLabels).not.toHaveBeenCalled();
    });
  });

  /** Asking for a removed dietary label back (GitHub issue #2199). */
  describe('requestDietaryLabelRestoration', () => {
    const draft = {
      menuItemId: 'm1',
      label: 'vegan' as const,
      explanation: 'New supplier',
    };

    it('sends the request for the route restaurant, without a photo', async () => {
      await expect(
        service.requestDietaryLabelRestoration(draft),
      ).resolves.toEqual({
        status: 'requested',
      });
      expect(apiMock.requestDietaryLabelRestoration).toHaveBeenCalledWith({
        restaurantId: 'restaurant-1',
        ...draft,
        withPhoto: false,
      });
      expect(apiMock.uploadDietaryEvidence).not.toHaveBeenCalled();
    });

    it('uploads the photo after the request and reports the check', async () => {
      await expect(
        service.requestDietaryLabelRestoration({
          ...draft,
          photo: 'data:image/png;base64,x',
        }),
      ).resolves.toEqual({ status: 'requested', photo: 'uploaded' });
      expect(apiMock.requestDietaryLabelRestoration).toHaveBeenCalledWith(
        expect.objectContaining({ withPhoto: true }),
      );
      expect(apiMock.uploadDietaryEvidence).toHaveBeenCalledWith(
        'r1__m1__vegan',
        'data:image/png;base64,x',
      );
    });

    it('says when the label is no longer removed, and uploads nothing', async () => {
      apiMock.requestDietaryLabelRestoration.mockResolvedValue({
        status: 'not-removed',
      });

      await expect(
        service.requestDietaryLabelRestoration({ ...draft, photo: 'data:x' }),
      ).resolves.toEqual({ status: 'not-removed' });
      expect(apiMock.uploadDietaryEvidence).not.toHaveBeenCalled();
    });
  });

  /** See GitHub issue #2214. */
  describe('confirmMenuAsOwn', () => {
    it('confirms the menu for the restaurant from the route', async () => {
      await service.confirmMenuAsOwn('menu-1');

      expect(apiMock.confirmMenuAsOwn).toHaveBeenCalledWith(
        'menu-1',
        'restaurant-1',
      );
    });
  });

  describe('retryMenuLoad', () => {
    it('should ask the store for the menu again', () => {
      service.retryMenuLoad();

      expect(storeMock.retryMenuLoad).toHaveBeenCalled();
    });
  });

  describe('prepareBiteFromMenuItem', () => {
    it('should call cacheBite from store service', () => {
      const menu = { id: 'menu-1', categories: [] } as unknown as Menu;
      service.prepareBiteFromMenuItem(menu);
      expect(storeMock.cacheBite).toHaveBeenCalledWith(menu);
    });
  });
  /**
   * The aggregates and the Bites behind them (GitHub issue #1113).
   *
   * Both are plain delegations, and the assertion worth making is that they
   * stay plain: the restaurant comes from the caller rather than off the route,
   * because the menu screen holds a restaurant it was routed to and the store's
   * url reader answers the route the reader is on - which on the table-ordering
   * screen is not the same thing.
   */
  describe('menu item Bite stats', () => {
    it("asks the api for one restaurant's aggregates", async () => {
      const stats = {
        'item-margherita': {
          id: 'item-margherita',
          restaurantId: 'restaurant-1',
          biteCount: 2,
          ratingCount: 1,
          ratingSum: 4,
          updatedAt: 0,
        },
      };
      apiMock.loadMenuItemStats.mockResolvedValue(stats);

      await expect(service.loadMenuItemStats('restaurant-1')).resolves.toBe(
        stats,
      );
      expect(apiMock.loadMenuItemStats).toHaveBeenCalledWith('restaurant-1');
    });

    it('asks the api for the Bites of one dish', async () => {
      const bites = [{ id: 'bite-1' }];
      apiMock.loadBitesForMenuItem.mockResolvedValue(bites);

      await expect(
        service.loadBitesForMenuItem('item-margherita'),
      ).resolves.toBe(bites);
      expect(apiMock.loadBitesForMenuItem).toHaveBeenCalledWith(
        'item-margherita',
      );
    });
  });

  /** The business app's Guest Bites page (GitHub issue #2216). */
  describe('guest Bites', () => {
    it('reads the Bites of the restaurant on the route', async () => {
      await service.loadBitesForRestaurant();

      expect(apiMock.loadBitesForRestaurant).toHaveBeenCalledWith(
        'restaurant-1',
      );
    });

    it('passes a link through to the api', async () => {
      await service.linkBiteToMenuItem({ biteId: 'b1', notOnMenu: true });

      expect(apiMock.linkBiteToMenuItem).toHaveBeenCalledWith({
        biteId: 'b1',
        notOnMenu: true,
      });
    });

    it("reads the unlinked Bites naming the route's vendor (issue #2346)", async () => {
      await service.listUnlinkedBitesForRestaurant();

      expect(apiMock.listUnlinkedBitesForRestaurant).toHaveBeenCalledWith(
        'restaurant-1',
      );
    });

    it("links and dismisses an earlier Bite for the route's vendor", async () => {
      await service.linkBiteToRestaurant('b1');
      await service.dismissUnlinkedBite('b2');

      expect(apiMock.linkBiteToRestaurant).toHaveBeenCalledWith({
        biteId: 'b1',
        restaurantId: 'restaurant-1',
      });
      expect(apiMock.dismissUnlinkedBite).toHaveBeenCalledWith({
        biteId: 'b2',
        restaurantId: 'restaurant-1',
      });
    });
  });

  /** Diners' votes on the dishes' dietary labels (GitHub issue #2197). */
  describe('dietary votes', () => {
    it("reads the restaurant's menu scope, live", () => {
      service.dietaryLabelTallies$('r1');

      expect(apiMock.dietaryLabelTallies$).toHaveBeenCalledWith('menu__r1');
    });

    it("reads the member's own votes in that scope", async () => {
      await expect(service.loadOwnDietaryVotes('r1')).resolves.toEqual({
        m1: {},
      });
      expect(apiMock.loadOwnDietaryVotes).toHaveBeenCalledWith(
        'menu__r1',
        'member-1',
      );
    });

    it('passes a vote through to the api', async () => {
      const request = {
        target: { type: 'menuItem', restaurantId: 'r1', menuItemId: 'm1' },
        label: 'vegan',
        vote: 'dispute',
        reason: 'animal-product',
      } as const;

      await service.voteDietaryLabel(request);

      expect(apiMock.voteDietaryLabel).toHaveBeenCalledWith(request);
    });
  });

  // GitHub issue #2200.
  describe('dietarySplit', () => {
    const menu: Menu = {
      id: 'menu-1',
      categories: [
        {
          id: 'c1',
          title: 'Mains',
          items: [
            {
              id: 'salad',
              name: 'Salad',
              description: '',
              price: 8,
              dietaryLabels: ['vegan'],
            },
            {
              id: 'pasta',
              name: 'Pasta',
              description: '',
              price: 11,
              dietaryOptions: ['vegan'],
            },
            { id: 'burger', name: 'Burger', description: '', price: 12 },
          ],
        },
      ],
    };

    const serviceOver = (): MenuDataAccessService => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          MenuDataAccessService,
          { provide: BiteTribeApiService, useValue: apiMock },
          {
            provide: BiteTribeStoreService,
            useValue: {
              ...storeMock,
              menu: signal(menu),
              restaurant: signal({ id: 'restaurant-1', dietaryStatements: [] }),
            },
          },
          { provide: DietaryFilterService, useValue: dietaryFilter },
        ],
      });

      return TestBed.inject(MenuDataAccessService);
    };

    const idsOf = (part: Menu | undefined): string[] =>
      (part?.categories ?? []).flatMap((category) =>
        category.items.map((item) => item.id),
      );

    it('is nothing without a filter in force, and reads no Bites', () => {
      const split = serviceOver();

      TestBed.tick();

      expect(split.dietarySplit()).toBeUndefined();
      expect(dietaryFilter.ensureDishReports).not.toHaveBeenCalled();
    });

    it('splits what fits as served from what can be made to fit', () => {
      dietaryFilter.active.set({ labels: ['vegan'], source: 'declared' });
      const split = serviceOver();

      TestBed.tick();

      expect(idsOf(split.dietarySplit()?.served)).toEqual(['salad']);
      expect(idsOf(split.dietarySplit()?.onRequest)).toEqual(['pasta']);
      expect(dietaryFilter.ensureDishReports).not.toHaveBeenCalled();
    });

    it("adds the dishes the restaurant's Bites report, once it reaches them", () => {
      dietaryFilter.active.set({ labels: ['vegan'], source: 'reported' });
      dietaryFilter.dishReports.mockReturnValue({ burger: ['vegan'] });
      const split = serviceOver();

      TestBed.tick();

      expect(dietaryFilter.ensureDishReports).toHaveBeenCalledWith(
        'restaurant-1',
      );
      expect(idsOf(split.dietarySplit()?.served)).toEqual(['salad', 'burger']);
    });

    it('hands the switch and the reach to the filter', () => {
      service.setDietaryFilterEnabled(false);
      service.setDietaryFilterSource('declared');

      expect(dietaryFilter.setEnabled).toHaveBeenCalledWith(false);
      expect(dietaryFilter.setSource).toHaveBeenCalledWith('declared');
    });
  });
});
