import { computed, inject, Injectable, resource, signal } from '@angular/core';
import {
  RestaurantDataAccessService,
  RestaurantImageUploadService,
} from 'bite-tribe-business/restaurant-data-access';
import {
  Address,
  currentPositionAt,
  DaySchedule,
  Geopoint,
  Link,
  RestaurantCategory,
  RestaurantDietaryStatement,
  RestaurantSection,
  TableOrderingSettings,
} from 'model';
import { LoadingController, NavController } from '@ionic/angular/standalone';
import { TranslocoService } from '@jsverse/transloco';
import { ToastService } from 'toast';
import { isContentRefused, TABLE_ORDERING_AVAILABLE } from 'utils';

/**
 * The sections of the restaurant page that save from a form. The photo has an
 * upload flow of its own, and the menu code saves nothing.
 */
type SavedSection = Exclude<RestaurantSection, 'photo' | 'menu-code'>;

/**
 * What each section says when a save lands or is refused (GitHub issue #2263).
 *
 * One pattern for the whole page: "<the section's label> saved", and on a
 * refusal the section's name with the reassurance that the edit is still on
 * screen - which it is, because a refused write leaves the form as it was.
 * Written out per section rather than built from the label, because English
 * agrees the verb with it: "Links weren't saved", "Address wasn't saved".
 *
 * A table typed by the section, so a section the page gains without copy is a
 * compile error here rather than a toast that shows its own key.
 */
export const SECTION_TOASTS: Readonly<
  Record<SavedSection, { saved: string; notSaved: string }>
> = {
  categories: {
    saved: 'restaurant-section-categories-saved',
    notSaved: 'restaurant-section-categories-not-saved',
  },
  about: {
    saved: 'restaurant-section-about-saved',
    notSaved: 'restaurant-section-about-not-saved',
  },
  links: {
    saved: 'restaurant-section-links-saved',
    notSaved: 'restaurant-section-links-not-saved',
  },
  address: {
    saved: 'restaurant-section-address-saved',
    notSaved: 'restaurant-section-address-not-saved',
  },
  position: {
    saved: 'restaurant-section-position-saved',
    notSaved: 'restaurant-section-position-not-saved',
  },
  'current-location': {
    saved: 'restaurant-section-current-location-saved',
    notSaved: 'restaurant-section-current-location-not-saved',
  },
  'opening-hours': {
    saved: 'restaurant-section-opening-hours-saved',
    notSaved: 'restaurant-section-opening-hours-not-saved',
  },
  facilities: {
    saved: 'restaurant-section-facilities-saved',
    notSaved: 'restaurant-section-facilities-not-saved',
  },
  dietary: {
    saved: 'restaurant-section-dietary-saved',
    notSaved: 'restaurant-section-dietary-not-saved',
  },
  'table-ordering': {
    saved: 'restaurant-section-table-ordering-saved',
    notSaved: 'restaurant-section-table-ordering-not-saved',
  },
};

@Injectable({ providedIn: 'root' })
export class EditRestaurantService {
  private readonly dataAccess = inject(RestaurantDataAccessService);
  private readonly navController = inject(NavController);
  private readonly toast = inject(ToastService);
  private readonly photoUpload = inject(RestaurantImageUploadService);
  private readonly loadingController = inject(LoadingController);
  private readonly transloco = inject(TranslocoService);

  /** A section save is under way; a second one is not started (#2225). */
  private saving = false;

  restaurant = this.dataAccess.restaurant;
  gpsPosition = this.dataAccess.gpsPosition;
  /**
   * Where the browser says the owner is, read when they ask for it on the
   * current location (GitHub issue #2342). The page moves its pin there.
   * Cleared on every navigation, so a section opened later starts from what
   * is stored rather than from an old reading.
   */
  readonly locatedPosition = signal<Geopoint | undefined>(undefined);

  /** Ordering at the table is offered, or shown as "Coming soon" (#2307). */
  readonly tableOrderingAvailable = inject(TABLE_ORDERING_AVAILABLE);

