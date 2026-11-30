import { expect, test } from '@playwright/test';
import { shop, signIn } from './shop';

/**
 * One test per critical click (rev 48 walk addendum, 30 Nov 2026, item 0):
 * each presses the control and asserts what happened. A red test here is a
 * finding about the application, not about the test — it stays red until
 * the click works.
 */

const creds = shop();

test('sign in lands the printer admin off the login page', async ({ page }) => {
  await signIn(page, creds);
  await expect(page.getByRole('button', { name: /sign in/i })).toHaveCount(0);
  await expect(page.locator('nav, [data-testid="sidebar"], header').first()).toBeVisible();
});

test.describe('Settings → Admin', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, creds);
    await page.goto('/settings/admin');
    await expect(page.getByTestId('admin-page')).toBeVisible();
  });

  for (const [button, label] of [
    ['Deactivate', 'Deactivate'],
    ['Change role', 'Change role'],
    ['Remove', 'Remove from shop'],
  ] as const) {
    test(`${button} opens the proposal and it appears in the ledger`, async ({ page }) => {
      const row = page.getByTestId(`member-${creds.member_user_id}`);
      await expect(row).toBeVisible();
      await row.getByRole('button', { name: button, exact: true }).click();
      // The click's first visible effect: the proposal form, headed by the act.
      const form = page.getByTestId('propose-form');
      await expect(form).toBeVisible();
      await expect(form).toContainText(label);
      if (button === 'Change role') await form.getByLabel('New role').selectOption({ index: 1 });
      await form.getByLabel('Reason').fill(`walk 30 Nov: ${button}`);
      await form.getByTestId('propose-submit').click();
      // The proposal is in the ledger, in words.
      const ledger = page.getByTestId('admin-ledger');
      await expect(ledger.locator('[data-testid^="proposal-"]').filter({ hasText: label })).toHaveCount(1);
      await expect(ledger).toContainText(`walk 30 Nov: ${button}`);
    });
  }
});

test('Held → Propose… lands on the pre-filled proposal form', async ({ page }) => {
  await signIn(page, creds);
  await page.goto('/production/held');
  const link = page.getByTestId('propose-for-order').first();
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(new RegExp(`/production/batches\\?propose=order(:|%3A)${creds.held_order_id}`));
  const form = page.getByTestId('propose-form');
  await expect(form).toBeVisible();
  await expect(form.getByLabel('Proposal target')).toHaveValue(`order:${creds.held_order_id}`);
});

test('Mark done shows its result in the Actions box', async ({ page }) => {
  await signIn(page, creds);
  const batch = creds.batch_ids[creds.batch_ids.length - 1];
  await page.goto(`/production/batches/${batch}`);
  const actions = page.getByTestId('batch-actions');
  await actions.getByTestId('mark-done').click();
  const dialog = page.getByRole('dialog', { name: /mark batch .* done/i });
  await dialog.getByLabel('Reason').fill('finished by hand on the old press');
  await dialog.getByTestId('mark-done-next').click();
  await dialog.getByTestId('mark-done-confirm').click();
  await expect(dialog).toHaveCount(0);
  // The result, in the Actions box, where the buttons were.
  await expect(actions.getByTestId('action-result')).toBeVisible();
  await expect(actions.getByTestId('action-result')).toContainText(/marked done/i);
});

test('Push out → Confirm replaces the buttons with the result', async ({ page }) => {
  await signIn(page, creds);
  await page.goto(`/production/batches/${creds.batch_ids[0]}`);
  await page.getByTestId('push-out').click();
  await expect(page).toHaveURL(new RegExp(`/production/batches/${creds.batch_ids[0]}/push-out`));
  const decision = page.getByTestId('decision');
  const confirm = decision.getByRole('button', { name: /^push out \d+/i });
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(page.getByTestId('push-result')).toBeVisible();
  await expect(decision).toHaveCount(0);
});

test.describe('Proposals', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, creds);
    await page.goto('/production/batches#proposals');
    await expect(page.getByTestId('proposals-panel')).toBeVisible();
  });

  test('Withdraw shows the decision in place', async ({ page }) => {
    const card = page.locator('[data-testid="proposal-push_alone"]').filter({ hasText: 'withdraw me' });
    await expect(card).toHaveCount(1);
    await card.getByRole('button', { name: 'Withdraw' }).click();
    // The decision, on the card itself: it stops waiting and names who decided.
    await expect(card).not.toHaveAttribute('data-status', 'proposed');
    await expect(card).toContainText(/(withdrawn|decided) by/i);
    await expect(card.getByRole('button', { name: 'Withdraw' })).toHaveCount(0);
  });

  test('Approve shows the decision in place', async ({ page }) => {
    const card = page.locator('[data-testid="proposal-push_alone"]').filter({ hasText: 'the stock arrived' });
    await expect(card).toHaveCount(1);
    const approve = card.getByTestId('approve-first');
    if (await approve.count()) {
      await approve.click();
      await page.getByTestId('approve').click();
    } else {
      await card.getByTestId('approve').click();
    }
    // Either the card wears its decision, or the apply's refusal is shown on it.
    await expect
      .poll(async () => {
        const status = await card.getAttribute('data-status');
        const refused = await card.locator('[data-result="refused"]').count();
        return status !== 'proposed' || refused > 0;
      })
      .toBe(true);
    await expect(card).toContainText(/approved|applied|refused/i);
  });
});

test('Stocked goods → Mark picked shows its result or its refusal on the card', async ({ page }) => {
  await signIn(page, creds);
  await page.goto('/production/stocked-goods');
  const card = page.getByTestId(`stocked-unit-${creds.stocked_unit_id}`);
  await expect(card).toBeVisible();
  await card.getByTestId('mark-picked').click();
  const dialog = page.getByRole('dialog', { name: /mark po .* picked/i });
  const refusalBeforePlan = card.getByTestId('mark-picked-refusal');
  await expect(dialog.or(refusalBeforePlan)).toBeVisible();
  if (await dialog.count()) {
    await dialog.getByTestId('mark-picked-confirm').click();
    await expect(dialog).toHaveCount(0);
  }
  const outcome = card.getByTestId('mark-picked-result').or(card.getByTestId('mark-picked-refusal'));
  await expect(outcome).toBeVisible();
});
