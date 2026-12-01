import { expect, test } from '@playwright/test';
import { LoginPage } from '../pages/login.page';
import { TEST_USERS } from '../support/test-users';

/**
 * The Bite Creator app's role gate (GitHub issue #2328).
 *
 * Every other creator scenario proves the allow path by needing the list to
 * get anywhere. These prove the deny path, with real sign-ins whose
 * credentials are right and whose token simply carries no `creator` claim:
 * an account holding no role, and a restaurant owner, which could make
 * BiteTrails in the business app before #2130 and may not any more.
 *
 * The refusal looks like any failed sign-in, as on the business and admin
 * apps, so a refused account learns nothing about which role guards the app.
 */
for (const [label, user] of [
  ['an account holding no role', TEST_USERS.withoutRoles],
  ['a restaurant owner', TEST_USERS.business],
] as const) {
  test.describe(`Creator app role gate, as ${label}`, () => {
    const signIn = async (loginPage: LoginPage): Promise<void> => {
      await loginPage.goto();
      await loginPage.login(user.email, user.password);
    };

    test('fails the login rather than signing the account in', async ({
      page,
    }) => {
      await signIn(new LoginPage(page));

      await expect(page).toHaveURL(/\/login$/);
      await expect(page.getByText(/something went wrong/i)).toBeVisible();
      await expect(page.getByText(/\brole\b/i)).toHaveCount(0);
    });

    test('leaves no session to deep-link with', async ({ page }) => {
      await signIn(new LoginPage(page));
      await expect(page).toHaveURL(/\/login$/);

      await page.goto('/bite-trails');

      await expect(page).not.toHaveURL(/\/bite-trails$/);
      await expect(page).toHaveURL(/\/(login|start)$/);
    });
  });
}
