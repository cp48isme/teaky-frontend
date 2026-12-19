import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import BatchPage, { auditText, pushable } from '../BatchPage';
import { pastPushOut } from '../../../lib/batchesList';
import { ARRIVAL_SENTENCE, arrivalText, channelLabel, lastTaylorPull, rowsFromOrders, rowsFromTaylor } from '../AllChannelOrdersPage';
import { resultText } from '../PushOutConfirmPage';
import { REASONS, reasonMeta } from '../../../lib/held';
import { describeSync } from '../../../lib/misSyncCopy';
import { RECORDED_NOT_SENT, RECORD_AGAIN, WHERE_TO_TURN_ON, latestRecordedNotSent, recordedNotSentBadge } from '../../../lib/recordedNotSent';
import type { BatchPage as BatchPageFacts, BatchPageAuditEntry } from '../../../types/batchPage';
import type { Order } from '../../../types/order';
import type { TaylorPoolLine, TaylorPull } from '../../../types/production';
import { ShopTimezoneForTests } from '../../../contexts/ShopTimezoneContext';

/** Demo fixes for Andrew's walk, Mon 7 Dec 2026 (dispatch 5 Dec).
 * D1: a push-out with sending off reads "Recorded, not sent", the batch badge
 * names when and who, the batch stays pushable, and the button reads "Record
 * again (sending is off)"; the setting's name never renders.
 * D2: each All Channel Orders row's channel is the order's own source; the
 * header says truly how orders arrive and when Taylor was last pulled.
 * D3: every hold reason has a plain title and a one-line next step. */

const notSent = (id: string, timestamp: string, extra: Partial<BatchPageAuditEntry> = {}): BatchPageAuditEntry => ({
  id,
  timestamp,
  action: 'docket_send_attempted',
  user_id: 'u-andrew',
  user_name: 'Andrew Hanlin',
  details: { outcome: 'not_sent', sent: false, reason: 'docket_send_enabled is false for this shop; the payload was built and recorded, nothing was sent', docket_send_enabled: false, pushed_out_by: 'user:u-andrew' },
  ...extra,
});

const facts: BatchPageFacts = {
  summary: {
    unit_id: 'u-101', batch_number: 101, scan_code: 'TK-101', business_entities: ['SSUS'], tags: [], stock: 'BC 120#', channel: 'press_run', used: 24, capacity: 24, blanks: 0, half: false, full: true, orders: 3, lines: 8,
    channels: ['taylor'], oldest_line_ref: 'W7001', oldest_line_age_seconds: 3600, release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, marked_done_at: null, marked_done_by_id: null,
    fill_candidates: [], fillable_slots: 0, line_item_ids: [],
  },
  lines: [],
  job_ticket: null,
  sheet: null,
  lines_with_art: 0,
  docket_send_enabled: false,
  docket_host: null,
  // An old row as production stores it: the raw reason the screen must never show.
  audit: [notSent('a2', '2026-12-05T20:02:00Z'), notSent('a1', '2026-12-04T15:00:00Z', { user_name: null, user_id: null })],
};

vi.mock('../../../api/production', () => ({
  getBatchPage: vi.fn(() => Promise.resolve(facts)),
  openJobTicket: vi.fn(() => Promise.resolve()),
  markBatchDone: vi.fn(),
}));
vi.mock('../../../api/orders', () => ({ listShopTags: vi.fn(() => Promise.resolve({ tags: [] })), listPrinterOrders: vi.fn(() => Promise.resolve([])), updateOrder: vi.fn() }));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../lib/roles', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../lib/roles')>()), isShadowReader: () => false, currentUserId: () => 'u-me' }));

// Shop-local dates (9 Dec 2026): these expectations were written on the test
// runner's clock; the zone is passed so they read exactly as before.
const RUNNER_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;


// Shop-local dates (9 Dec 2026): the page's expectations hold for any zone,
// so a fixed one is given; null mounts with no zone, as on first load.
function mountBatch(zone: string | null = 'America/Chicago') {
  const page = (
    <MemoryRouter initialEntries={['/production/batches/u-101']}>
      <Routes>
        <Route path="/production/batches/:unitId" element={<BatchPage />} />
      </Routes>
    </MemoryRouter>
  );
  return render(zone ? <ShopTimezoneForTests zone={zone}>{page}</ShopTimezoneForTests> : page);
}

