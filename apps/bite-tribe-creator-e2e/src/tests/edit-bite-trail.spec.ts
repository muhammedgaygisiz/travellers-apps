import { expect, Locator, Page, test } from '@playwright/test';
import { loginAs } from '../support/auth';
import {
  deleteDocument,
  findBiteTrailsByName,
  seedBite,
  seedDocument,
} from '../support/emulators';
import { TEST_USERS } from '../support/test-users';

/**
 * Editing a published BiteTrail in the Bite Creator app (GitHub issue #2372).
 *
 * The trail is seeded, owned by the signed-in account and naming two of its
 * Bites. The edit renames it, drops one Bite and changes the price, and the
 * stored trail carries all three - live, since there is no draft.
 */
test.describe('Edit BiteTrail', () => {
  const user = TEST_USERS.creator;
  const stamp = `${Date.now()}-${user.uid.slice(0, 6)}`;
  const trailId = `e2e-edit-trail-${stamp}`;
  const trailName = `E2E Edit Trail ${stamp}`;
  const renamed = `E2E Edited Trail ${stamp}`;
  const keptBite = { id: `e2e-edit-kept-${stamp}`, name: `Kept ${stamp}` };
  const droppedBite = {
    id: `e2e-edit-dropped-${stamp}`,
    name: `Dropped ${stamp}`,
  };

  const trailRow = (page: Page, name: string): Locator =>
    page.getByTestId('bite-trail-item').filter({ hasText: name });

  test.beforeEach(async ({ page }) => {
    await seedBite(page, keptBite.id, user.uid, keptBite.name);
    await seedBite(page, droppedBite.id, user.uid, droppedBite.name);
    await seedDocument(page, `biteTrails/${trailId}`, {
      ownerId: { stringValue: user.uid },
      ownerName: { stringValue: 'Test' },
      name: { stringValue: trailName },
      description: { stringValue: '' },
      location: { stringValue: '' },
      biteIds: {
        arrayValue: {
          values: [
            { stringValue: keptBite.id },
            { stringValue: droppedBite.id },
          ],
        },
      },
      price: { integerValue: '0' },
      currency: { stringValue: 'EUR' },
    });
  });

  test.afterEach(async ({ page }) => {
    await deleteDocument(page, `biteTrails/${trailId}`);
    await deleteDocument(page, `bites/${keptBite.id}`);
    await deleteDocument(page, `bites/${droppedBite.id}`);
  });

  test('saves a new name, Bites and price to the published trail', async ({
    page,
  }) => {
    await loginAs(page, user);

    await trailRow(page, trailName).getByTestId('bite-trail-edit').click();
    await expect(page).toHaveURL(new RegExp(`/edit-bite-trail/${trailId}$`));

    const form = page.locator('create-bite-trail-page');
    const name = form.locator('ion-input[formcontrolname="name"] input');
    await expect(name).toHaveValue(trailName);

    await name.fill(renamed);
    await form.locator('ion-input[formcontrolname="price"] input').fill('4');
    await form
      .getByTestId('bite-sequence-entry')
      .filter({ hasText: droppedBite.name })
      .getByTestId('bite-sequence-remove')
      .click();

    const save = form.getByTestId('save-bite-trail');
    await expect(save).not.toHaveAttribute('disabled');
    await save.click();

    await expect(page).toHaveURL(/\/bite-trails$/, { timeout: 30_000 });
    await expect(trailRow(page, renamed)).toBeVisible();

    const [trail] = await findBiteTrailsByName(page, renamed);
    expect(trail.id).toBe(trailId);
    expect(trail.biteIds).toEqual([keptBite.id]);
    expect(trail.price).toBe(4);
  });

  test('offers no form for a trail that is not the account’s own', async ({
    page,
  }) => {
    await seedDocument(page, `biteTrails/${trailId}`, {
      ownerId: { stringValue: 'someone-else' },
      name: { stringValue: trailName },
    });
    await loginAs(page, user);

    await page.goto(`/edit-bite-trail/${trailId}`);

    await expect(page.getByTestId('bite-trail-not-found')).toBeVisible();
    await expect(page.locator('create-bite-trail-page')).toHaveCount(0);
  });
});
