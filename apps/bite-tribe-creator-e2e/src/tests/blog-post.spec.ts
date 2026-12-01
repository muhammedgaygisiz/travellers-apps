import { expect, Locator, Page, test } from '@playwright/test';
import { loginAs } from '../support/auth';
import {
  deleteDocument,
  readFieldNames,
  seedDocument,
} from '../support/emulators';
import { TEST_USERS } from '../support/test-users';

/**
 * A creator writes a blog post about one of its trips, publishes it, takes it
 * offline and deletes it (epic #2393, issue #2394). Publishing runs the real
 * `publishBlogPost` callable in the Functions emulator (issue #2400).
 */
test.describe('Blog post from a trip', () => {
  const user = TEST_USERS.creator;
  const stamp = `${Date.now()}`;
  const tripId = `e2e-blog-trip-${stamp}`;
  const tripTitle = `E2E Blog Trip ${stamp}`;
  const slug = `e2e-blog-trip-${stamp}`;
  const biteId = `e2e-blog-bite-${stamp}`;
  const biteName = `E2E Blog Bite ${stamp}`;
  let postId: string | undefined;

  /** Today as the browser's trip date: the Bite is posted now. */
  const today = (): string => {
    const date = new Date();

    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
    ].join('-');
  };

  const status = (page: Page): Locator =>
    page.getByTestId('blog-editor-status');

  test.beforeEach(async ({ page }) => {
    await seedDocument(page, `trips/${tripId}`, {
      userId: { stringValue: user.uid },
      title: { stringValue: tripTitle },
      startDate: { stringValue: today() },
    });
    await seedDocument(page, `bites/${biteId}`, {
      userId: { stringValue: user.uid },
      name: { stringValue: biteName },
      place: { stringValue: 'Hương Liên' },
      imagePath: { stringValue: 'https://example.test/bun-cha.jpg' },
      imageStatus: { stringValue: 'uploaded' },
      createdAtTimestamp: { integerValue: `${Date.now()}` },
    });
  });

  test.afterEach(async ({ page }) => {
    await deleteDocument(page, `publishedBlogPosts/${slug}`);
    if (postId) {
      await deleteDocument(page, `blogPosts/${postId}`);
    }
    await deleteDocument(page, `bites/${biteId}`);
    await deleteDocument(page, `trips/${tripId}`);
  });

  test('writes, publishes, unpublishes and deletes a post', async ({
    page,
  }) => {
    await loginAs(page, user);

    await page.getByTestId('creator-section-blog').first().click();
    await expect(page).toHaveURL(/\/blog$/);
    await page.getByTestId('blog-new-post').click();
    await expect(page).toHaveURL(/\/blog\/new$/);

    await page.getByTestId('blog-trip').filter({ hasText: tripTitle }).click();
    await expect(page).toHaveURL(/\/blog\/(?!new$)[^/]+$/);
    postId = page.url().split('/').pop();
    await expect(page.getByTestId('blog-address')).toHaveText(`/blog/${slug}`);

    // A text block, formatted in the Tiptap editor.
    await page.getByTestId('blog-add-text').click();
    const text = page.locator('bt-rich-text-editor .ProseMirror');
    await text.click();
    await page.keyboard.type('Plastic stools everywhere.');
    await page.keyboard.press('ControlOrMeta+a');
    await page.getByTestId('rich-text-bold').click();

    // A Bite from the trip, added from the sheet.
    await page.getByTestId('blog-add-bite').click();
    await page
      .getByTestId('blog-bite-option')
      .filter({ hasText: biteName })
      .getByTestId('blog-bite-add')
      .click();
    await expect(
      page.getByTestId('blog-bite-option').filter({ hasText: biteName }),
    ).toContainText('In the post');
    await page.getByTestId('blog-bite-sheet-close').click();
    await expect(
      page.getByTestId('blog-block').filter({ hasText: biteName }),
    ).toBeVisible();

    await page.getByTestId('blog-publish').click();
    await expect(status(page)).toHaveText('Published', { timeout: 30_000 });
    expect(await readFieldNames(page, `publishedBlogPosts/${slug}`)).toEqual(
      expect.arrayContaining(['status', 'blocks', 'title']),
    );

    await page.getByTestId('blog-unpublish').click();
    await expect(status(page)).toHaveText('Draft', { timeout: 30_000 });
    const tombstone = await readFieldNames(page, `publishedBlogPosts/${slug}`);
    expect(tombstone).toContain('unpublishedAtTimestamp');
    expect(tombstone).not.toContain('blocks');

    await page.locator('ion-back-button').last().click();
    const row = page
      .getByTestId('blog-post-item')
      .filter({ hasText: tripTitle });
    await expect(row.getByTestId('blog-post-status')).toHaveText('Draft');

    await row.getByTestId('blog-post-delete').click();
    await page.locator('ion-alert button', { hasText: 'Delete' }).click();
    await expect(row).toHaveCount(0);
    expect(await readFieldNames(page, `blogPosts/${postId}`)).toBeUndefined();
    await expect
      .poll(() => readFieldNames(page, `publishedBlogPosts/${slug}`), {
        timeout: 30_000,
      })
      .toBeUndefined();
  });
});
