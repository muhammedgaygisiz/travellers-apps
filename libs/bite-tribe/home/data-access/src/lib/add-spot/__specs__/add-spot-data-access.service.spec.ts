import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BiteTribeApiService } from 'bite-tribe/api';
import { BiteTribeStoreService } from 'bite-tribe/store';
import type { GooglePlace, Restaurant } from 'model';
import { AddSpotDataAccessService } from '../add-spot-data-access.service';

const place: GooglePlace = {
  placeId: 'g-1',
  name: 'Khao Soi Mae Manee',
  address: 'Chang Phueak, Chiang Mai',
  position: { latitude: 18.8074, longitude: 98.9836 },
};
const known = {
  id: 'mae-manee',
  name: 'Khao Soi Mae Manee',
  position: { latitude: 18.8073, longitude: 98.9835 },
} as Restaurant;
const vendor = { ...known, id: 'cart', mobile: true } as Restaurant;

describe(AddSpotDataAccessService.name, () => {
  let api: {
    searchPlaces: ReturnType<typeof vi.fn>;
    loadRestaurantsNear: ReturnType<typeof vi.fn>;
  };
  let store: {
    position: ReturnType<typeof signal>;
    addSpotToBucketlist: ReturnType<typeof vi.fn>;
  };
  let service: AddSpotDataAccessService;

  const settle = async (): Promise<void> => {
    for (let round = 0; round < 4; round++) {
      TestBed.tick();
      await new Promise((resolve) => setTimeout(resolve));
    }
  };

  beforeEach(() => {
    api = {
      searchPlaces: vi.fn().mockResolvedValue([place]),
      loadRestaurantsNear: vi.fn().mockResolvedValue([known, vendor]),
    };
    store = {
      position: signal({ latitude: 46.95, longitude: 7.45 }),
      addSpotToBucketlist: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        AddSpotDataAccessService,
        { provide: BiteTribeApiService, useValue: api },
        { provide: BiteTribeStoreService, useValue: store },
      ],
    });
    service = TestBed.inject(AddSpotDataAccessService);
  });

  it('searches by the typed text only, never the device position', async () => {
    service.search('khao soi chiang mai');
    await settle();

    expect(api.searchPlaces).toHaveBeenCalledWith('khao soi chiang mai');
    expect(service.googlePlaces()).toEqual([place]);
  });

  it('does not search a single letter', async () => {
    service.search('k');
    await settle();

    expect(api.searchPlaces).not.toHaveBeenCalled();
    expect(service.googlePlaces()).toEqual([]);
  });

  it('reads the known restaurants around the results, without vendors', async () => {
    service.search('khao soi');
    await settle();

    expect(api.loadRestaurantsNear).toHaveBeenCalledWith(place.position, 200);
    expect(service.knownRestaurants()).toEqual([known]);
  });

  it('links a picked place to its known restaurant', async () => {
    service.search('khao soi');
    await settle();

    await service.addPlace('list-1', place);

    expect(store.addSpotToBucketlist).toHaveBeenCalledWith(
      'list-1',
      expect.objectContaining({ placeId: 'g-1', restaurantId: 'mae-manee' }),
    );
  });

  it('looks a place up around itself, and adds it unlinked when none is there', async () => {
    api.loadRestaurantsNear.mockRejectedValue(new Error('offline'));

    await service.addPlace('list-1', place);

    expect(api.loadRestaurantsNear).toHaveBeenCalledWith(place.position, 200);
    const [, spot] = store.addSpotToBucketlist.mock.calls[0];
    expect(spot).not.toHaveProperty('restaurantId');
  });

  it('adds a known restaurant as a spot, and nothing for an unknown id', async () => {
    service.search('khao soi');
    await settle();

    service.addRestaurant('list-1', 'mae-manee');
    service.addRestaurant('list-1', 'unknown');

    expect(store.addSpotToBucketlist).toHaveBeenCalledTimes(1);
    expect(store.addSpotToBucketlist).toHaveBeenCalledWith(
      'list-1',
      expect.objectContaining({ placeId: 'restaurant:mae-manee' }),
    );
  });
});