  /**
   * The Bites waiting on Guest Bites: those waiting for a link to a dish
   * (GitHub issue #2216), and on a mobile vendor those naming it that are
   * linked to no restaurant (#2479). Read again whenever the restaurant
   * changes, so coming back from Guest Bites shows what is left. A failed
   * read counts none rather than showing an error: the button still works.
   */
  readonly guestBitesToLink = resource({
    params: () => {
      const restaurant = this.restaurant();

      return restaurant?.id
        ? {
            id: restaurant.id,
            hasMenu: !!restaurant.menuId,
            mobile: restaurant.mobile === true,
          }
        : undefined;
    },
    loader: async ({ params }) => {
      const [toDish, naming] = await Promise.all([
        params.hasMenu
          ? this.dataAccess.countBitesAwaitingMenuLink(params.id).catch(() => 0)
          : 0,
        params.mobile
          ? this.dataAccess.countUnlinkedBitesNaming(params.id).catch(() => 0)
          : 0,
      ]);

      return toDish + naming;
    },
  });

  /**
   * Whether the menu was built from guests' Bites, so the checklist names it
   * (GitHub issue #2302). Read again when the menu changes; a failed read
   * counts as the owner's own menu, which only changes a label.
   */
  readonly menuBuiltFromBites = resource({
    params: () => this.restaurant()?.menuId,
    loader: ({ params }) =>
      this.dataAccess.isMenuBuiltFromBites(params).catch(() => false),
  });

  /** This session's photo upload, when it is for the restaurant on screen. */
  private readonly ownUpload = computed(() => {
    const upload = this.photoUpload.upload();

    return upload && upload.restaurantId === this.restaurant()?.id
      ? upload
      : undefined;
  });

  photoStatus = computed(() => this.photoUpload.statusFor(this.restaurant()));
  pendingPhoto = computed(() => this.ownUpload()?.photo);
  uploadedImagePath = computed(() => this.ownUpload()?.imagePath);
  canRetryPhoto = computed(() => !!this.ownUpload()?.photo);
  photoChecking = computed(() => !!this.ownUpload()?.checking);
  photoRefusalCategory = computed(() =>
    this.photoUpload.refusalCategoryFor(this.restaurant()),
  );

  /**
   * Starts the background upload of a newly chosen photo (GitHub issue
   * #2126). Not awaited: the page shows its progress from the upload service.
   */
  savePhoto(photo: string): void {
    const restaurant = this.restaurant();

    if (restaurant) {
      this.photoUpload.start(restaurant.id, photo);
    }
  }

  retryPhoto(): void {
    this.photoUpload.retry();
  }

  /**
   * Back to the restaurant's overview after a section is saved (GitHub issue
   * #2183). The navigation reads the restaurant again, so the overview shows
   * the value just saved.
   */
  backToOverview(restaurantId: string): void {
    this.locatedPosition.set(undefined);
    void this.navController.navigateBack(['restaurant', restaurantId]);
  }

  /** Opens one section of the restaurant (GitHub issue #2183). */
  gotoSection(section: RestaurantSection): void {
    const restaurant = this.restaurant();
    this.locatedPosition.set(undefined);

    if (restaurant) {
      void this.navController.navigateForward([
        'restaurant',
        restaurant.id,
        'edit',
        section,
      ]);
    }
  }

  gotoEditMenu(restaurantId: string, menuId: string | undefined): void {
    if (menuId) {
      void this.navController.navigateForward([
        'restaurant',
        restaurantId,
        'menu',
        menuId,
      ]);
    }
  }

  /**
   * Guest Bites under the menu, or, for a mobile vendor without one, on its
   * own: the Bites naming the vendor need no menu (GitHub issue #2479).
   */
  gotoGuestBites(restaurantId: string, menuId: string | undefined): void {
    void this.navController.navigateForward(
      menuId
        ? ['restaurant', restaurantId, 'menu', menuId, 'guest-bites']
        : ['restaurant', restaurantId, 'guest-bites'],
    );
  }

