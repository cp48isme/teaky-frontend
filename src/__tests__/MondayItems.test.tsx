import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { holdSentence, unitHeadline, unitStateLabel } from '../lib/releaseUnitCopy';
import { holdWords, orderStatusWords, releaseStateWords, unitKindWords } from '../lib/orderWords';
import { KEEP_SCANNING_KEY, REPEAT_MS, isNewRead, keepScanningOn, setKeepScanning } from '../lib/keepScanning';
import { docketWebhookUrl } from '../lib/roles';
import { todayCounts } from '../components/dashboard/TodayOnTheFloor';
import PlaceWaitingNow, { placedSentence } from '../components/production/PlaceWaitingNow';
import PriceAnswer, { priceIsValid, pricedSentence } from '../components/production/PriceAnswer';
import CameraScan, { type Decoder } from '../components/production/CameraScan';
import ReleaseUnitsPanel, { FACT_HOLD_REASONS } from '../components/orders/ReleaseUnitsPanel';
import { ROLE_GETS } from '../pages/settings/TeamPage';
import WhereaboutsPage from '../pages/production/WhereaboutsPage';
import { Route, Routes } from 'react-router-dom';
import { rowsFromOrders } from '../pages/production/AllChannelOrdersPage';
import * as production from '../api/production';
import * as client from '../api/client';
import type { ReleaseUnit, ReleaseUnitHold } from '../types/releaseUnit';
import type { BatchSummary } from '../types/production';
import type { HeldQueueEntry } from '../types/releaseUnit';
import type { Order } from '../types/order';

/** MONDAY items of the usability read (5 Dec 2026), one block each; the floor
 * items (M2, M6) are in pages/production/__tests__/MondayFloor.test.tsx. */

vi.mock('../api/whereabouts', () => ({
  getOrderWhereabouts: vi.fn(() =>
    Promise.resolve({ order_id: 'ord-9', order_ref: 'PO-9', order_number: 'ORD-9', channel: 'taylor', customer: 'Sprouts', business_entity: 'SSUS', placed_at: '2026-12-05T12:00:00Z', status: 'in_production', release_state: 'needs_human', tags: [], lines: [], units: [], pushes: [], shipped: null, last_scan: null, waiting_on: [], path: null }),
  ),
}));
vi.mock('../api/production', async (importOriginal) => ({ ...(await importOriginal<typeof import('../api/production')>()), placeWaitingLines: vi.fn() }));

afterEach(() => {
  vi.restoreAllMocks();
  try {
    window.localStorage.removeItem(KEEP_SCANNING_KEY);
  } catch {
    /* none */
  }
});

const ref = (kind: string, value: string) => ({ id: `r-${kind}`, system: 'docketmanager', kind, value, is_identity: kind === 'order_number', source: 'push_response', asserted_by_id: null, asserted_at: '2026-12-05T00:00:00Z' });
const unit = (over: Partial<ReleaseUnit> = {}): ReleaseUnit =>
  ({
    id: 'u1', organization_id: 'o', portal_id: 'p', source_order_id: 'ord', kind: 'production', formation: 'gang', channel: 'press_run', ordinal: 12,
    partition_key: null, release_state: null, release_attempts: 0, released_at: null, released_by_id: null, frozen_at: null, reference: 'PR-12',
    references: [], subtotal: '0', freight: '0', tax: '0', total: '0', cancelled_at: null, cancel_reason: null, line_item_ids: [], holds: [],
    created_at: '2026-12-05T00:00:00Z', updated_at: '2026-12-05T00:00:00Z', ...over,
  }) as ReleaseUnit;
const hold = (reason: string): ReleaseUnitHold =>
  ({ id: `h-${reason}`, reason, line_item_id: null, case_key: null, detail: null, opened_at: '2026-12-05T00:00:00Z', opened_by: 'planner', cleared_at: null, cleared_by_id: null, cleared_how: null, evidence_kind: null, evidence_note: null, answer: null, prior_decision: null }) as unknown as ReleaseUnitHold;