describe('D1: a push-out with sending off', () => {
  it('the result line reads "Recorded, not sent…", and the line on where to turn it on is plain', () => {
    const result = { unit_id: 'u-101', attempted_at: 'now', sent: false, docket_send_enabled: false, docket_number: null, needs_human: false, reason: 'Recorded, not sent. Sending to DocketManager is off for this shop.', release_state: null, payload_sha256: 'abc' };
    expect(resultText(result)).toBe('Recorded, not sent. Sending to DocketManager is off for this shop.');
    expect(resultText({ ...result, reason: 'docket_send_enabled is false' })).toBe(RECORDED_NOT_SENT);
    expect(WHERE_TO_TURN_ON).toBe('Teaky support turns sending on for this shop when DocketManager is ready.');
  });

  it('the batch shows a "Recorded, not sent" badge with the time and who did it (the latest record)', async () => {
    const latest = latestRecordedNotSent(facts.audit);
    expect(latest?.id).toBe('a2');
    const now = new Date('2026-12-05T23:00:00Z');
    const at = new Date('2026-12-05T20:02:00Z');
    const hhmm = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
    expect(recordedNotSentBadge(latest!, null, RUNNER_ZONE, now)).toBe(`Recorded, not sent · ${hhmm} · by Andrew Hanlin`);
    expect(recordedNotSentBadge({ ...latest!, user_name: null, user_id: null }, null, RUNNER_ZONE, now)).toMatch(/· by the system$/);
    mountBatch();
    expect(await screen.findByTestId('recorded-not-sent')).toHaveTextContent(/^Recorded, not sent · .+ · by Andrew Hanlin$/);
  });

  it('with no zone known, the badge carries no time, never the browser\'s clock', async () => {
    mountBatch(null);
    const badge = await screen.findByTestId('recorded-not-sent');
    expect(badge.textContent).toBe('Recorded, not sent · by Andrew Hanlin');
    expect(badge.textContent).not.toMatch(/\d\d:\d\d/);
    expect(badge.textContent).not.toMatch(/Dec/);
  });

  it('the batch does not read as pushed and stays pushable; its button reads "Record again (sending is off)"', async () => {
    mountBatch();
    const button = await screen.findByTestId('push-out');
    expect(button).toHaveTextContent(RECORD_AGAIN);
    expect(RECORD_AGAIN).toBe('Record again (sending is off)');
    expect(screen.getByTestId('batch-state')).not.toHaveTextContent(/pushed out/i);
  });

  it('with sending on, the button is Push out again, whatever was recorded before', async () => {
    facts.docket_send_enabled = true;
    try {
      mountBatch();
      expect(await screen.findByTestId('push-out')).toHaveTextContent(/^Push out$/);
    } finally {
      facts.docket_send_enabled = false;
    }
  });

  it('docket_send_enabled never renders as text: not in the page, the badge or the audit trail', async () => {
    const { container } = mountBatch();
    await screen.findByTestId('recorded-not-sent');
    expect(container.textContent).not.toMatch(/docket_send_enabled/);
    expect(container.textContent).not.toMatch(/not_sent/);
    for (const entry of facts.audit) expect(auditText(entry, null)).not.toMatch(/docket_send_enabled|not_sent/);
  });
});

const order = (channel: Order['channel'], id: string): Order =>
  ({
    id, order_number: `ORD-${id}`, portal_id: 'p', user_id: 'u', organization_id: 'o', status: 'confirmed', payment_status: 'pending', payment_method: null, channel,
    po_number: `PO-${id}`, placed_at: '2026-12-05T12:00:00Z', created_at: '2026-12-05T12:00:00Z', tags: [],
    line_items: [{ id: `li-${id}`, product_name: 'Business cards', product_sku: 'BC', quantity: 1, pack_size: 250, lane: 'press_run' }],
  }) as unknown as Order;