  gotoStaff(): void {
    const restaurant = this.restaurant();

    if (restaurant) {
      void this.navController.navigateForward([
        'restaurant',
        restaurant.id,
        'staff',
      ]);
    }
  }

  gotoFloorPlan(): void {
    const restaurant = this.restaurant();

    if (restaurant) {
      void this.navController.navigateForward([
        'restaurant',
        restaurant.id,
        'floor-plan',
      ]);
    }
  }

  gotoTablePlan(): void {
    const restaurant = this.restaurant();

    if (restaurant) {
      void this.navController.navigateForward([
        'restaurant',
        restaurant.id,
        'tables',
      ]);
    }
  }

  async createMenu(): Promise<void> {
    const restaurant = this.restaurant();
    if (!restaurant) {
      return;
    }

    try {
      const menuId = await this.dataAccess.createMenuForRestaurant(
        restaurant.id,
      );
      this.gotoEditMenu(restaurant.id, menuId);
    } catch {
      await this.showFailureToast();
    }
  }

  async submitSocialMediaLinks({
    links,
  }: Partial<{ links: Link[] }>): Promise<void> {
    const restaurant = this.restaurant();
    if (restaurant && links) {
      await this.saveSection(restaurant.id, 'links', () =>
        this.dataAccess.submitSocialMediaLinks(restaurant.id, links),
      );
    }
  }

  async submitDescription(description: string): Promise<void> {
    const restaurant = this.restaurant();
    if (restaurant) {
      await this.saveSection(restaurant.id, 'about', () =>
        this.dataAccess.submitDescription(restaurant.id, description),
      );
    }
  }

  async submitOpeningHours(openingHours: DaySchedule[]): Promise<void> {
    const restaurant = this.restaurant();
    if (restaurant) {
      await this.saveSection(restaurant.id, 'opening-hours', () =>
        this.dataAccess.submitOpeningHours(restaurant.id, openingHours),
      );
    }
  }

  /**
   * Turning ordering at the table on, or leaving the menu readable without it
   * (GitHub issue #1102).
   *
   * The first writer `Restaurant.tableOrdering` has ever had. Issue #1100 added
   * the field and gated every scan on it, so until this existed a scan in
   * production always refused - the restaurant had no way to say yes.
   */
  async submitTableOrderingSettings(
    tableOrdering: TableOrderingSettings,
  ): Promise<void> {
    const restaurant = this.restaurant();
    if (restaurant) {
      await this.saveSection(restaurant.id, 'table-ordering', () =>
        this.dataAccess.submitTableOrderingSettings(
          restaurant.id,
          tableOrdering,
        ),
      );
    }
  }

  /**
   * Whether the restaurant has a gender-neutral restroom (GitHub issue #1830).
   * `undefined` is the owner choosing "Not stated", and removes the field.
   */
  async submitGenderNeutralRestroom(
    genderNeutralRestroom: boolean | undefined,
  ): Promise<void> {
    const restaurant = this.restaurant();
    if (restaurant) {
      await this.saveSection(restaurant.id, 'facilities', () =>
        this.dataAccess.submitGenderNeutralRestroom(
          restaurant.id,
          genderNeutralRestroom,
        ),
      );
    }
  }

  /**
   * The kind of venue the restaurant states (GitHub issue #2131), and whether
   * it is a mobile vendor (GitHub issue #2341).
   */
  async submitCategories({
    categories,
    mobile,
  }: {
    categories: RestaurantCategory[];
    mobile: boolean;
  }): Promise<void> {
    const restaurant = this.restaurant();
    if (restaurant) {
      await this.saveSection(restaurant.id, 'categories', () =>
        this.dataAccess.submitCategories(restaurant.id, categories, mobile),
      );
    }
  }

