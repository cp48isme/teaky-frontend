import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import BatchesPage from '../pages/production/BatchesPage';
import BatchPage from '../pages/production/BatchPage';
import type { BatchPage as BatchPageFacts } from '../types/batchPage';
import OrderLinesPanel from '../components/orders/OrderLinesPanel';
import { anOrder } from '../components/orders/__tests__/orderFixture';
import OrderDetailPage from '../pages/portal/OrderDetailPage';
import { EMPTY_BATCH_WAIT, offeredBatchActions } from '../lib/batchActions';
import { PROOF_NOT_NEEDED_CANCELLED, buyerGroupStatus, lineProof, proofSummarySentence } from '../lib/proofStatusCopy';
import type { BatchSummary } from '../types/production';
import type { LineItem } from '../types/order';
import type { ReleaseUnit } from '../types/releaseUnit';

/** Deploy 5 (7 Dec 2026), two defects the operator saw on Deploy 4:
 * 1. Batch 113, holding only a line of the cancelled order ORD-F055E828,
 *    offered Push out, Half batch and Mark done on its Batches card while its
 *    own page said nothing on it can change. The list and the page use one
 *    rule (lib/batchActions) over the server's two sentences.
 * 2. A cancelled order still said "Proof: pending". A cancelled order shows no
 *    live proof state. */

const ONLY_ORDER_CANCELLED = 'The only order on batch 113, ORD-F055E828, was cancelled on 7 Dec 2026. Nothing on it can change.';
const ONE_CANCELLED = 'Batch 113 still carries the cancelled order ORD-F055E828, so it can\'t go to DocketManager. The cancelled order must leave the batch first.';

function batch(over: Partial<BatchSummary> = {}): BatchSummary {
  return {
    unit_id: 'u-113', batch_number: 113, scan_code: 'TK-113', stock: 'BC 120#', channel: 'press_run', used: 1, capacity: 24, blanks: 23, half: false, full: false, orders: 1, lines: 1,
    channels: ['portal'], oldest_line_ref: 'ORD-F055E828', oldest_line_age_seconds: 3600, release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false,
    fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1'], ...over,
  } as BatchSummary;
}

