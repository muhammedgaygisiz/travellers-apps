import { expect, test } from '@playwright/test';
import { loginAsTestUser } from '../support/auth';
import { dismissCoachMarks } from '../support/coach-marks';
import {
  deleteFirestoreDocument,
  seedFirestoreDocument,
} from '../support/firestore';
import { completeOnboardingIfNeeded } from '../support/onboarding';
import { TEST_USERS } from '../support/test-users';

const DAY_MS = 24 * 60 * 60 * 1000;
const TOTALS = 'meta/yearRecap';

/** Any year the shared account's other Bites are not from. */
const YEAR = 2031;

const runId = Date.now();
const biteId = `year-recap-${runId}`;
const biteName = `Recap Ramen ${runId}`;

/** Epic #2536, issues #2538 and #2539: the card, the slides and an image. */
test.describe('Year recap', () => {
  test.afterEach(async ({ page }) => {
    await deleteFirestoreDocument(page, TOTALS);
    await deleteFirestoreDocument(page, `bites/${biteId}`);
  });

  test('opens from the home page, plays to its end and closes', async ({
    page,
  }) => {
    const integer = (value: number): { integerValue: string } => ({
      integerValue: `${value}`,
    });

    await seedFirestoreDocument(page, `bites/${biteId}`, {
      userId: { stringValue: TEST_USERS.default.uid },
      name: { stringValue: biteName },
      place: { stringValue: 'Recap Corner' },
      image: { stringValue: '' },
      imageStatus: { stringValue: 'uploaded' },
      rating: integer(5),
      createdAtTimestamp: integer(Date.UTC(YEAR, 5, 1)),
    });
    await seedFirestoreDocument(page, TOTALS, {
      year: integer(YEAR),
      opensAtTimestamp: integer(Date.now() - DAY_MS),
      closesAtTimestamp: integer(Date.now() + DAY_MS),
      biteCount: integer(1940),
      countryCount: integer(41),
      cityCount: integer(212),
      updatedAtTimestamp: integer(Date.now()),
    });

    await loginAsTestUser(page);
    await completeOnboardingIfNeeded(page);
    await dismissCoachMarks(page);

    const card = page.getByTestId('year-recap-card');
    await expect(card).toContainText(`Your ${YEAR} in Bites`);
    await card.click();
    await page.waitForURL('**/year-recap');

    // The first slide moves on by itself, once its time is up.
    const recap = page.getByTestId('year-recap');
    await expect(recap).toHaveAttribute('data-slide', 'year');
    await expect(page.getByTestId('year-recap-bites')).toContainText('1');
    await expect(recap).toHaveAttribute('data-slide', 'bestDish', {
      timeout: 10_000,
    });
    await expect(recap).toContainText(biteName);

    await page.getByTestId('year-recap-pause').click();

    // The image of the slide can be saved, in a browser as on a phone.
    await page.getByTestId('year-recap-share').click();
    const download = page.waitForEvent('download');
    await page.getByTestId('year-recap-share-save-image').click();
    expect((await download).suggestedFilename()).toBe(
      `bitetribe-${YEAR}-best-dish.jpg`,
    );
    await page.getByTestId('year-recap-share-close').click();
    await expect(page.getByTestId('year-recap-share-close')).toBeHidden();

    await page.getByTestId('year-recap-next').click();
    await expect(recap).toHaveAttribute('data-slide', 'tribe');
    await expect(recap).toContainText('1,940');

    await page.getByTestId('year-recap-close').click();
    await page.waitForURL('**/home');
    await expect(card).toBeVisible();
  });
});