describe('M1: an un-pushed press-run batch is in its batch, not "sent at placement"', () => {
  it('names its batch until it has a Docket number', () => {
    expect(unitStateLabel(unit())).toBe('In batch 12, not pushed out');
    expect(unitHeadline(unit())).toBe('In batch 12, not pushed out.');
    expect(unitStateLabel(unit({ references: [ref('order_number', '85999')] as never }))).toBe('Pushed out · Docket 85999');
  });
  it('a single job with no release state and no Docket number reads not sent', () => {
    expect(unitStateLabel(unit({ formation: 'single' }))).toBe('Not sent to DocketManager');
  });
});

describe('M3: an invitation never defaults to a role and says what the role gets', () => {
  // Clayton's words (8 Dec 2026, 14:30 and 21:36) for Desk and printer admin; the Floor line unchanged.
  it("every role has a sentence; Floor, Desk and printer admin are their exact words; no other role is promised the floor or batches", () => {
    for (const role of ['floor_worker', 'order_desk', 'printer_admin', 'store_creator', 'sales_rep', 'sales_team_lead', 'billing_contact', 'portal_admin', 'sub_portal_admin']) expect(ROLE_GETS[role]).toBeTruthy();
    expect(ROLE_GETS.floor_worker).toBe('Uses the floor page on a station phone: scans batches in and out of each step, holds a batch with a note, and releases a hold placed on the floor. No orders, prices or settings.');
    expect(ROLE_GETS.order_desk).toBe("Works the orders, batches and held work: answers and releases holds, pushes batches out, corrects orders, and keeps products and stock up to date. Settling tax, reopening a batch, cancelling an order (the desk can propose to Void one instead; a second person approves), the team, MIS settings, settings, DocketManager numbers and QuickBooks stay with the shop's admin.");
    expect(ROLE_GETS.printer_admin).toBe('Runs the shop: everything the desk does, plus settling tax, reopening a batch, cancelling an order, the team, settings, MIS settings, DocketManager numbers and QuickBooks.');
    for (const role of Object.keys(ROLE_GETS).filter((r) => !['floor_worker', 'order_desk', 'printer_admin'].includes(r))) expect(ROLE_GETS[role]).not.toMatch(/floor|batches/);
  });
});

describe('M4: the Dashboard opens on today for a shop with a floor', () => {
  it('counts open, full-and-waiting, held and pushed out today', () => {
    const now = new Date('2026-12-07T15:00:00');
    const b = (over: Partial<BatchSummary>): BatchSummary => ({ unit_id: 'x', full: false, cancelled: false, marked_done_at: null, docket_number: null, release_state: null, released_at: null, ...over }) as BatchSummary;
    const counts = todayCounts(
      [b({}), b({ full: true }), b({ docket_number: '1', released_at: '2026-12-07T09:00:00' }), b({ docket_number: '2', released_at: '2026-12-04T09:00:00' }), b({ cancelled: true }), b({ marked_done_at: 'x' })],
      [{} as HeldQueueEntry, {} as HeldQueueEntry],
      now,
    );
    expect(counts).toEqual({ open: 2, readyToPush: 1, held: 2, pushedToday: 1 });
  });
});

