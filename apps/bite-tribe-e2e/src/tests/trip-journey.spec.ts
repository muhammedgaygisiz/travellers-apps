import { Browser, expect, Page, test } from '@playwright/test';
import { TripsPage } from '../pages/trips.page';
import { loginAsTestUser } from '../support/auth';
import { dismissCoachMarks } from '../support/coach-marks';
import {
  getFirestoreDocument,
  seedFirestoreDocument,
} from '../support/firestore';
import { completeOnboardingIfNeeded } from '../support/onboarding';
import { TEST_USERS, TestUser } from '../support/test-users';

/**
 * The trip journey of epic #2351 (issue #2350): a trip collects its owner's
 * Bites by the date they were posted, follows its dates when they are edited,
 * shows them as a numbered route, and takes nothing with it when deleted.
 *
 * The Bites are dated in 2001, far from anything another spec seeds, and keep
 * fixed ids, so a retry or a reused emulator overwrites them instead of adding
 * more Bites to the same days. Each Bite sits somewhere else, so the route has
 * distinct stops to number.
 */

const seedBite = async (
  page: Page,
  id: string,
  options: {
    name: string;
    userId: string;
    createdAt: Date;
    position: { latitude: number; longitude: number };
  },
): Promise<void> => {
  await seedFirestoreDocument(page, `bites/${id}`, {
    userId: { stringValue: options.userId },
    name: { stringValue: options.name },
    imageStatus: { stringValue: 'uploaded' },
    place: { stringValue: `Trip Kitchen ${id}` },
    price: { stringValue: '8.00' },
    currency: { stringValue: 'EUR' },
    rating: { integerValue: '4' },
    position: {
      mapValue: {
        fields: {
          latitude: { doubleValue: options.position.latitude },
          longitude: { doubleValue: options.position.longitude },
        },
      },
    },
    createdAt: { stringValue: options.createdAt.toISOString() },
    createdAtTimestamp: { integerValue: String(options.createdAt.getTime()) },
  });
};

const signIn = async (page: Page, user: TestUser): Promise<void> => {
  await loginAsTestUser(page, user);
  await completeOnboardingIfNeeded(page);
  await dismissCoachMarks(page);
};

/**
 * Moves the app's router to a URL without reloading the page. A reload would
 * restart the app, and the auth guard sends a cold start to Home before the
 * session is restored, so a direct `page.goto` never reaches a guarded route.
 */
const routeTo = async (page: Page, path: string): Promise<void> => {
  await page.evaluate((target) => {
    window.history.pushState({}, '', target);
    window.dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  }, path);
  await page.waitForURL(new RegExp(`${path}$`));
};

const newPage = async (browser: Browser): Promise<Page> =>
  (await browser.newContext()).newPage();

test.describe('Plan a trip and see its route', () => {
  test('collects, re-dates, maps and deletes a trip', async ({ page }) => {
    test.setTimeout(150_000);

    const runId = Date.now();
    const owner = TEST_USERS.default.uid;
    const march = { id: 'e2e-trip-march', name: 'Trip Momo' };
    const marchLater = { id: 'e2e-trip-march-later', name: 'Trip Laksa' };
    const april = { id: 'e2e-trip-april', name: 'Trip Arepa' };
    const someoneElses = { id: 'e2e-trip-stranger', name: 'Trip Satay' };

    await seedBite(page, march.id, {
      name: march.name,
      userId: owner,
      createdAt: new Date(2001, 2, 5, 12),
      position: { latitude: 13.7563, longitude: 100.5018 },
    });
    await seedBite(page, marchLater.id, {
      name: marchLater.name,
      userId: owner,
      createdAt: new Date(2001, 2, 8, 19),
      position: { latitude: 18.7883, longitude: 98.9853 },
    });
    await seedBite(page, april.id, {
      name: april.name,
      userId: owner,
      createdAt: new Date(2001, 3, 20, 12),
      position: { latitude: 21.0278, longitude: 105.8342 },
    });
    // Same days, another account: never part of the owner's trip.
    await seedBite(page, someoneElses.id, {
      name: someoneElses.name,
      userId: TEST_USERS.organisation.uid,
      createdAt: new Date(2001, 2, 6, 12),
      position: { latitude: 16.0544, longitude: 108.2022 },
    });

    await signIn(page, TEST_USERS.default);

    const trips = new TripsPage(page);
    const title = `Southeast Asia ${runId}`;

    await trips.open();
    await trips.create({
      title,
      startDate: '2001-03-01',
      endDate: '2001-03-10',
    });

    // The trip holds the owner's March Bites, newest first, and nothing else.
    await trips.openTrip(title);
    const tripId = page.url().split('/').pop() ?? '';
    // The trip opens on its Plan; the Bites are under Eaten (issue #2501).
    await page.getByTestId('trip-tab-eaten').click();
    const bites = page.locator('bt-home').last();
    await expect(bites.getByText(marchLater.name)).toBeVisible();
    await expect(bites.getByText(march.name)).toBeVisible();
    await expect(bites.getByText(april.name)).toHaveCount(0);
    await expect(bites.getByText(someoneElses.name)).toHaveCount(0);
    const names = await bites
      .getByText(new RegExp(`(${march.name}|${marchLater.name})`))
      .allTextContents();
    expect(names.findIndex((n) => n.includes(marchLater.name))).toBeLessThan(
      names.findIndex((n) => n.includes(march.name)),
    );

    // The route numbers the stops from 1 for the oldest.
    await routeTo(page, `/my-trips/${tripId}/map-view`);
    await expect(
      page.locator('.leaflet-marker-icon').filter({ hasText: /^1$/ }),
    ).toHaveCount(1);
    await expect(
      page.locator('.leaflet-marker-icon').filter({ hasText: /^2$/ }),
    ).toHaveCount(1);
    // The route line is an SVG path in Leaflet's overlay pane.
    await expect(page.locator('.leaflet-overlay-pane path')).toHaveCount(1);

    // Moving the dates to April changes the Bites. The trip and map pages
    // hide the header menu, so the list is reached by route.
    await routeTo(page, '/my-trips');
    await trips.edit(title, {
      title,
      startDate: '2001-04-01',
      endDate: '2001-04-30',
    });
    await trips.openTrip(title);
    await page.getByTestId('trip-tab-eaten').click();
    const aprilBites = page.locator('bt-home').last();
    await expect(aprilBites.getByText(april.name)).toBeVisible();
    await expect(aprilBites.getByText(march.name)).toHaveCount(0);

    // Deleting the trip leaves its Bites where they were.
    await routeTo(page, '/my-trips');
    await trips.delete(title);
    await expect
      .poll(() => getFirestoreDocument(page, `trips/${tripId}`))
      .toBeUndefined();
    expect(await getFirestoreDocument(page, `bites/${april.id}`)).toMatchObject(
      { name: april.name },
    );
  });

  test('keeps another account out of a trip', async ({ browser, page }) => {
    test.setTimeout(90_000);

    const runId = Date.now();
    const tripId = `stranger-trip-${runId}`;

    await seedFirestoreDocument(page, `trips/${tripId}`, {
      userId: { stringValue: TEST_USERS.organisation.uid },
      title: { stringValue: `Private Peru ${runId}` },
      startDate: { stringValue: '2001-05-01' },
    });

    const visitor = await newPage(browser);
    await signIn(visitor, TEST_USERS.default);
    await routeTo(visitor, `/my-trips/${tripId}`);

    await expect(
      visitor.getByText("This trip doesn't exist, or it isn't yours."),
    ).toBeVisible();
    await expect(visitor.getByText(`Private Peru ${runId}`)).toHaveCount(0);
  });
});
