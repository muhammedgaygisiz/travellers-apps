import { join } from 'node:path';
import { APIResponse, expect, Page, Route, test } from '@playwright/test';
import { BucketListsPage } from '../pages/bucket-lists.page';
import { CreateBitePage } from '../pages/create-bite.page';
import { TripsPage } from '../pages/trips.page';
import { loginAsTestUser } from '../support/auth';
import { dismissCoachMarks } from '../support/coach-marks';
import {
  FIRESTORE_EMULATOR_URL,
  getFirestoreDocument,
  seedFirestoreDocument,
} from '../support/firestore';
import { completeOnboardingIfNeeded } from '../support/onboarding';
import { TEST_USERS } from '../support/test-users';

/**
 * The plan journey of epic #2499 (issue #2505): a trip gets a plan, the plan
 * gets a spot found by search, the spot's sheet starts a Bite there, and the
 * spot then reads as tried while the Bite shows under Eaten.
 *
 * Google is never called: the `searchPlaces` callable is answered here with one
 * fixed place. Its name carries the run id, so an earlier run's Bite at the
 * same name never marks this run's spot as tried.
 */

const IMAGE_FIXTURE = join(__dirname, '..', 'fixtures', 'bite.jpg');
const AUTH_EMULATOR_URL =
  'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';

/** Bangkok, far from the Munich GPS fixture and from every seeded Bite. */
const SPOT_POSITION = { latitude: 13.7527, longitude: 100.5047 };

/** Answers a callable with `result`, the way the Functions emulator would. */
const mockCallable = async (
  page: Page,
  name: string,
  result: unknown,
): Promise<void> => {
  await page.route(`**/${name}`, async (route: Route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-headers': 'authorization,content-type',
          'access-control-allow-methods': 'POST',
          'access-control-allow-origin': '*',
        },
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ result }),
    });
  });
};

/** A local `YYYY-MM-DD`, `days` from today, as the trip form takes it. */
const localDate = (days: number): string => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const pad = (value: number): string => String(value).padStart(2, '0');

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/** An ID token for `user` from the Auth emulator, for a direct REST write. */
const idTokenOf = async (
  page: Page,
  user: { email: string; password: string },
): Promise<string> => {
  const response = await page.request.post(
    `${AUTH_EMULATOR_URL}/accounts:signInWithPassword?key=e2e`,
    { data: { ...user, returnSecureToken: true } },
  );
  expect(response.ok(), await response.text()).toBeTruthy();

  return (await response.json()).idToken;
};

/** Patches the named fields of a document as `token`'s account. */
const patchAs = (
  page: Page,
  token: string,
  documentPath: string,
  fields: Record<string, unknown>,
): Promise<APIResponse> =>
  page.request.patch(
    `${FIRESTORE_EMULATOR_URL}/${documentPath}?${Object.keys(fields)
      .map((field) => `updateMask.fieldPaths=${field}`)
      .join('&')}`,
    {
      headers: { Authorization: `Bearer ${token}` },
      data: { fields },
    },
  );

/**
 * Moves the app's router without a reload, for pages that hide the app menu;
 * see `trip-journey.spec.ts`.
 */
const routeTo = async (page: Page, path: string): Promise<void> => {
  await page.evaluate((target) => {
    window.history.pushState({}, '', target);
    window.dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  }, path);
  await page.waitForURL(new RegExp(`${path}$`));
};

