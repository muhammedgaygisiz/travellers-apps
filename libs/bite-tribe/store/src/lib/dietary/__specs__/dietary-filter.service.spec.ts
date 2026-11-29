import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { BiteTribeApiService } from 'bite-tribe/api';
import type { Bite, Menu, Restaurant } from 'model';
import { dietaryChoices } from '../../app/selectors';
import { FilteringAndSortingActions } from '../../filtering-and-sorting/actions';
import {
  activeDietaryFilter,
  dietaryFilterSettings,
} from '../../filtering-and-sorting/selectors';
import { DietaryFilterService } from '../dietary-filter.service';

const flush = (): Promise<void> => new Promise((done) => setTimeout(done));

const menu: Menu = {
  id: 'menu-1',
  categories: [
    {
      id: 'c1',
      title: 'Mains',
      items: [
        {
          id: 'curry',
          name: 'Curry',
          description: '',
          price: 10,
          dietaryLabels: ['vegan'],
        },
      ],
    },
  ],
};

describe(DietaryFilterService.name, () => {
  let store: MockStore;
  const api = {
    loadRestaurant: jest.fn(),
    loadMenu: jest.fn(),
    loadBitesForRestaurant: jest.fn(),
  };

  const setup = (): DietaryFilterService => {
    TestBed.configureTestingModule({
      providers: [
        provideMockStore(),
        { provide: BiteTribeApiService, useValue: api },
      ],
    });
    store = TestBed.inject(MockStore);
    store.overrideSelector(dietaryChoices, ['vegan', 'avoids-pork']);
    store.overrideSelector(dietaryFilterSettings, {
      enabled: true,
      source: 'declared',
    });
    store.overrideSelector(activeDietaryFilter, {
      labels: ['vegan'],
      source: 'declared',
    });
    store.refreshState();

    return TestBed.inject(DietaryFilterService);
  };

  beforeEach(() => {
    jest.clearAllMocks();
    api.loadRestaurant.mockResolvedValue({
      id: 'r1',
      menuId: 'menus/menu-1',
      dietaryStatements: ['fully-halal'],
    } as Restaurant);
    api.loadMenu.mockResolvedValue(menu);
    api.loadBitesForRestaurant.mockResolvedValue([]);
  });

  it('asks for the labels among the choices, not the avoidances', () => {
    expect(setup().labels()).toEqual(['vegan']);
  });

  it('saves the switch and the reach beside the other filters', () => {
    const service = setup();
    const dispatch = jest.spyOn(store, 'dispatch');

    service.setEnabled(false);
    service.setSource('reported');

    expect(dispatch).toHaveBeenNthCalledWith(
      1,
      FilteringAndSortingActions.setDietaryFilter({
        settings: { enabled: false, source: 'declared' },
      }),
    );
    expect(dispatch).toHaveBeenNthCalledWith(
      2,
      FilteringAndSortingActions.setDietaryFilter({
        settings: { enabled: true, source: 'reported' },
      }),
    );
  });

  it('reads each restaurant and its menu once', async () => {
    const service = setup();

    service.ensureRestaurants(['r1', 'r1']);
    service.ensureRestaurants(['r1']);
    await flush();

    expect(api.loadRestaurant).toHaveBeenCalledTimes(1);
    expect(api.loadMenu).toHaveBeenCalledWith('menu-1');
    expect(service.restaurant('r1')).toEqual({
      statementLabels: ['halal'],
      menu,
    });
  });

  it('declares nothing for a restaurant whose read failed', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    api.loadRestaurant.mockRejectedValue(new Error('offline'));
    const service = setup();

    service.ensureRestaurants(['r1']);
    await flush();

    expect(service.restaurant('r1')).toEqual({ statementLabels: [] });
    expect(service.restaurant(undefined)).toEqual({ statementLabels: [] });
  });

  it('filters a list, reading the restaurants behind it', async () => {
    const service = setup();
    const bites = signal([
      { id: 'a', restaurantId: 'r1', menuItemId: 'curry' },
      { id: 'b', dietaryLabels: ['vegan'] },
    ] as Bite[]);
    const filtered = TestBed.runInInjectionContext(() =>
      service.filtered(bites),
    );

    expect(filtered()).toEqual([]);

    TestBed.tick();
    await flush();

    expect(api.loadRestaurant).toHaveBeenCalledWith('r1');
    expect(filtered().map((bite) => bite.id)).toEqual(['a']);
  });

  it('reads no restaurant without a filter in force', async () => {
    const service = setup();
    store.overrideSelector(activeDietaryFilter, undefined);
    store.refreshState();
    const bites = signal([{ id: 'a', restaurantId: 'r1' }] as Bite[]);
    const filtered = TestBed.runInInjectionContext(() =>
      service.filtered(bites),
    );

    TestBed.tick();
    await flush();

    expect(api.loadRestaurant).not.toHaveBeenCalled();
    expect(filtered()).toEqual(bites());
  });

  it("gathers what the Bites of a restaurant's dishes claim, once", async () => {
    api.loadBitesForRestaurant.mockResolvedValue([
      { id: 'a', menuItemId: 'curry', dietaryLabels: ['vegan'] },
    ] as Bite[]);
    const service = setup();

    service.ensureDishReports('r1');
    service.ensureDishReports('r1');
    await flush();

    expect(api.loadBitesForRestaurant).toHaveBeenCalledTimes(1);
    expect(service.dishReports('r1')).toEqual({ curry: ['vegan'] });
    expect(service.dishReports('r2')).toEqual({});
  });

  it('reports nothing for a restaurant whose Bites could not be read', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    api.loadBitesForRestaurant.mockRejectedValue(new Error('offline'));
    const service = setup();

    service.ensureDishReports('r1');
    await flush();

    expect(service.dishReports('r1')).toEqual({});
  });
});
