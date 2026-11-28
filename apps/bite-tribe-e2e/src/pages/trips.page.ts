import { expect, Locator, Page } from '@playwright/test';
import { navigateFromAppMenu } from '../support/app-menu';

/**
 * Page object for "My Trips" (route: /my-trips) and the trip form it opens.
 *
 * Locators are scoped to the component, because Ionic leaves every page we
 * navigated from in the DOM. The form lives in a modal appended to the body.
 */
export class TripsPage {
  readonly page: Page;
  readonly root: Locator;
  readonly items: Locator;
  readonly form: Locator;

  constructor(page: Page) {
    this.page = page;
    this.root = page.locator('bt-trips-page');
    this.items = this.root.getByTestId('trip-item');
    this.form = page.locator('bt-trip-form');
  }

  async open(): Promise<void> {
    await navigateFromAppMenu(this.page, 'my-trips');
  }

  item(title: string): Locator {
    return this.items.filter({ hasText: title });
  }

  /** Fills the open form; an omitted end date is cleared. */
  async fillForm(trip: {
    title: string;
    startDate: string;
    endDate?: string;
  }): Promise<void> {
    await this.form
      .getByTestId('trip-form-title')
      .locator('input')
      .fill(trip.title);
    await this.form
      .getByTestId('trip-form-start-date')
      .locator('input')
      .fill(trip.startDate);
    await this.form
      .getByTestId('trip-form-end-date')
      .locator('input')
      .fill(trip.endDate ?? '');
    await this.form.getByTestId('trip-form-save').click();
    await expect(this.form).toHaveCount(0);
  }

  async create(trip: {
    title: string;
    startDate: string;
    endDate?: string;
  }): Promise<void> {
    await this.root.getByTestId('footer-add-button').click();
    await expect(this.form).toBeVisible();
    await this.fillForm(trip);
    await expect(this.item(trip.title)).toBeVisible();
  }

  async edit(
    title: string,
    trip: { title: string; startDate: string; endDate?: string },
  ): Promise<void> {
    await this.item(title).getByTestId('trip-edit').click();
    await expect(this.form).toBeVisible();
    await this.fillForm(trip);
  }

  async delete(title: string): Promise<void> {
    await this.item(title).getByTestId('trip-delete').click();
    await this.page
      .locator('ion-alert button')
      .filter({ hasText: /delete/i })
      .click();
    await expect(this.item(title)).toHaveCount(0);
  }

  async openTrip(title: string): Promise<void> {
    await this.item(title).click();
    await this.page.waitForURL(/\/my-trips\/[^/]+$/);
  }
}