let rows: BatchSummary[] = [];
let pageFacts: BatchPageFacts;
vi.mock('../api/production', () => ({
  getProductionSettings: vi.fn(() => Promise.resolve({ production_view: 'cards' })),
  listBatches: vi.fn(() => Promise.resolve(rows)),
  getBatchPage: vi.fn(() => Promise.resolve(pageFacts)),
  openJobTicket: vi.fn(),
  markHalfBatch: vi.fn(),
  markBatchDone: vi.fn(),
}));
vi.mock('../api/orders', () => ({
  listShopTags: vi.fn(() => Promise.resolve({ tags: [] })),
  listPrinterOrders: vi.fn(() => Promise.resolve([])),
  updateOrder: vi.fn(),
  getMyOrder: vi.fn(() => Promise.resolve(buyerOrder)),
}));
vi.mock('../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../api/shipping', () => ({ getTrackingInfo: vi.fn() }));
vi.mock('../contexts/CartContext', () => ({ useCart: () => ({ addItem: vi.fn() }) }));
vi.mock('../contexts/PortalContext', () => ({ usePortalContext: () => ({ products: [] }) }));
vi.mock('../lib/roles', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/roles')>()), isShadowReader: () => false, currentUserId: () => 'u-me' }));

function mountList() {
  return render(
    <MemoryRouter initialEntries={['/production/batches']}>
      <Routes>
        <Route path="/production/batches" element={<BatchesPage readOnly={false} />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('the Batches list offers what the batch page offers (one rule)', () => {
  it('a batch whose only order is cancelled: no Push out, Half batch or Mark done on its card, and the sentence', async () => {
    rows = [batch({ changes_refused: ONLY_ORDER_CANCELLED, push_refused: ONLY_ORDER_CANCELLED })];
    mountList();
    expect(await screen.findByTestId('card-changes-refused')).toHaveTextContent(ONLY_ORDER_CANCELLED);
    expect(screen.queryByRole('button', { name: /Push out/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Half batch/ })).toBeNull();
    expect(screen.queryByTestId('mark-done')).toBeNull();
  });

  it('a batch carrying one cancelled order among live ones: no Push out or Half batch; Mark done stays, as on the page', async () => {
    rows = [batch({ orders: 2, used: 2, push_refused: ONE_CANCELLED, changes_refused: null })];
    mountList();
    expect(await screen.findByTestId('card-push-refused')).toHaveTextContent(ONE_CANCELLED);
    expect(screen.queryByRole('button', { name: /Push out/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Half batch/ })).toBeNull();
    expect(screen.getByTestId('mark-done')).toBeInTheDocument();
  });

  it('nothing refused: the card offers Push out, Half batch and Mark done as before', async () => {
    rows = [batch()];
    mountList();
    expect(await screen.findByRole('button', { name: /Push out with 23 empty positions/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Half batch/ })).toBeInTheDocument();
    expect(screen.getByTestId('mark-done')).toBeInTheDocument();
    expect(screen.queryByTestId('card-changes-refused')).toBeNull();
    expect(screen.queryByTestId('card-push-refused')).toBeNull();
  });

  it('an empty open batch: the card reads "empty: it will take the next matching line" and offers no Push out, Half batch or Mark done', async () => {
    rows = [batch({ used: 0, lines: 0, orders: 0, blanks: 24, line_item_ids: [], empty: true, path: { step: 'batched', since: null, waiting_on: [{ what: 'a push-out', since: null, on_whom: 'a person' }] } })];
    mountList();
    expect(await screen.findByTestId('batch-card-path-waiting')).toHaveTextContent(EMPTY_BATCH_WAIT);
    expect(screen.queryByText(/waits on a push-out/)).toBeNull();
    expect(screen.queryByRole('button', { name: /Push out/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Half batch/ })).toBeNull();
    expect(screen.queryByTestId('mark-done')).toBeNull();
  });

  it('an empty open batch: the batch page reads the same and offers no Push out or Mark done (the same rule)', async () => {
    const empty = batch({ used: 0, lines: 0, orders: 0, blanks: 24, line_item_ids: [], empty: true, path: { step: 'batched', since: null, waiting_on: [{ what: 'a push-out', since: null, on_whom: 'a person' }] } });
    pageFacts = { summary: empty, lines: [], job_ticket: null, sheet: null, lines_with_art: 0, docket_send_enabled: false, docket_host: null, audit: [], changes_refused: null, push_refused: null } as unknown as BatchPageFacts;
    render(
      <MemoryRouter initialEntries={['/production/batches/u-113']}>
        <Routes>
          <Route path="/production/batches/:unitId" element={<BatchPage readOnly={false} />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('batch-path-waiting')).toHaveTextContent(EMPTY_BATCH_WAIT);
    expect(screen.queryByTestId('push-out')).toBeNull();
    expect(screen.queryByTestId('mark-done')).toBeNull();
    expect(screen.queryByTestId('propose-short-run')).toBeNull();
    expect(offeredBatchActions(empty, pageFacts)).toEqual(offeredBatchActions(empty, empty));
  });

  it('offeredBatchActions: every change refused offers nothing; a refused push offers only Mark done and a hold', () => {
    const none = offeredBatchActions(batch(), { changes_refused: ONLY_ORDER_CANCELLED });
    expect(none).toMatchObject({ pushOut: false, halfBatch: false, proposeShortRun: false, markDone: false, deskHold: false });
    expect(none.refused).toEqual({ changes: ONLY_ORDER_CANCELLED, push: ONLY_ORDER_CANCELLED });
    expect(offeredBatchActions(batch(), { push_refused: ONE_CANCELLED })).toMatchObject({ pushOut: false, halfBatch: false, proposeShortRun: false, markDone: true, deskHold: true });
    expect(offeredBatchActions(batch(), {})).toMatchObject({ empty: false, pushOut: true, halfBatch: true, proposeShortRun: true, markDone: true, deskHold: true });
    expect(offeredBatchActions(batch({ used: 0, empty: true }), {})).toMatchObject({ empty: true, pushOut: false, halfBatch: false, proposeShortRun: false, markDone: false, deskHold: false });
  });
});

const pendingLine = { id: 'l1', product_id: 'p1', product_name: 'Parking Passes', quantity: 1000, unit_price: 0.07, line_total: 70, size: null, color: null, needs_proof: true, proof_status: 'pending' } as unknown as LineItem;
let buyerOrder: Record<string, unknown> = {};

describe('a cancelled order shows no live proof state', () => {
  it('lineProof: pending, withdrawn, rejected and unset read "not needed — the order was cancelled"; approved stays approved', () => {
    for (const status of ['pending', 'withdrawn', 'rejected', 'changes_requested', null]) {
      expect(lineProof('cancelled', status, 'needed')).toEqual({ words: PROOF_NOT_NEEDED_CANCELLED, tone: 'closed' });
    }
    expect(lineProof('cancelled', 'approved', 'needed')).toEqual({ words: 'approved', tone: 'approved' });
    expect(lineProof('submitted', 'pending', 'needed')).toEqual({ words: 'pending', tone: 'waiting' });
    expect(lineProof('submitted', null, 'needed')).toEqual({ words: 'needed', tone: 'waiting' });
  });

  it('the staff order page: no "Proof: pending" on a cancelled order', () => {
    const order = anOrder({ status: 'cancelled' });
    render(<OrderLinesPanel order={order} />);
    expect(screen.queryByText('Proof: pending')).toBeNull();
    expect(screen.getByTestId('line-proof')).toHaveTextContent(`Proof: ${PROOF_NOT_NEEDED_CANCELLED}`);
  });

  it('the buyer order page: no "Proof: pending" on a cancelled order, and its group reads "Cancelled."', async () => {
    buyerOrder = {
      id: 'o1', order_number: 'ORD-F055E828', status: 'cancelled', payment_method: 'invoice', subtotal: 70, shipping_cost: 0, tax_amount: 0, total: 70,
      po_number: null, notes: null, tracking_number: null, production_status: null,
      shipping_address: { name: 'Front Desk', line1: '325 Ward Pkwy', city: 'Kansas City', state: 'MO', postal_code: '64112', country: 'US' }, line_items: [pendingLine],
      release_units: [{ id: 's1', kind: 'shipment', ordinal: 1, holds: [{ id: 'h1', reason: 'awaiting_proof', cleared_at: null }], frozen_at: null, cancelled_at: null, line_item_ids: ['l1'] }],
    };
    render(
      <MemoryRouter initialEntries={['/p/raphael/orders/o1']}>
        <Routes>
          <Route path="/p/:slug/orders/:orderId" element={<OrderDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('line-proof')).toHaveTextContent(`Proof: ${PROOF_NOT_NEEDED_CANCELLED}`);
    expect(screen.queryByText(/Proof: pending/)).toBeNull();
    expect(screen.getByTestId('buyer-group-status')).toHaveTextContent('Cancelled.');
    expect(screen.queryByText(/Waiting for your proof/)).toBeNull();
  });

  it('the printer-side group summary says no proof count on a cancelled order', () => {
    expect(proofSummarySentence([pendingLine], true)).toBeNull();
    expect(proofSummarySentence([pendingLine])).toBe('Proofs: 1 waiting (Parking Passes).');
    const live = { holds: [], frozen_at: null, cancelled_at: null } as unknown as ReleaseUnit;
    expect(buyerGroupStatus(live, [pendingLine], true)).toBe('Cancelled.');
  });
});
