import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import BatchesPage from '../pages/production/BatchesPage';
import BatchPage from '../pages/production/BatchPage';
import type { BatchPage as BatchPageFacts } from '../types/batchPage';
import OrderLinesPanel from '../components/orders/OrderLinesPanel';
import { anOrder } from '../components/orders/__tests__/orderFixture';
import { EMPTY_BATCH_WAIT, nextToPush, offeredBatchActions } from '../lib/batchActions';
import { PROOF_NOT_NEEDED_CANCELLED, lineProof, proofSummarySentence } from '../lib/proofStatusCopy';
import type { BatchSummary } from '../types/production';
import { serverEmpty, serverEveryOrderCancelled, serverOpen } from './fixtures/batchState';
import type { LineItem } from '../types/order';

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
  const used = over.used ?? 1;
  return {
    ...serverOpen(used, over.capacity ?? 24),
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
}));
vi.mock('../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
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
    rows = [batch({ changes_refused: ONLY_ORDER_CANCELLED, push_refused: ONLY_ORDER_CANCELLED, ...serverEveryOrderCancelled() })];
    mountList();
    await userEvent.selectOptions(await screen.findByRole('combobox'), 'cancelled');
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
    rows = [batch({ used: 0, lines: 0, orders: 0, blanks: 24, line_item_ids: [], empty: true, ...serverEmpty(), path: { step: 'batched', since: null, waiting_on: [{ what: 'a push-out', since: null, on_whom: 'a person' }] } })];
    mountList();
    expect(await screen.findByTestId('batch-card-path-waiting')).toHaveTextContent(EMPTY_BATCH_WAIT);
    expect(screen.queryByText(/waits on a push-out/)).toBeNull();
    expect(screen.queryByRole('button', { name: /Push out/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Half batch/ })).toBeNull();
    expect(screen.queryByTestId('mark-done')).toBeNull();
  });

  it('an empty open batch: the batch page reads the same and offers no Push out or Mark done (the same rule)', async () => {
    const empty = batch({ used: 0, lines: 0, orders: 0, blanks: 24, line_item_ids: [], empty: true, ...serverEmpty(), path: { step: 'batched', since: null, waiting_on: [{ what: 'a push-out', since: null, on_whom: 'a person' }] } });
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

  it('"Next to push" goes on the oldest open batch whose push the server would take, never on one it refuses', async () => {
    rows = [
      batch({ unit_id: 'u-113', batch_number: 113, oldest_line_age_seconds: 9000, push_refused: ONE_CANCELLED }),
      batch({ unit_id: 'u-114', batch_number: 114, oldest_line_age_seconds: 8000, used: 0, empty: true, ...serverEmpty() }),
      batch({ unit_id: 'u-115', batch_number: 115, oldest_line_age_seconds: 7000 }),
    ];
    mountList();
    const label = await screen.findByTestId('featured-label');
    const card = label.closest('[data-testid="batch-card"]') as HTMLElement;
    expect(card).toHaveAttribute('aria-label', 'Batch 115: Open: 1 of 24.');
    expect(screen.getAllByTestId('featured-label')).toHaveLength(1);
    expect(nextToPush(rows)?.batch_number).toBe(115);
  });

  it('"Next to push" is not shown when the server would take no batch\'s push', async () => {
    rows = [
      batch({ unit_id: 'u-113', batch_number: 113, changes_refused: ONLY_ORDER_CANCELLED, push_refused: ONLY_ORDER_CANCELLED, ...serverEveryOrderCancelled() }),
      batch({ unit_id: 'u-114', batch_number: 114, push_refused: ONE_CANCELLED }),
    ];
    mountList();
    // 113 left the working set: every order on it is cancelled, so the server lists it under Cancelled.
    // 114 stays, but the server refuses its push (it carries a cancelled order), so it is not "Next to push".
    expect(await screen.findAllByTestId('batch-card')).toHaveLength(1);
    expect(screen.queryByTestId('featured-label')).toBeNull();
    expect(nextToPush(rows)).toBeUndefined();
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

describe('a cancelled order shows no live proof state', () => {
  it('lineProof (staff): pending, withdrawn, rejected and unset read "not needed — the order was cancelled"; approved stays approved', () => {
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

  it('the printer-side group summary says no proof count on a cancelled order', () => {
    expect(proofSummarySentence([pendingLine], true)).toBeNull();
    expect(proofSummarySentence([pendingLine])).toBe('Proofs: 1 waiting (Parking Passes).');
  });
});
