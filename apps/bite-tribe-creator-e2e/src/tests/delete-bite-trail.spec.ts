import { expect, Locator, Page, test } from '@playwright/test';
import { loginAs } from '../support/auth';
import {
  deleteDocument,
  readFieldNames,
  seedDocument,
} from '../support/emulators';
import { TEST_USERS } from '../support/test-users';

/**
 * Deleting a BiteTrail in the Bite Creator app (GitHub issue #2373).
 *
 * The trail is seeded rather than created through the form, which
 * `create-bite-trail.spec.ts` covers. The emulators run the Functions too, so
 * this also proves `deleteBiteTrailRemainsOnBiteTrailDelete` fires on a delete
 * the app makes: the sale goes, and the bucket list saved from the trail stays
 * with its Bites and without its link.
 */
test.describe('Delete BiteTrail', () => {
  const user = TEST_USERS.withoutRoles;
  const stamp = `${Date.now()}-${user.uid.slice(0, 6)}`;
  const trailId = `e2e-delete-trail-${stamp}`;
  const trailName = `E2E Delete Trail ${stamp}`;
  const bucketlistId = `e2e-delete-trail-saved-${stamp}`;

  const trailRow = (page: Page): Locator =>
    page.getByTestId('bite-trail-item').filter({ hasText: trailName });

  test.beforeEach(async ({ page }) => {
    await seedDocument(page, `biteTrails/${trailId}`, {
      ownerId: { stringValue: user.uid },
      name: { stringValue: trailName },
      biteIds: { arrayValue: { values: [{ stringValue: 'e2e-bite' }] } },
      price: { integerValue: '0' },
      currency: { stringValue: 'EUR' },
    });
    await seedDocument(page, `biteTrails/${trailId}/sells/sale-1`, {
      userId: { stringValue: 'e2e-saver' },
    });
    await seedDocument(page, `bucketlists/${bucketlistId}`, {
      userId: { stringValue: 'e2e-saver' },
      name: { stringValue: trailName },
      biteIds: { arrayValue: { values: [{ stringValue: 'e2e-bite' }] } },
      biteTrailId: { stringValue: trailId },
    });
  });

  test.afterEach(async ({ page }) => {
    await deleteDocument(page, `biteTrails/${trailId}/sells/sale-1`);
    await deleteDocument(page, `biteTrails/${trailId}`);
    await deleteDocument(page, `bucketlists/${bucketlistId}`);
  });

  test('keeps the trail when the creator cancels', async ({ page }) => {
    await loginAs(page, user);
    await expect(trailRow(page)).toBeVisible();

    await trailRow(page).getByTestId('bite-trail-delete').click();
    await page.locator('ion-alert button', { hasText: 'Cancel' }).click();

    await expect(page.locator('ion-alert')).toBeHidden();
    await expect(trailRow(page)).toBeVisible();
    expect(await readFieldNames(page, `biteTrails/${trailId}`)).toBeDefined();
  });

  test('deletes the trail and what hangs off it', async ({ page }) => {
    await loginAs(page, user);
    await expect(trailRow(page)).toBeVisible();

    await trailRow(page).getByTestId('bite-trail-delete').click();
    await page.locator('ion-alert button', { hasText: 'Delete' }).click();

    await expect(trailRow(page)).toHaveCount(0);
    expect(await readFieldNames(page, `biteTrails/${trailId}`)).toBeUndefined();

    // The trigger runs after the delete, in the Functions emulator.
    await expect
      .poll(() => readFieldNames(page, `bucketlists/${bucketlistId}`), {
        timeout: 30_000,
      })
      .not.toContain('biteTrailId');
    expect(await readFieldNames(page, `bucketlists/${bucketlistId}`)).toEqual(
      expect.arrayContaining(['biteIds', 'name', 'userId']),
    );
    expect(
      await readFieldNames(page, `biteTrails/${trailId}/sells/sale-1`),
    ).toBeUndefined();
  });
});
