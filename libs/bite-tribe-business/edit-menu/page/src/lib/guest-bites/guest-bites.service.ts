import { inject, Injectable, signal } from '@angular/core';
import { MenuDataAccessService } from 'bite-tribe/menu-data-access';
import type { Bite, UnlinkedBite } from 'model';
import { ToastService } from 'toast';
import type { GuestBiteLink } from './guest-bites-page.component';
import {
  guestBiteLinkFailure,
  linkedDishName,
  vendorBiteFailure,
  type GuestBiteLinkFailure,
  type VendorBiteFailure,
} from './guest-bites';

/**
 * What each refusal says, and whether the Bite leaves the list
 * (GitHub issue #2262). A Bite that can never be linked from here leaves it,
 * so the owner is not left retrying a write that cannot succeed.
 */
const LINK_FAILURES: Readonly<
  Record<GuestBiteLinkFailure, { messageKey: string; dropBite: boolean }>
> = {
  'already-linked': {
    messageKey: 'guest-bites-already-linked',
    dropBite: true,
  },
  'dish-gone': { messageKey: 'guest-bites-dish-gone', dropBite: false },
  'not-assigned': { messageKey: 'guest-bites-not-assigned', dropBite: false },
  'bite-gone': { messageKey: 'guest-bites-bite-gone', dropBite: true },
  unknown: {
    messageKey: 'something-went-wrong-please-try-again',
    dropBite: false,
  },
};

/**
 * What each refusal of a vendor link or dismissal says, and whether the Bite
 * leaves the "Bites naming <vendor>" list (GitHub issue #2346).
 */
const VENDOR_FAILURES: Readonly<
  Record<VendorBiteFailure, { messageKey: string; dropBite: boolean }>
> = {
  'already-linked': {
    messageKey: 'guest-bites-vendor-already-linked',
    dropBite: true,
  },
  'not-mobile': {
    messageKey: 'guest-bites-vendor-not-mobile',
    dropBite: false,
  },
  'not-assigned': { messageKey: 'guest-bites-not-assigned', dropBite: false },
  'bite-gone': { messageKey: 'guest-bites-bite-gone', dropBite: true },
  unknown: {
    messageKey: 'something-went-wrong-please-try-again',
    dropBite: false,
  },
};

const newestFirst = (left: Bite, right: Bite): number =>
  (right.createdAtTimestamp ?? 0) - (left.createdAtTimestamp ?? 0);

/**
 * The Guest Bites page's reads and writes (GitHub issue #2216).
 *
 * The Bites are read once when the page opens, and a Bite the owner links or
 * dismisses is taken out of the list once the backend has accepted it. A
 * refused write says why (#2262): a Bite that can never be linked from here
 * leaves the list, and one that can stays where it was.
 */
@Injectable({ providedIn: 'root' })
export class GuestBitesService {
  private readonly dataAccess = inject(MenuDataAccessService);
  private readonly toast = inject(ToastService);

  restaurant = this.dataAccess.restaurant;
  menu = this.dataAccess.menu;

  /** `undefined` until the first read lands. */
  readonly bites = signal<Bite[] | undefined>(undefined);

  /**
   * The unlinked Bites naming the restaurant, read only for a mobile vendor
   * (GitHub issue #2346). `undefined` until that read lands.
   */
  readonly vendorBites = signal<UnlinkedBite[] | undefined>(undefined);

  /** The restaurant {@link vendorBites} was read for, so it is read once. */
  private vendorBitesReadFor: string | undefined;

  async load(): Promise<void> {
    this.bites.set(undefined);
    this.vendorBites.set(undefined);
    this.vendorBitesReadFor = undefined;

    try {
      this.bites.set(await this.dataAccess.loadBitesForRestaurant());
    } catch {
      this.bites.set([]);
      await this.failed();
    }
  }

