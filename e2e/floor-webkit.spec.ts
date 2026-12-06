import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { shop, signIn } from './shop';

/**
 * The floor on a phone (3 Dec 2026 walk fixes, PR #169): WebKit, an iPhone
 * viewport, a real backend seeded with the screenshot shop. One person at
 * one station takes one batch through scan → Arrived → Done, the 20-second
 * Undo (inside the window it undoes; at twenty-one seconds the button is gone and
 * the server refuses), Hold (a blank reason cannot be sent; a reason hides
 * the advance buttons and shows), Release with a note (the advance returns),
 * and the full-screen flash on every recorded action.
 *
 * It needs a batch with a route: the seeded batches get their lane's default
 * route from `scripts/backfill_lane_routes.py --apply` (printer-agent2), run
 * after the seed. The test takes the first seeded batch whose route has not
 * started, so the critical clicks may run first on the same shop.
 *
 *   E2E_CREDS=/path/creds.json npx playwright test --project=webkit-iphone
 *
 * E2E_SHOTS, when set, names a directory for a screenshot at each step.
 */

const creds = shop();
const STATION = 'Prepress';
const PERSON = 'D.';

interface StationStep {
  position: number;
  name: string;
  state: string;
}
interface StationView {
  unit_id: string;
  batch_number: number;
  held: boolean;
  expected: StationStep | null;
  expected_scan: 'arrived' | 'done' | null;
  steps: StationStep[];
}

async function bearer(request: APIRequestContext): Promise<Record<string, string>> {
  const res = await request.post('/api/auth/login', { data: { email: creds.email, password: creds.password } });
  expect(res.ok(), `API sign-in: ${res.status()}`).toBeTruthy();
  const body = (await res.json()) as { access_token: string };
  return { Authorization: `Bearer ${body.access_token}` };
}

async function stationView(request: APIRequestContext, headers: Record<string, string>, unitId: string): Promise<StationView> {
  const res = await request.get(`/api/release-units/${unitId}/station`, { headers });
  expect(res.ok(), `station view ${unitId}: ${res.status()}`).toBeTruthy();
  return (await res.json()) as StationView;
}

/** A screenshot per step when E2E_SHOTS names a directory; none otherwise. */
async function shot(page: Page, name: string): Promise<void> {
  const dir = process.env.E2E_SHOTS;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `floor-${name}.png`), fullPage: true });
}

/** How many times the full-screen flash has appeared since the page loaded,
 * and in which colour — counted by an observer, because the flash lasts 350 ms. */
async function flashes(page: Page): Promise<string[]> {
  // The previous flash has gone first, so the next one is a new element.
  await expect(page.getByTestId('floor-flash')).toHaveCount(0);
  return page.evaluate(() => (window as unknown as { __floorFlashes: string[] }).__floorFlashes ?? []);
}

