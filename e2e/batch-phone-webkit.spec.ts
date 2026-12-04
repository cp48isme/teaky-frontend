import { expect, test, type Page } from '@playwright/test';
import { shop, signIn } from './shop';

/**
 * The batch page on a phone (floor walk 4 Dec 2026, F1): WebKit at an
 * iPhone's width (390 px). The path row wraps and the Lines table scrolls in
 * its own box; the page itself never scrolls sideways. A real backend seeded
 * with the screenshot shop, as the floor spec.
 *
 *   E2E_CREDS=/path/creds.json npx playwright test --project=webkit-iphone
 */

const creds = shop();

/** How far the page scrolls sideways: 0 when nothing runs past the screen. */
async function sidewaysOverflow(page: Page): Promise<number> {
  return page.evaluate(() => {
    const doc = document.documentElement;
    return Math.max(doc.scrollWidth, document.body.scrollWidth) - window.innerWidth;
  });
}

test('the batch page on an iPhone never scrolls sideways', async ({ page }) => {
  expect(page.viewportSize()?.width).toBe(390);
  await signIn(page, creds);
  for (const unitId of creds.batch_ids) {
    await test.step(`batch ${unitId}`, async () => {
      await page.goto(`/production/batches/${unitId}`);
      await expect(page.getByTestId('batch-lines')).toBeVisible();
      await expect(page.getByTestId('batch-path')).toBeVisible();
      expect(await sidewaysOverflow(page), 'the batch page scrolls sideways').toBeLessThanOrEqual(0);
      // The table may be wider than the screen; it scrolls inside its own box.
      const box = page.getByTestId('batch-lines-scroll');
      const fits = await box.evaluate((el) => el.clientWidth <= window.innerWidth);
      expect(fits, 'the Lines box is no wider than the screen').toBeTruthy();
    });
  }
  await test.step('the Batches list', async () => {
    await page.goto('/production/batches');
    await expect(page.getByRole('heading', { name: 'Batches' })).toBeVisible();
    expect(await sidewaysOverflow(page), 'the Batches page scrolls sideways').toBeLessThanOrEqual(0);
  });
});