describe('M5: "Keep scanning" keeps the camera open', () => {
  it('is off by default and when storage throws; on is kept on this device', () => {
    expect(keepScanningOn()).toBe(false);
    expect(keepScanningOn({ getItem: () => { throw new Error('blocked'); } })).toBe(false);
    expect(setKeepScanning(true)).toBe(true);
    expect(keepScanningOn()).toBe(true);
  });
  it('the same ticket still in view is not read twice; a new one is', () => {
    expect(isNewRead(null, 'A', 0)).toBe(true);
    expect(isNewRead({ text: 'A', at: 0 }, 'A', REPEAT_MS - 1)).toBe(false);
    expect(isNewRead({ text: 'A', at: 0 }, 'B', 10)).toBe(true);
    expect(isNewRead({ text: 'A', at: 0 }, 'A', REPEAT_MS)).toBe(true);
  });
  it('with it on, two tickets are handed on and the camera stays open', async () => {
    Object.defineProperty(window.navigator, 'mediaDevices', { value: { getUserMedia: vi.fn() }, configurable: true });
    setKeepScanning(true);
    let deliver: (text: string) => void = () => undefined;
    const stop = vi.fn();
    const decoder: Decoder = { start: vi.fn(async (_video, onText) => { deliver = onText; return { stop }; }) };
    const onScanned = vi.fn();
    render(<CameraScan onScanned={onScanned} loadDecoder={() => Promise.resolve(decoder)} />);
    expect(screen.getByTestId('camera-keep-scanning')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('camera-open'));
    await waitFor(() => expect(screen.getByTestId('camera-scan')).toHaveAttribute('data-state', 'scanning'));
    deliver('7K3M9QXZ');
    deliver('7K3M9QXZ');
    deliver('8A2B3C4D');
    expect(onScanned.mock.calls.map((c) => c[0])).toEqual(['7K3M9QXZ', '8A2B3C4D']);
    expect(stop).not.toHaveBeenCalled();
    expect(screen.getByTestId('camera-scan')).toHaveAttribute('data-state', 'scanning');
    Object.defineProperty(window.navigator, 'mediaDevices', { value: undefined, configurable: true });
  });
});

describe('M7 and M8 on Where did it go', () => {
  it('links to the order page, and the header reads in words', async () => {
    render(
      <MemoryRouter initialEntries={['/production/orders/ord-9/whereabouts']}>
        <Routes>
          <Route path="/production/orders/:orderId/whereabouts" element={<WhereaboutsPage readOnly={false} />} />
        </Routes>
      </MemoryRouter>,
    );
    const link = await screen.findByTestId('open-the-order');
    expect(link).toHaveAttribute('href', '/production/orders/ord-9');
    expect(link).toHaveTextContent('Open the order');
    expect(document.body.textContent).toContain('In production');
    expect(document.body.textContent).toContain('Check DocketManager');
    expect(document.body.textContent).not.toMatch(/in_production|needs_human/);
  });
});

describe('M8: one word map; stock and price holds go to their own control', () => {
  it('statuses, release states, kinds and holds read in words', () => {
    expect(orderStatusWords('in_production')).toBe('In production');
    expect(orderStatusWords('a_new_code')).toBe('Status not known');
    expect(releaseStateWords('needs_human')).toBe('Check DocketManager');
    expect(unitKindWords('production')).toBe('Batch or job');
    expect(holdWords('ship_to_unparsed')).toBe('Ship-to address unreadable');
    expect(holdSentence(hold('ship_to_unparsed'))).toBe('Ship-to address unreadable');
  });

  const order = { id: 'ord', line_items: [] } as unknown as Order;
  const mount = (reason: string) =>
    render(
      <MemoryRouter>
        <ReleaseUnitsPanel order={order} units={[unit({ kind: 'shipment', formation: 'split', holds: [hold(reason)] })]} onChanged={async () => undefined} />
      </MemoryRouter>,
    );

  it.each(['stock_unknown', 'needs_price'])('%s: answered on Held, no note-only Clear here', (reason) => {
    mount(reason);
    expect(screen.getByTestId(`answer-on-held-${reason}`)).toBeInTheDocument();
    expect(screen.queryByText(/clear this hold/)).toBeNull();
  });

  it.each([...FACT_HOLD_REASONS])('S3, %s: shows what is needed, never a note-only Clear', (reason) => {
    mount(reason);
    expect(screen.getByTestId(`fact-hold-${reason}`)).toBeInTheDocument();
    expect(screen.queryByText(/clear this hold/)).toBeNull();
  });

  it('S3: over capacity and a person hold keep the note Clear', () => {
    for (const reason of ['exceeds_capacity', 'person_hold']) {
      const { unmount } = mount(reason);
      expect(screen.getByText('Record the decision and clear this hold')).toBeInTheDocument();
      unmount();
    }
  });
});