  /**
   * Reads the unlinked Bites naming the vendor, once per restaurant. The page
   * calls it when the restaurant it holds turns out to be mobile.
   */
  async loadVendorBites(restaurantId: string): Promise<void> {
    if (!restaurantId || this.vendorBitesReadFor === restaurantId) {
      return;
    }

    this.vendorBitesReadFor = restaurantId;
    this.vendorBites.set(undefined);

    try {
      this.vendorBites.set(
        await this.dataAccess.listUnlinkedBitesForRestaurant(),
      );
    } catch {
      this.vendorBites.set([]);
      await this.failed();
    }
  }

  /**
   * Links an earlier Bite to the vendor. Once linked it counts for the vendor
   * and moves down into the Bites waiting for a dish.
   */
  async linkToVendor(bite: UnlinkedBite): Promise<void> {
    const vendor = this.restaurant()?.name ?? '';

    await this.writeVendor(
      bite.id,
      () => this.dataAccess.linkBiteToRestaurant(bite.id),
      { messageKey: 'guest-bites-vendor-linked', params: { vendor } },
      (restaurantId) =>
        this.bites.update((bites) =>
          [...(bites ?? []), { ...bite, restaurantId } as Bite].sort(
            newestFirst,
          ),
        ),
    );
  }

  /** Says an earlier Bite is not the vendor's; it leaves the list for good. */
  async dismissForVendor(biteId: string): Promise<void> {
    await this.writeVendor(
      biteId,
      () => this.dataAccess.dismissUnlinkedBite(biteId),
      { messageKey: 'guest-bites-vendor-dismissed' },
    );
  }

  async link(link: GuestBiteLink): Promise<void> {
    // Named before the write, from the menu the owner chose from: the toast
    // confirms what they picked (#2263).
    const dish = linkedDishName(this.menu(), link.menuItemId, link.variantId);

    await this.write(
      link.biteId,
      () => this.dataAccess.linkBiteToMenuItem(link),
      dish
        ? { messageKey: 'guest-bites-linked', params: { dish } }
        : { messageKey: 'guest-bites-linked-unnamed' },
    );
  }

  async dismiss(biteId: string): Promise<void> {
    await this.write(
      biteId,
      () => this.dataAccess.linkBiteToMenuItem({ biteId, notOnMenu: true }),
      { messageKey: 'guest-bites-marked-not-on-menu' },
    );
  }

  private async write(
    biteId: string,
    call: () => Promise<unknown>,
    success: { messageKey: string; params?: Record<string, unknown> },
  ): Promise<void> {
    try {
      await call();
    } catch (error) {
      const failure = LINK_FAILURES[guestBiteLinkFailure(error)];

      if (failure.dropBite) {
        this.drop(biteId);
      }

      await this.toast.present({
        messageKey: failure.messageKey,
        outcome: 'failure',
      });

      return;
    }

    this.drop(biteId);

    await this.toast.present({ ...success, outcome: 'success' });
  }

  private async writeVendor(
    biteId: string,
    call: () => Promise<{ restaurantId: string }>,
    success: { messageKey: string; params?: Record<string, unknown> },
    accepted?: (restaurantId: string) => void,
  ): Promise<void> {
    let restaurantId: string;

    try {
      ({ restaurantId } = await call());
    } catch (error) {
      const failure = VENDOR_FAILURES[vendorBiteFailure(error)];

      if (failure.dropBite) {
        this.dropVendorBite(biteId);
      }

      await this.toast.present({
        messageKey: failure.messageKey,
        outcome: 'failure',
      });

      return;
    }

    this.dropVendorBite(biteId);
    accepted?.(restaurantId);

    await this.toast.present({ ...success, outcome: 'success' });
  }

  private dropVendorBite(biteId: string): void {
    this.vendorBites.update((bites) =>
      bites?.filter(({ id }) => id !== biteId),
    );
  }

  private drop(biteId: string): void {
    this.bites.update((bites) => bites?.filter(({ id }) => id !== biteId));
  }

  private failed(): Promise<void> {
    return this.toast.present({
      messageKey: 'something-went-wrong-please-try-again',
      outcome: 'failure',
    });
  }
}