  /**
   * The restaurant's dietary statements and note (GitHub issue #2194). A note
   * the content check refuses is not saved, and the owner is told why.
   */
  async submitDietaryStatements({
    statements,
    crossContaminationNote,
  }: {
    statements: RestaurantDietaryStatement[];
    crossContaminationNote: string;
  }): Promise<void> {
    const restaurant = this.restaurant();
    if (restaurant) {
      // Through the same save as every other section (GitHub issue #2276):
      // the overlay, the guard against a second tap, and back to the
      // overview. A note the content check refuses says so instead of the
      // section's generic failure.
      await this.saveSection(
        restaurant.id,
        'dietary',
        () =>
          this.dataAccess.submitDietaryStatements(
            restaurant.id,
            statements,
            crossContaminationNote,
          ),
        (error) => (isContentRefused(error) ? 'content-refused' : undefined),
      );
    }
  }

  async submitAddress(address: Address): Promise<void> {
    const restaurant = this.restaurant();
    if (restaurant) {
      await this.saveSection(restaurant.id, 'address', () =>
        this.dataAccess.submitAddress(restaurant.id, address),
      );
    }
  }

  async submitPosition(position: Geopoint): Promise<void> {
    const restaurant = this.restaurant();
    if (restaurant) {
      await this.saveSection(restaurant.id, 'position', () =>
        this.dataAccess.submitPosition(restaurant.id, position),
      );
    }
  }

  /**
   * Sets a mobile vendor's current position by hand (GitHub issue #2342),
   * replacing any earlier one. It is stale at the end of today on this
   * device, which is the owner's local time.
   */
  async submitCurrentPosition(position: Geopoint): Promise<void> {
    const restaurant = this.restaurant();
    if (restaurant) {
      await this.saveSection(restaurant.id, 'current-location', () =>
        this.dataAccess.submitCurrentPosition(
          restaurant.id,
          currentPositionAt(position, 'manual', new Date()),
        ),
      );
    }
  }

  /**
   * Ends the day early (GitHub issue #2342): the vendor reads as location
   * unknown until a position is set again.
   */
  async clearCurrentPosition(): Promise<void> {
    const restaurant = this.restaurant();
    if (restaurant) {
      await this.saveSection(
        restaurant.id,
        'current-location',
        () => this.dataAccess.submitCurrentPosition(restaurant.id, undefined),
        undefined,
        'restaurant-section-current-location-cleared',
      );
    }
  }

  /**
   * Reads where the browser says the owner is, for the current location's pin
   * (GitHub issue #2342). Nothing is saved until the owner sets it. A refused
   * or failed read says so, and the map still takes a tap.
   */
  async useDeviceLocation(): Promise<void> {
    try {
      this.locatedPosition.set(await this.dataAccess.locateDevice());
    } catch {
      await this.toast.present({
        messageKey: 'restaurant-current-location-not-found',
        outcome: 'failure',
      });
    }
  }

  /**
   * Saves one section (GitHub issue #2225): under the same overlay as the
   * menu editor's save (#1377), which tells the owner the write is under way
   * and covers the page, so Save cannot be pressed twice. A press that still
   * arrives while a save runs is ignored. A refused write ends the overlay
   * and shows the failure toast on the section, with the owner's edit kept.
   */
  private async saveSection(
    restaurantId: string,
    section: SavedSection,
    write: () => Promise<unknown>,
    failureKey?: (error: unknown) => string | undefined,
    savedKey?: string,
  ): Promise<void> {
    if (this.saving) {
      return;
    }

    this.saving = true;
    const loading = await this.loadingController.create({
      message: this.transloco.translate('restaurant-saving'),
      backdropDismiss: false,
    });
    await loading.present();

    try {
      await write();
    } catch (error) {
      await loading.dismiss();
      this.saving = false;
      await this.toast.present({
        messageKey: failureKey?.(error) ?? SECTION_TOASTS[section].notSaved,
        outcome: 'failure',
      });

      return;
    }

    await loading.dismiss();
    this.saving = false;
    await this.toast.present({
      messageKey: savedKey ?? SECTION_TOASTS[section].saved,
      outcome: 'success',
    });
    this.backToOverview(restaurantId);
  }

  private showFailureToast(): Promise<void> {
    return this.toast.present({
      messageKey: 'something-went-wrong-please-try-again',
      outcome: 'failure',
    });
  }
}