describe('M9: a price field on the Held card', () => {
  it('validates the price and posts it with the evidence', async () => {
    expect(priceIsValid('12.50')).toBe(true);
    expect(priceIsValid('0')).toBe(false);
    expect(priceIsValid('12.505')).toBe(false);
    expect(pricedSentence('12.5')).toBe('Priced at $12.50 a pack.');
    const request = vi.spyOn(client, 'apiRequest').mockResolvedValue({} as never);
    const answered = vi.fn();
    render(<PriceAnswer unitId="u1" holdId="h1" onAnswered={answered} />);
    expect(screen.getByTestId('price-save')).toBeDisabled();
    await userEvent.type(screen.getByTestId('price-input'), '12.50');
    await userEvent.type(screen.getByTestId('price-note'), 'Jeni by email, 5 Dec');
    await userEvent.click(screen.getByTestId('price-save'));
    await waitFor(() => expect(answered).toHaveBeenCalled());
    expect(request).toHaveBeenCalledWith('/release-units/u1/holds/h1/price', { method: 'POST', body: JSON.stringify({ unit_price: '12.50', evidence_kind: 'email', evidence_note: 'Jeni by email, 5 Dec' }) });
    expect(screen.getByTestId('price-result')).toHaveTextContent('Priced at $12.50 a pack.');
  });
});

describe('M10: stocked-goods lines on All Channel Orders', () => {
  it('read "Stocked goods · pick and pack" with no stock to be unknown', () => {
    const order = { id: 'o', order_number: 'ORD-1', po_number: 'PO-1', placed_at: '2026-12-05T12:00:00Z', channel: 'standard', tags: [], line_items: [{ id: 'l1', product_name: 'Robes', product_sku: 'R', quantity: 1, pack_size: 1, lane: 'stocked_goods' }] } as unknown as Order;
    const [row] = rowsFromOrders([order], [], new Date('2026-12-05T13:00:00Z'));
    expect(row.status).toBe('Stocked goods · pick and pack');
    expect(row.stock).toBe('');
  });
});

describe('M11: "Place waiting lines now"', () => {
  it('runs the placer, says what it did, and re-reads the batches', async () => {
    vi.mocked(production.placeWaitingLines).mockResolvedValue({ units_created: 0, placements_added: 3, placements_removed: 0, lines_placed: 3, lines_returned_to_pool: 0, holds_opened: 0, holds_closed: 0, full_units: 1, changed: true });
    const placed = vi.fn();
    render(<PlaceWaitingNow onPlaced={placed} />);
    await userEvent.click(screen.getByTestId('place-waiting-now'));
    expect(await screen.findByTestId('place-waiting-result')).toHaveTextContent('3 waiting lines placed · 1 batch now full.');
    expect(placed).toHaveBeenCalled();
    expect(placedSentence({ units_created: 0, placements_added: 0, placements_removed: 0, lines_placed: 0, lines_returned_to_pool: 0, holds_opened: 0, holds_closed: 0, full_units: 0, changed: false })).toMatch(/^Nothing new to place/);
  });
});

describe('M12: the webhook address carries the shop id', () => {
  it('never shows a placeholder', () => {
    expect(docketWebhookUrl('https://app.teaky.example', 'org-123')).toBe('https://app.teaky.example/webhooks/docketmanager/org-123');
    expect(docketWebhookUrl('https://app.teaky.example', 'org-123')).not.toContain('{');
    expect(docketWebhookUrl('https://app.teaky.example', null)).toBe('');
  });
});