test.describe('Plan a trip with spots', () => {
  test('adds a spot by search, eats there and sees it tried', async ({
    page,
  }) => {
    test.setTimeout(180_000);

    const runId = Date.now();
    const spotName = `Jay Fai ${runId}`;
    const biteName = `Crab omelette ${runId}`;
    const placeId = `e2e-place-${runId}`;

    await mockCallable(page, 'searchPlaces', [
      {
        placeId,
        name: spotName,
        address: '327 Maha Chai Rd, Bangkok',
        position: SPOT_POSITION,
      },
    ]);

    await loginAsTestUser(page, TEST_USERS.default);
    await completeOnboardingIfNeeded(page);
    await dismissCoachMarks(page);

    // A trip around today, so the Bite posted below falls inside it.
    const trips = new TripsPage(page);
    const title = `Bangkok plan ${runId}`;
    await trips.open();
    await trips.create({
      title,
      startDate: localDate(-1),
      endDate: localDate(5),
    });
    await trips.openTrip(title);
    const tripId = page.url().split('/').pop() ?? '';

    // A new plan, named after the trip.
    await page.getByTestId('trip-tab-plan').click();
    await page.getByTestId('trip-plan-create').click();
    await expect(page.getByTestId('trip-plan-linked')).toBeVisible();

    // Add a spot by search.
    await page.getByTestId('add-spot').click();
    await page
      .getByTestId('restaurant-search')
      .locator('input')
      .fill('Jay Fai');
    await page
      .locator('lib-restaurant-selector ion-item[button]')
      .filter({ has: page.locator('ion-icon[name="logo-google"]') })
      .click();
    await page
      .locator('lib-restaurant-selector ion-item')
      .filter({ has: page.getByRole('heading', { name: spotName }) })
      .click();

    const spotRow = page.getByTestId(`spot:${placeId}`);
    await expect(spotRow).toBeVisible();
    await expect(page.getByTestId('plan-tried')).toHaveCount(0);

    // The plan is the trip's, in Firestore too.
    const trip = await getFirestoreDocument(page, `trips/${tripId}`);
    const bucketlistId = String(trip?.['bucketlistId'] ?? '');
    expect(bucketlistId).not.toBe('');

    // The spot opens as its place page, which starts a Bite at it (#2506).
    await spotRow.click();
    await page.waitForURL(`**/my-bucketlists/${bucketlistId}/spot/${placeId}`);
    await expect(page.locator('[data-testid="place-name"]:visible')).toHaveText(
      spotName,
    );
    await page.locator('[data-testid="spot-create-bite"]:visible').click();
    await page.waitForURL('**/new-bite');

    const createBite = new CreateBitePage(page);
    await expect(createBite.selectedPlace).toHaveText(spotName);
    await createBite.uploadImage(IMAGE_FIXTURE);
    await createBite.fillName(biteName);
    await createBite.fillPrice('9.00');
    await expect(createBite.post).toBeEnabled();
    await createBite.submit();
    await expect(page.getByText('Bite created successfully!')).toBeVisible();

    // Back on the trip: the spot is tried with that Bite, which is eaten.
    await trips.open();
    await trips.openTrip(title);
    await page.getByTestId('trip-tab-plan').click();
    await expect(page.getByTestId('plan-tried')).toBeVisible();
    await expect(page.getByTestId(`spot:${placeId}`)).toContainText(biteName);

    await page.getByTestId('trip-tab-eaten').click();
    await expect(
      page.locator('bt-home').last().getByText(biteName),
    ).toBeVisible();
  });

  test('plans two trips from one Bucket List (issue #2506)', async ({
    page,
  }) => {
    test.setTimeout(150_000);

    const runId = Date.now();
    const listName = `Bukhara ${runId}`;
    const listId = `e2e-plan-from-list-${runId}`;
    await seedFirestoreDocument(page, `bucketlists/${listId}`, {
      userId: { stringValue: TEST_USERS.default.uid },
      name: { stringValue: listName },
      biteIds: { arrayValue: { values: [] } },
      createdAtTimestamp: { integerValue: String(runId) },
    });

    await loginAsTestUser(page, TEST_USERS.default);
    await completeOnboardingIfNeeded(page);
    await dismissCoachMarks(page);

    const lists = new BucketListsPage(page);
    // Ionic keeps the pages navigated from; only the shown one counts.
    const trips = page.locator('[data-testid="bucketlist-trip"]:visible');
    const tripIds: string[] = [];

    await lists.open();
    await dismissCoachMarks(page);
    for (const startDate of ['2001-07-01', '2003-07-01']) {
      await routeTo(page, '/my-bucketlists');
      await dismissCoachMarks(page);
      await lists.openDetails(listName);
      await dismissCoachMarks(page);
      await page
        .locator('[data-testid="bucketlist-plan-trip"]:visible')
        .click();

      // The form starts from the list's name.
      const title = page
        .locator('bt-trip-form')
        .getByTestId('trip-form-title')
        .locator('input');
      await expect(title).toHaveValue(listName);
      await page
        .locator('bt-trip-form')
        .getByTestId('trip-form-start-date')
        .locator('input')
        .fill(startDate);
      await page.locator('bt-trip-form').getByTestId('trip-form-save').click();

      // The new trip opens on its Plan, which is the list.
      await page.waitForURL(/\/my-trips\/[^/]+$/);
      tripIds.push(page.url().split('/').pop() ?? '');
      await expect(page.getByTestId('trip-plan-name').last()).toHaveText(
        listName,
      );
    }

    for (const tripId of tripIds) {
      expect(await getFirestoreDocument(page, `trips/${tripId}`)).toMatchObject(
        { title: listName, bucketlistId: listId },
      );
    }

    // The list shows both trips, and each opens.
    await routeTo(page, '/my-bucketlists');
    await lists.openDetails(listName);
    await dismissCoachMarks(page);
    await expect(trips).toHaveCount(2);
    await trips.first().click();
    await page.waitForURL(/\/my-trips\/[^/]+$/);
    expect(tripIds).toContain(page.url().split('/').pop());
  });

  test("keeps another account off a trip's plan and its spots", async ({
    page,
  }) => {
    const runId = Date.now();
    const owner = TEST_USERS.default.uid;
    const tripId = `e2e-plan-trip-${runId}`;
    const listId = `e2e-plan-list-${runId}`;
    const strangersList = `e2e-plan-stranger-list-${runId}`;

    await seedFirestoreDocument(page, `bucketlists/${listId}`, {
      userId: { stringValue: owner },
      name: { stringValue: `Plan ${runId}` },
      biteIds: { arrayValue: { values: [] } },
      spots: { arrayValue: { values: [] } },
    });
    await seedFirestoreDocument(page, `bucketlists/${strangersList}`, {
      userId: { stringValue: TEST_USERS.organisation.uid },
      name: { stringValue: `Stranger ${runId}` },
      biteIds: { arrayValue: { values: [] } },
    });
    await seedFirestoreDocument(page, `trips/${tripId}`, {
      userId: { stringValue: owner },
      title: { stringValue: `Owned ${runId}` },
      startDate: { stringValue: '2001-06-01' },
      bucketlistId: { stringValue: listId },
    });

    const stranger = await idTokenOf(page, TEST_USERS.organisation);
    const spot = {
      mapValue: {
        fields: {
          placeId: { stringValue: `e2e-stranger-place-${runId}` },
          name: { stringValue: 'Not yours' },
          address: { stringValue: 'Bangkok' },
          position: {
            mapValue: {
              fields: {
                latitude: { doubleValue: SPOT_POSITION.latitude },
                longitude: { doubleValue: SPOT_POSITION.longitude },
              },
            },
          },
        },
      },
    };

    // Relinking the trip to the stranger's own list is refused.
    const relink = await patchAs(page, stranger, `trips/${tripId}`, {
      bucketlistId: { stringValue: strangersList },
    });
    expect(relink.status()).toBe(403);

    // Adding a spot to the owner's plan is refused.
    const addSpot = await patchAs(page, stranger, `bucketlists/${listId}`, {
      spots: { arrayValue: { values: [spot] } },
    });
    expect(addSpot.status()).toBe(403);

    // Both stay as they were.
    expect(await getFirestoreDocument(page, `trips/${tripId}`)).toMatchObject({
      bucketlistId: listId,
    });
    expect(
      await getFirestoreDocument(page, `bucketlists/${listId}`),
    ).toMatchObject({ spots: [] });

    // The same write as the owner goes through, so the refusals above are
    // about whose plan it is, not the shape of the request.
    const ownerToken = await idTokenOf(page, TEST_USERS.default);
    const ownSpot = await patchAs(page, ownerToken, `bucketlists/${listId}`, {
      spots: { arrayValue: { values: [spot] } },
    });
    expect(ownSpot.status(), await ownSpot.text()).toBe(200);
  });
});