describe("D2: All Channel Orders, each row from its order's own source", () => {
  it('a Taylor order reads "Taylor ProCure"; portal, PageDNA and Inspire orders read as theirs', () => {
    const rows = rowsFromOrders([order('taylor', '1'), order('standard', '2'), order('managed', '3'), order('pagedna', '4'), order('inspire', '5'), order(undefined, '6')], [], new Date('2026-12-05T13:00:00Z'));
    expect(rows.map((r) => r.channel)).toEqual(['Taylor ProCure', 'RGI portal', 'RGI portal', 'PageDNA', 'Inspire', 'RGI portal']);
    expect(channelLabel('taylor')).toBe('Taylor ProCure');
  });

  it('a Taylor pool line not yet written as an order reads "Taylor ProCure" too', () => {
    const line = { id: 't1', po: 'SS275710', line_no: 1, customer: 'Sprouts', product: 'BC', quantity: 1, pack: 250, cards: 250, stock: '', lane: 'press_run', received_at: '2026-11-16T19:26:32Z', source_created_at: '2026-11-16T19:00:00Z', canonical_state: 'pending', art_state: 'ok' } as unknown as TaylorPoolLine;
    expect(rowsFromTaylor([line], new Date('2026-12-05T13:00:00Z'))[0].channel).toBe('Taylor ProCure');
  });

  it('the header says how orders arrive, then the last pull with its time and order count', () => {
    const pulls: TaylorPull[] = [
      { id: 'p3', trigger: 'manual', status: 'session_expired', started_at: '2026-11-20T10:00:00Z', finished_at: '2026-11-20T10:00:05Z', orders_seen: 0 },
      { id: 'p2', trigger: 'manual', status: 'ok', started_at: '2026-11-16T19:20:00Z', finished_at: '2026-11-16T19:26:32Z', orders_seen: 316 },
      { id: 'p1', trigger: 'manual', status: 'ok', started_at: '2026-11-11T10:00:00Z', finished_at: '2026-11-11T10:05:00Z', orders_seen: 369 },
    ];
    const last = lastTaylorPull(pulls);
    expect(last?.id).toBe('p2');
    expect(ARRIVAL_SENTENCE).toBe("Portal orders arrive as they're placed. Taylor orders arrive when pulled.");
    expect(arrivalText(last, RUNNER_ZONE)).toMatch(/^Portal orders arrive as they're placed\. Taylor orders arrive when pulled\. Last pull Nov 16 \d\d:\d\d · 316 orders\.$/);
  });

  it('with no pull that brought orders back, the header says "No Taylor pull yet."', () => {
    expect(arrivalText(lastTaylorPull([]), RUNNER_ZONE)).toBe("Portal orders arrive as they're placed. Taylor orders arrive when pulled. No Taylor pull yet.");
    expect(arrivalText(lastTaylorPull([{ id: 'x', trigger: 'manual', status: 'failed', started_at: '2026-11-20T10:00:00Z', finished_at: null, orders_seen: 0 }]), RUNNER_ZONE)).toMatch(/No Taylor pull yet\.$/);
  });

  it('when the pulls cannot be read, the header claims nothing about them', () => {
    expect(arrivalText(undefined, RUNNER_ZONE)).toBe(ARRIVAL_SENTENCE);
  });
});

/** Every value of the backend's HoldReason (src/teaky_print_portal/models/enums/release.py, read 5 Dec 2026). */
const HOLD_REASONS = [
  'awaiting_proof', 'lead_time_band_missing', 'batch_pending', 'person_hold', 'stock_unknown', 'stock_mixed', 'exceeds_capacity',
  'art_missing', 'art_ambiguous', 'art_preflight', 'class_unknown', 'needs_price', 'ship_to_incomplete', 'ship_to_unparsed', 'needs_config',
];

describe('D3: every hold reason has a plain title and a next step', () => {
  it.each(HOLD_REASONS)('%s: the card title is words, never the code; the next step says what to do', (reason) => {
    const meta = reasonMeta(reason);
    expect(REASONS[reason], `no entry for ${reason}`).toBeDefined();
    expect(meta.title).not.toBe(reason);
    expect(meta.title).not.toMatch(/_/);
    expect(meta.nextStep.length).toBeGreaterThan(10);
    expect(meta.nextStep).not.toMatch(/_/);
  });

  it('a reason the table does not know yet still reads in words', () => {
    expect(reasonMeta('brand_new_reason').title).toBe('On hold');
  });
});

describe('W7: a batch past push-out is never "Next to push" and offers no Push out', () => {
  const base = facts.summary;
  it.each([
    ['in production (its route started), no Docket number: batch 101', { path: { step: 'in_production', since: null, waiting_on: [] } }],
    ['pushed out by its path', { path: { step: 'pushed_out', since: null, waiting_on: [] } }],
    ['a Docket number', { docket_number: '87300' }],
    ['released', { release_state: 'released' }],
  ])('%s', (_label, change) => {
    const batch = { ...base, ...change } as typeof base;
    expect(pastPushOut(batch)).toBe(true);
    expect(pushable(batch)).toBe(false);
  });

  it('bead mnno: a batch pushed out on its path only because it was recorded with sending off is not past push-out (the gate is unchanged)', () => {
    const recorded = { ...base, path: { step: 'pushed_out', since: null, waiting_on: [{ what: 'a send to DocketManager (recorded, not sent)', since: null, on_whom: 'a person' }], recorded_not_sent: true } } as typeof base;
    expect(pastPushOut(recorded)).toBe(false);
    expect(pushable(recorded)).toBe(true);
  });

  it('a batched batch, not yet pushed, is open and pushable', () => {
    const batch = { ...base, path: { step: 'batched', since: null, waiting_on: [] } } as typeof base;
    expect(pastPushOut(batch)).toBe(false);
    expect(pushable(batch)).toBe(true);
  });
});

describe('D0: the order page words a push recorded while sending is off', () => {
  it('not_sent reads "Recorded, not sent, and no production unit was formed", says where sending is turned on, and is not a failure', () => {
    const d = describeSync({ last_sync_status: 'not_sent', error_message: null, dm_order_id: null } as never);
    expect(d.headline).toBe('Recorded, not sent, and no production unit was formed. Sending to DocketManager is off for this shop.');
    expect(d.next).toBe('Teaky support turns sending on for this shop when DocketManager is ready.');
    expect(d.tone).not.toBe('failed');
    expect(`${d.headline} ${d.next}`).not.toMatch(/not_sent|docket_send_enabled/);
  });
});
