import { expect, test } from '@playwright/test';
import { loginAs } from '../support/auth';
import {
  deleteDocument,
  findBiteTrailsByName,
  seedBite,
} from '../support/emulators';
import { TEST_USERS } from '../support/test-users';

/**
 * Creating a BiteTrail in the Bite Creator app (GitHub issue #2130).
 *
 * Signed in as a creator, the one role that may make a BiteTrail (issue
 * #2328). `role-gate.spec.ts` covers the accounts that may not.
 */
for (const [label, user] of [['a creator', TEST_USERS.creator]] as const) {
  test.describe(`Create BiteTrail as ${label}`, () => {
    const stamp = `${Date.now()}-${user.uid.slice(0, 6)}`;
    const biteId = `e2e-creator-bite-${stamp}`;
    const biteName = `E2E Creator Bite ${stamp}`;
    const trailName = `E2E Creator Trail ${stamp}`;
    let trailId: string | undefined;

    test.beforeEach(async ({ page }) => {
      await seedBite(page, biteId, user.uid, biteName);
    });

    test.afterEach(async ({ page }) => {
      await deleteDocument(page, `bites/${biteId}`);
      if (trailId) {
        await deleteDocument(page, `biteTrails/${trailId}`);
      }
    });

    test('creates a BiteTrail from its own Bite and lists it', async ({
      page,
    }) => {
      await loginAs(page, user);

      await page.getByTestId('create-bite-trail').click();
      await expect(page).toHaveURL(/\/create-bite-trail$/);

      await page
        .locator('ion-input[formcontrolname="name"] input')
        .fill(trailName);
      // No Bite is listed until a term is typed (issue #2330).
      await page
        .locator('create-bite-trail-page')
        .getByTestId('bite-sequence-search')
        .locator('input')
        .fill(biteName);
      await page
        .locator('create-bite-trail-page')
        .getByTestId('bite-sequence-result')
        .filter({ hasText: biteName })
        .getByTestId('bite-sequence-add')
        .click();
      await expect(
        page
          .locator('create-bite-trail-page')
          .getByTestId('bite-sequence-entry'),
      ).toContainText(`1. ${biteName}`);

      // The button enables on the next render after the Bite is ticked, and a
      // click on a disabled `ion-button` is swallowed without an error. Scoped
      // to the form: Ionic keeps the list page, and its own Create button, in
      // the DOM underneath.
      const create = page
        .locator('create-bite-trail-page')
        .getByTestId('save-bite-trail');
      await expect(create).not.toHaveAttribute('disabled');
      await create.click();

      // Back on the list once the write has landed.
      await expect(page).toHaveURL(/\/bite-trails$/, { timeout: 30_000 });
      await expect(page.getByTestId('bite-trails-list')).toContainText(
        trailName,
      );

      const [trail] = await findBiteTrailsByName(page, trailName);
      trailId = trail?.id;

      // The document shape the business app wrote, owned by the signed-in
      // account.
      expect(trail.ownerId).toBe(user.uid);
      expect(trail.biteIds).toEqual([biteId]);
      expect(trail.fieldNames).toEqual(
        expect.arrayContaining([
          'ownerId',
          'ownerName',
          'name',
          'biteIds',
          'price',
          'currency',
          'createdAtTimestamp',
        ]),
      );
    });
  });
}