test('the floor on an iPhone: arrive, done, undo, hold, release', async ({ page, request }) => {
  test.setTimeout(180_000); // the undo step waits 21 s (was 11 s)
  const headers = await bearer(request);

  // The first seeded batch whose route has not started (position 1, arrival expected, not held).
  let batch: StationView | null = null;
  for (const id of creds.batch_ids) {
    const view = await stationView(request, headers, id);
    if (!view.held && view.expected?.position === 1 && view.expected_scan === 'arrived') {
      batch = view;
      break;
    }
  }
  expect(batch, 'a seeded batch with an unstarted route (run backfill_lane_routes.py --apply after the seed)').not.toBeNull();
  const unit = batch!;
  const first = unit.steps[0].name;

  await page.addInitScript(() => {
    const w = window as unknown as { __floorFlashes: string[] };
    w.__floorFlashes = [];
    const seen = new WeakSet<Element>();
    const watch = () => {
      new MutationObserver(() => {
        const el = document.querySelector('[data-testid="floor-flash"]');
        if (el && !seen.has(el)) {
          seen.add(el);
          w.__floorFlashes.push((el as HTMLElement).style.background);
        }
      }).observe(document.documentElement, { childList: true, subtree: true });
    };
    if (document.documentElement) watch();
    else document.addEventListener('DOMContentLoaded', watch);
  });

  await test.step('sign in and choose the station', async () => {
    await signIn(page, creds);
    await page.goto('/production/floor');
    const choose = page.getByTestId('choose-station');
    await expect(choose).toBeVisible();
    await choose.getByLabel('Station').selectOption(STATION);
    await choose.getByLabel('Your name').fill(PERSON);
    await shot(page, '00-choose-station');
    await choose.getByRole('button', { name: 'Remember on this device' }).click();
    await expect(page.getByLabel('Scan the batch ticket')).toBeVisible();
  });

  await test.step('scan the ticket: the card names the batch and the arrival it expects', async () => {
    await page.getByLabel('Scan the batch ticket').fill(unit.unit_id);
    await page.getByRole('button', { name: 'Look up' }).click();
    await expect(page.getByTestId('station-card')).toBeVisible();
    await expect(page.getByTestId('result-sentence')).toContainText(`Nothing recorded yet. Tap Arrived at ${first} to record it.`);
    await expect(page.getByTestId('scan-arrived')).toBeEnabled();
    await shot(page, '01-scanned');
  });

  await test.step('Arrived records the arrival, flashes, and offers Undo', async () => {
    const before = (await flashes(page)).length;
    await page.getByTestId('scan-arrived').click();
    await expect(page.getByTestId('last-scan')).toHaveAttribute('data-outcome', 'arrived');
    await expect(page.getByTestId('result-sentence')).toContainText(`Batch ${unit.batch_number} arrived at ${first}`);
    await expect.poll(async () => (await flashes(page)).length).toBe(before + 1);
    await expect(page.getByTestId('floor-undo')).toBeVisible();
    await shot(page, '02-arrived');
  });

  await test.step('Undo inside ten seconds puts the step back', async () => {
    const before = (await flashes(page)).length;
    await page.getByTestId('floor-undo').click();
    await expect(page.getByTestId('last-scan')).toHaveAttribute('data-outcome', 'undone');
    await expect(page.getByTestId('result-sentence')).toContainText(`Undone — Batch ${unit.batch_number} is back to ${first}`);
    await expect.poll(async () => (await flashes(page)).length).toBe(before + 1);
    await expect(page.getByTestId('scan-arrived')).toBeEnabled();
    await shot(page, '03-undo-inside-10s');
    const view = await stationView(request, headers, unit.unit_id);
    expect(view.expected_scan).toBe('arrived');
    expect(view.expected?.position).toBe(1);
  });

  await test.step('Arrived, then Done: the step is done and the next is expected', async () => {
    await page.getByTestId('scan-arrived').click();
    await expect(page.getByTestId('last-scan')).toHaveAttribute('data-outcome', 'arrived');
    await expect(page.getByTestId('scan-done')).toBeEnabled();
    const before = (await flashes(page)).length;
    await page.getByTestId('scan-done').click();
    await expect(page.getByTestId('last-scan')).toHaveAttribute('data-outcome', 'done');
    await expect(page.getByTestId('result-sentence')).toContainText(`Batch ${unit.batch_number} done with ${first}`);
    await expect(page.getByTestId('result-sentence')).toContainText(`next ${unit.steps[1].name}`);
    await expect.poll(async () => (await flashes(page)).length).toBe(before + 1);
    await shot(page, '04-done');
  });

  // Clayton's word (4 Dec 2026 16:42): the window is 20 s (SCAN_UNDO_SECONDS); #363's 10 s is superseded.
  await test.step('at twenty-one seconds the Undo is gone and the server refuses it', async () => {
    await page.waitForTimeout(21_000);
    await expect(page.getByTestId('floor-undo')).toHaveCount(0);
    await shot(page, '05-undo-gone-at-21s');
    const res = await request.post(`/api/release-units/${unit.unit_id}/scans/undo`, {
      headers,
      data: { scanned_by: PERSON, station: STATION },
    });
    expect(res.status()).toBe(409);
    const body = (await res.json()) as { detail: string };
    expect(body.detail.length).toBeGreaterThan(0);
    const view = await stationView(request, headers, unit.unit_id);
    expect(view.steps[0].state).toBe('done');
    expect(view.expected?.position).toBe(2);
  });

  await test.step('Hold: a blank reason cannot be sent', async () => {
    await page.getByRole('button', { name: 'Hold this batch' }).click();
    const holdButton = page.getByRole('button', { name: `Hold batch ${unit.batch_number}` });
    await page.getByLabel('Why').fill('   ');
    await expect(holdButton).toBeDisabled();
    await shot(page, '06-hold-blank-reason-refused');
    // The server refuses spaces alone too (R3), and the batch stays unheld.
    const res = await request.post(`/api/release-units/${unit.unit_id}/steps/2/hold`, {
      headers,
      data: { scanned_by: PERSON, station: STATION, note: '   ' },
    });
    expect(res.status()).toBe(422);
    expect((await stationView(request, headers, unit.unit_id)).held).toBe(false);
  });

  const reason = 'Plate cracked on the second form';
  await test.step('Hold with a reason: the advance buttons go, the reason shows', async () => {
    const before = (await flashes(page)).length;
    await page.getByLabel('Why').fill(reason);
    await page.getByRole('button', { name: `Hold batch ${unit.batch_number}` }).click();
    await expect(page.getByTestId('last-scan')).toHaveAttribute('data-outcome', 'held');
    await expect(page.getByTestId('result-sentence')).toContainText(reason);
    await expect(page.getByTestId('station-held-reason')).toContainText(reason);
    await expect(page.getByTestId('scan-arrived')).toHaveCount(0);
    await expect(page.getByTestId('scan-done')).toHaveCount(0);
    await expect.poll(async () => (await flashes(page)).length).toBe(before + 1);
    await shot(page, '07-held-reason');
  });

  await test.step('Release with a note: the advance returns', async () => {
    const release = page.getByTestId('station-release');
    await expect(release).toBeDisabled();
    const before = (await flashes(page)).length;
    await page.getByLabel('Release note').fill('Plate remade and checked');
    await release.click();
    await expect(page.getByTestId('last-scan')).toHaveAttribute('data-outcome', 'released');
    await expect(page.getByTestId('result-sentence')).toContainText('Plate remade and checked');
    await expect(page.getByTestId('station-held')).toHaveCount(0);
    await expect(page.getByTestId('scan-arrived')).toBeEnabled();
    await expect.poll(async () => (await flashes(page)).length).toBe(before + 1);
    await shot(page, '08-released-advance-back');
  });
});
