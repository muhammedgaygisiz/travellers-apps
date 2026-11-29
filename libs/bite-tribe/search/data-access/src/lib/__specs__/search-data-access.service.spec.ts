import { TestBed } from '@angular/core/testing';
import { FirebaseFunctions } from '@capacitor-firebase/functions';
import { SearchDataAccessService } from '../search-data-access.service';
import { BiteTribeStoreService, DietaryFilterService } from 'bite-tribe/store';
import { signal } from '@angular/core';
import type { ActiveDietaryFilter, RestaurantDietaryEvidence } from 'model';
import { BehaviorSubject } from 'rxjs';

jest.mock('@capacitor-firebase/functions', () => ({
  FirebaseFunctions: {
    callByName: jest.fn(),
  },
}));

const blockedUserIds$ = new BehaviorSubject<string[]>([]);

const dietaryFilter = {
  labels: signal([]),
  settings: signal({ enabled: true, source: 'reported' }),
  active: signal<ActiveDietaryFilter | undefined>(undefined),
  restaurants: signal<Record<string, RestaurantDietaryEvidence>>({}),
  watch: jest.fn(),
  setEnabled: jest.fn(),
  setSource: jest.fn(),
};

describe(SearchDataAccessService.name, () => {
  beforeEach(() => {
    jest.clearAllMocks();
    blockedUserIds$.next([]);
    dietaryFilter.active.set(undefined);
    dietaryFilter.restaurants.set({});
    jest.mocked(FirebaseFunctions.callByName).mockResolvedValue({ data: [] });
  });

  const createService = (): SearchDataAccessService => {
    TestBed.configureTestingModule({
      providers: [
        SearchDataAccessService,
        { provide: BiteTribeStoreService, useValue: { blockedUserIds$ } },
        { provide: DietaryFilterService, useValue: dietaryFilter },
      ],
    });

    return TestBed.inject(SearchDataAccessService);
  };

  it('should not call a Firebase function for short search text', async () => {
    const service = createService();
    const result = await service.resultsLoader({
      params: { searchText: 'a', category: 'user' },
    } as never);

    expect(FirebaseFunctions.callByName).not.toHaveBeenCalled();
    expect(result).toEqual([]);
  });

  it('should return mapped user results from the Firebase function', async () => {
    const service = createService();
    const users = [
      {
        userId: '1',
        displayName: 'Daniel Langone',
        email: 'daniel@example.com',
        photoUrl: '',
      },
    ];
    jest
      .mocked(FirebaseFunctions.callByName)
      .mockResolvedValue({ data: users });

    const result = await service.resultsLoader({
      params: { searchText: 'Langone', category: 'user' },
    } as never);

    expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
      name: 'searchUsers',
      data: {
        searchText: 'Langone',
      },
    });
    expect(result).toEqual([{ category: 'user', value: users[0] }]);
  });

  it('should return mapped bite results from the Firebase function', async () => {
    const service = createService();
    const bites = [
      {
        id: 'bite-1',
        name: 'Butter Chicken',
        place: 'Tandoori House',
        position: { latitude: 46.948, longitude: 7.447 },
      },
    ];
    jest
      .mocked(FirebaseFunctions.callByName)
      .mockResolvedValue({ data: bites });

    const result = await service.resultsLoader({
      params: { searchText: 'chicken', category: 'bite' },
    } as never);

    expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
      name: 'searchBites',
      data: {
        searchText: 'chicken',
      },
    });
    expect(result).toEqual([{ category: 'bite', value: bites[0] }]);
  });

  it('should return mapped country results from the searchBitesByCountry function', async () => {
    const service = createService();
    const bites = [
      {
        id: 'bite-3',
        name: 'Fondue',
        place: 'Bern',
      },
    ];
    jest
      .mocked(FirebaseFunctions.callByName)
      .mockResolvedValue({ data: bites });

    const result = await service.resultsLoader({
      params: { searchText: '', category: 'country', countryCode: 'CH' },
    } as never);

    expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
      name: 'searchBitesByCountry',
      data: {
        countryCode: 'CH',
      },
    });
    expect(result).toEqual([{ category: 'country', value: bites[0] }]);
  });

  it('should not call a Firebase function before a country is picked', async () => {
    const service = createService();

    const result = await service.resultsLoader({
      params: { searchText: '', category: 'country', countryCode: '' },
    } as never);

    expect(FirebaseFunctions.callByName).not.toHaveBeenCalled();
    expect(result).toEqual([]);
  });

  it('should return empty results when the country function fails', async () => {
    const service = createService();
    jest
      .mocked(FirebaseFunctions.callByName)
      .mockRejectedValue(new Error('Function not found'));

    const result = await service.resultsLoader({
      params: { searchText: '', category: 'country', countryCode: 'CH' },
    } as never);

    expect(result).toEqual([]);
  });

  it('should return empty results when a Firebase function fails', async () => {
    const service = createService();
    jest
      .mocked(FirebaseFunctions.callByName)
      .mockRejectedValue(new Error('Function not found'));

    const result = await service.resultsLoader({
      params: { searchText: 'chicken', category: 'bite' },
    } as never);

    expect(FirebaseFunctions.callByName).toHaveBeenCalledWith({
      name: 'searchBites',
      data: {
        searchText: 'chicken',
      },
    });
    expect(result).toEqual([]);
  });

  // GitHub issue #1609.
  it('drops results by an account blocked while they were on screen', async () => {
    jest.mocked(FirebaseFunctions.callByName).mockResolvedValue({
      data: [
        { id: 'kept', name: 'Pizza', place: 'Here', userId: 'someone' },
        { id: 'blocked', name: 'Pizza', place: 'There', userId: 'blocked' },
        { id: 'anonymous', name: 'Pizza', place: 'Nowhere' },
      ],
    });
    const service = createService();

    service.searchCategory.set('bite');
    service.searchText.set('pizza');
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve));

    expect(service.visibleResults()).toHaveLength(3);

    blockedUserIds$.next(['blocked']);

    expect(service.visibleResults().map((result) => result.value.id)).toEqual([
      'kept',
      'anonymous',
    ]);
  });

  // GitHub issue #2200.
  describe('the dietary filter', () => {
    const loadResults = async (): Promise<SearchDataAccessService> => {
      jest.mocked(FirebaseFunctions.callByName).mockImplementation(
        async ({ name }) =>
          ({
            data:
              name === 'searchUsers'
                ? [{ userId: 'u1', displayName: 'Vegan Vera' }]
                : [
                    {
                      id: 'declared',
                      name: 'Curry',
                      place: 'Here',
                      restaurantId: 'r1',
                      menuItemId: 'curry',
                    },
                    {
                      id: 'creator',
                      name: 'Salad',
                      place: 'There',
                      dietaryLabels: ['vegan'],
                    },
                    { id: 'neither', name: 'Steak', place: 'Grill' },
                  ],
          }) as never,
      );
      const service = createService();

      service.searchCategory.set('bite');
      service.searchText.set('food');
      TestBed.tick();
      await new Promise((resolve) => setTimeout(resolve));

      return service;
    };

    it('reads the restaurants behind the Bites among the results', async () => {
      const service = await loadResults();

      expect(dietaryFilter.watch).toHaveBeenCalledTimes(1);
      const watched = dietaryFilter.watch.mock.calls[0][0];
      expect(watched().map((bite: { id: string }) => bite.id)).toEqual([
        'declared',
        'creator',
        'neither',
      ]);
      expect(service.visibleResults()).toHaveLength(3);
    });

    it('keeps only the Bites that fit while a filter is in force', async () => {
      const service = await loadResults();

      dietaryFilter.restaurants.set({
        r1: {
          statementLabels: [],
          menu: {
            id: 'm1',
            categories: [
              {
                id: 'c1',
                title: 'Mains',
                items: [
                  {
                    id: 'curry',
                    name: 'Curry',
                    description: '',
                    price: 9,
                    dietaryLabels: ['vegan'],
                  },
                ],
              },
            ],
          },
        },
      });
      dietaryFilter.active.set({ labels: ['vegan'], source: 'reported' });

      expect(service.visibleResults().map((result) => result.value.id)).toEqual(
        ['declared', 'creator'],
      );

      dietaryFilter.active.set({ labels: ['vegan'], source: 'declared' });

      expect(service.visibleResults().map((result) => result.value.id)).toEqual(
        ['declared'],
      );
    });

    it('never filters people', async () => {
      jest.mocked(FirebaseFunctions.callByName).mockResolvedValue({
        data: [{ userId: 'u1', displayName: 'Vera' }],
      });
      const service = createService();

      dietaryFilter.active.set({ labels: ['vegan'], source: 'declared' });
      service.searchCategory.set('user');
      service.searchText.set('vera');
      TestBed.tick();
      await new Promise((resolve) => setTimeout(resolve));

      expect(service.visibleResults()).toHaveLength(1);
    });

    it('hands the switch and the reach to the filter', () => {
      const service = createService();

      service.setDietaryFilterEnabled(false);
      service.setDietaryFilterSource('declared');

      expect(dietaryFilter.setEnabled).toHaveBeenCalledWith(false);
      expect(dietaryFilter.setSource).toHaveBeenCalledWith('declared');
    });
  });
});
