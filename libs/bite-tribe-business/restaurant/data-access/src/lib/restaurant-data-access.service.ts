import { inject, Injectable } from '@angular/core';
import { BiteTribeStoreService } from 'bite-tribe/store';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  Address,
  DaySchedule,
  Geopoint,
  Link,
  RestaurantCategory,
  RestaurantCurrentPosition,
  RestaurantDietaryStatement,
  TableOrderingSettings,
} from 'model';
import { BiteTribeApiService } from 'bite-tribe/api';
import { awaitsMenuLink } from 'model';
import { getCurrentPosition } from 'geolocation';
import { lastValueFrom } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class RestaurantDataAccessService {
  private readonly storeService = inject(BiteTribeStoreService);
  private readonly api = inject(BiteTribeApiService);

  /** The restaurant currently being edited, from the shared store. */
  restaurant = toSignal(this.storeService.restaurant$);
  /** The device's position, for a restaurant that has none (#2226). */
  gpsPosition = toSignal(this.storeService.position$);

  /**
   * How many of the restaurant's Bites wait for a link to a dish (GitHub
   * issue #2216), for the count on the Guest Bites button.
   */
  async countBitesAwaitingMenuLink(restaurantId: string): Promise<number> {
    const bites = await this.api.loadBitesForRestaurant(restaurantId);

    return bites.filter(awaitsMenuLink).length;
  }

  /**
   * How many unlinked Bites name a mobile vendor (GitHub issue #2479), for the
   * count on the Guest Bites button: the list Guest Bites shows, at most 100.
   */
  async countUnlinkedBitesNaming(restaurantId: string): Promise<number> {
    const bites = await this.api.listUnlinkedBitesForRestaurant(restaurantId);

    return bites.length;
  }

  /**
   * Whether the restaurant's menu was built from guests' Bites and not yet
   * confirmed, which only the menu records (GitHub issue #2302). `menuId`
   * may be stored as a path; the last segment is the id.
   */
  async isMenuBuiltFromBites(menuId: string): Promise<boolean> {
    const id = menuId.split('/').filter(Boolean).pop();

    if (!id) {
      return false;
    }

    return !!(await this.api.loadMenu(id))?.derivedFromBites;
  }

  createMenuForRestaurant(restaurantId: string): Promise<string> {
    return this.api.createMenuForRestaurant(restaurantId);
  }

  async submitSocialMediaLinks(
    restaurantId: string,
    links: Link[],
  ): Promise<void> {
    await this.api.saveSocialMediaLinksForRestaurant(restaurantId, links);
  }

  async submitDescription(
    restaurantId: string,
    description: string,
  ): Promise<void> {
    await this.api.saveDescriptionForRestaurant(restaurantId, description);
  }

  async submitOpeningHours(
    restaurantId: string,
    openingHours: DaySchedule[],
  ): Promise<void> {
    await this.api.saveOpeningHoursForRestaurant(restaurantId, openingHours);
  }

  async submitTableOrderingSettings(
    restaurantId: string,
    tableOrdering: TableOrderingSettings,
  ): Promise<void> {
    await this.api.saveTableOrderingForRestaurant(restaurantId, tableOrdering);
  }

  async submitGenderNeutralRestroom(
    restaurantId: string,
    genderNeutralRestroom: boolean | undefined,
  ): Promise<void> {
    await this.api.saveGenderNeutralRestroomForRestaurant(
      restaurantId,
      genderNeutralRestroom,
    );
  }

  async submitCategories(
    restaurantId: string,
    categories: RestaurantCategory[],
    mobile: boolean,
  ): Promise<void> {
    await this.api.saveCategoriesForRestaurant(
      restaurantId,
      categories,
      mobile,
    );
  }

  async submitDietaryStatements(
    restaurantId: string,
    statements: RestaurantDietaryStatement[],
    crossContaminationNote: string,
  ): Promise<void> {
    await this.api.saveDietaryStatementsForRestaurant(
      restaurantId,
      statements,
      crossContaminationNote,
    );
  }

  async submitAddress(restaurantId: string, address: Address): Promise<void> {
    await this.api.saveAddressForRestaurant(restaurantId, address);
  }

  async submitPosition(
    restaurantId: string,
    position: Geopoint,
  ): Promise<void> {
    await this.api.savePositionForRestaurant(restaurantId, position);
  }

  /**
   * A mobile vendor's current position (GitHub issue #2342), replacing any
   * earlier one; `undefined` clears it.
   */
  async submitCurrentPosition(
    restaurantId: string,
    currentPosition: RestaurantCurrentPosition | undefined,
  ): Promise<void> {
    await this.api.saveCurrentPositionForRestaurant(
      restaurantId,
      currentPosition,
    );
  }

  /**
   * The device's position, read fresh when the owner asks for it (GitHub
   * issue #2342) rather than the one the store last kept: a truck that moved
   * since the page opened must not be placed where it was. Rejects when the
   * browser refuses or has no fix.
   */
  async locateDevice(): Promise<Geopoint> {
    const { coords } = await lastValueFrom(getCurrentPosition());

    return { latitude: coords.latitude, longitude: coords.longitude };
  }
}
