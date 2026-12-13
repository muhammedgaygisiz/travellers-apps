import { signal } from '@angular/core';
jest.mock('bite-tribe/store', () => ({
  BiteTribeStoreService: jest.fn(),
}));
jest.mock('bite-tribe/api', () => ({
  BiteTribeApiService: jest.fn(),
}));
jest.mock('geolocation', () => ({
  getCurrentPosition: jest.fn(),
}));

import { TestBed } from '@angular/core/testing';
import { BiteTribeApiService } from 'bite-tribe/api';
import { BiteTribeStoreService } from 'bite-tribe/store';
import { RestaurantDataAccessService } from '../restaurant-data-access.service';
import { of, throwError } from 'rxjs';
import { getCurrentPosition } from 'geolocation';

describe('RestaurantDataAccessService', () => {
  let service: RestaurantDataAccessService;
  let storeServiceMock: jest.Mocked<BiteTribeStoreService>;
  let apiMock: jest.Mocked<BiteTribeApiService>;

  beforeEach(() => {
    jest.clearAllMocks();

    storeServiceMock = {
      restaurant: signal(undefined),
      position: signal(undefined),
    } as unknown as jest.Mocked<BiteTribeStoreService>;
    apiMock = {
      createMenuForRestaurant: jest.fn().mockResolvedValue('menu-1'),
      listUnlinkedBitesForRestaurant: jest
        .fn()
        .mockResolvedValue([{ id: 'b1' }, { id: 'b2' }]),
      loadBitesForRestaurant: jest
        .fn()
        .mockResolvedValue([
          { id: 'open' },
          { id: 'linked', menuItemId: 'm1' },
          { id: 'dismissed', menuLinkDismissed: true },
        ]),
      saveSocialMediaLinksForRestaurant: jest.fn().mockResolvedValue(undefined),
      saveDescriptionForRestaurant: jest.fn().mockResolvedValue(undefined),
      saveOpeningHoursForRestaurant: jest.fn().mockResolvedValue(undefined),
      saveGenderNeutralRestroomForRestaurant: jest
        .fn()
        .mockResolvedValue(undefined),
      saveCategoriesForRestaurant: jest.fn().mockResolvedValue(undefined),
      saveDietaryStatementsForRestaurant: jest
        .fn()
        .mockResolvedValue(undefined),
      saveAddressForRestaurant: jest.fn().mockResolvedValue(undefined),
      savePositionForRestaurant: jest.fn().mockResolvedValue(undefined),
      saveCurrentPositionForRestaurant: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<BiteTribeApiService>;

    TestBed.configureTestingModule({
      providers: [
        RestaurantDataAccessService,
        { provide: BiteTribeStoreService, useValue: storeServiceMock },
        { provide: BiteTribeApiService, useValue: apiMock },
      ],
    });

    service = TestBed.inject(RestaurantDataAccessService);
  });

  describe('restaurant edits', () => {
    it('creates a menu for a restaurant through the API', async () => {
      await expect(service.createMenuForRestaurant('rest-1')).resolves.toBe(
        'menu-1',
      );

      expect(apiMock.createMenuForRestaurant).toHaveBeenCalledWith('rest-1');
    });

    it('saves social media links through the API', async () => {
      const links = [{ network: 'facebook', url: 'https://fb.com' }];

      await service.submitSocialMediaLinks('rest-1', links);

      expect(apiMock.saveSocialMediaLinksForRestaurant).toHaveBeenCalledWith(
        'rest-1',
        links,
      );
    });

    it('saves the description through the API', async () => {
      await service.submitDescription('rest-1', 'A great place');

      expect(apiMock.saveDescriptionForRestaurant).toHaveBeenCalledWith(
        'rest-1',
        'A great place',
      );
    });

    it('saves opening hours through the API', async () => {
      const openingHours = [
        {
          day: 'monday' as const,
          isOpen: true,
          timeRanges: [{ from: '09:00', to: '17:00' }],
        },
      ];

      await service.submitOpeningHours('rest-1', openingHours);

      expect(apiMock.saveOpeningHoursForRestaurant).toHaveBeenCalledWith(
        'rest-1',
        openingHours,
      );
    });

    it.each([true, false, undefined])(
      'saves the gender-neutral restroom as %s through the API',
      async (genderNeutralRestroom) => {
        await service.submitGenderNeutralRestroom(
          'rest-1',
          genderNeutralRestroom,
        );

        expect(
          apiMock.saveGenderNeutralRestroomForRestaurant,
        ).toHaveBeenCalledWith('rest-1', genderNeutralRestroom);
      },
    );

    it('saves the categories through the API', async () => {
      await service.submitCategories('rest-1', ['pub'], true);

      expect(apiMock.saveCategoriesForRestaurant).toHaveBeenCalledWith(
        'rest-1',
        ['pub'],
        true,
      );
    });

    it('saves the dietary statements through the API', async () => {
      await service.submitDietaryStatements('rest-1', ['fully-halal'], 'Note');

      expect(apiMock.saveDietaryStatementsForRestaurant).toHaveBeenCalledWith(
        'rest-1',
        ['fully-halal'],
        'Note',
      );
    });

    it('saves the address through the API', async () => {
      const address = {
        street: '123 Main St',
        postcode: '12345',
        city: 'Berlin',
        country: 'Germany',
      };

      await service.submitAddress('rest-1', address);

      expect(apiMock.saveAddressForRestaurant).toHaveBeenCalledWith(
        'rest-1',
        address,
      );
    });

    it('saves the position through the API', async () => {
      const position = { latitude: 52.52, longitude: 13.405 };

      await service.submitPosition('rest-1', position);

      expect(apiMock.savePositionForRestaurant).toHaveBeenCalledWith(
        'rest-1',
        position,
      );
    });
  });

  /** A mobile vendor's position right now (GitHub issue #2342). */
  describe('current position', () => {
    it('saves and clears it through the API', async () => {
      const currentPosition = {
        latitude: 47.37,
        longitude: 8.54,
        mode: 'manual' as const,
        setAtTimestamp: 1,
        staleAtTimestamp: 2,
      };

      await service.submitCurrentPosition('rest-1', currentPosition);
      await service.submitCurrentPosition('rest-1', undefined);

      expect(apiMock.saveCurrentPositionForRestaurant).toHaveBeenNthCalledWith(
        1,
        'rest-1',
        currentPosition,
      );
      expect(apiMock.saveCurrentPositionForRestaurant).toHaveBeenNthCalledWith(
        2,
        'rest-1',
        undefined,
      );
    });

    it('reads the device position fresh', async () => {
      jest.mocked(getCurrentPosition).mockReturnValue(
        of({
          coords: { latitude: 10.77, longitude: 106.7 },
        } as never),
      );

      await expect(service.locateDevice()).resolves.toEqual({
        latitude: 10.77,
        longitude: 106.7,
      });
    });

    it('rejects when the browser cannot say where it is', async () => {
      jest
        .mocked(getCurrentPosition)
        .mockReturnValue(throwError(() => new Error('denied')));

      await expect(service.locateDevice()).rejects.toThrow('denied');
    });
  });

  /** The count on the Guest Bites button (GitHub issue #2216). */
  it('counts the Bites still waiting for a link to a dish', async () => {
    await expect(service.countBitesAwaitingMenuLink('rest-1')).resolves.toBe(1);
    expect(apiMock.loadBitesForRestaurant).toHaveBeenCalledWith('rest-1');
  });

  /** The count on a mobile vendor's Guest Bites button (GitHub issue #2479). */
  it('counts the unlinked Bites naming a mobile vendor', async () => {
    await expect(service.countUnlinkedBitesNaming('truck-1')).resolves.toBe(2);
    expect(apiMock.listUnlinkedBitesForRestaurant).toHaveBeenCalledWith(
      'truck-1',
    );
  });
});
