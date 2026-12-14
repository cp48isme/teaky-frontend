import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BatchPage from '../BatchPage';
import type { BatchPage as BatchPageFacts, ReadOnlyBatchPage, ReadOnlyBatchSummary } from '../../../types/batchPage';
import type { BatchSummary } from '../../../types/production';

/** The read-only batch page (Clayton, 8 Dec 2026: "Read-only opens a batch
 * page, yes, with no actions shown there"): a read-only sign-in reads its own
 * route and sees the facts and the lines; no action control is rendered at
 * all, and nothing from the audit trail or the notes. A printer_admin still
 * gets the full page. */

const summary = {
  unit_id: 'u-101', batch_number: 101, scan_code: 'TK-101', business_entities: ['SSUS'], tags: ['rush'], stock: 'BC 120#', channel: 'press_run', used: 8, capacity: 24, blanks: 16, half: false, full: false, orders: 2, lines: 2,
  channels: ['taylor'], oldest_line_ref: 'W7001', oldest_line_age_seconds: 2 * 86400, release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, marked_done_at: null, marked_done_by_id: null,
  fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1', 'l2'],
} as unknown as BatchSummary;

const readOnlySummary: ReadOnlyBatchSummary = {
  unit_id: 'u-101', batch_number: 101, scan_code: 'TK-101', stock: 'BC 120#', used: 8, capacity: 24, half: false, blanks: 16, orders: 2, lines: 2,
  oldest_line_ref: 'W7001', oldest_line_age_seconds: 2 * 86400, business_entities: ['SSUS'], state_words: 'Held.', needs_attention: true,
  path: null, empty: false, cancelled: false, marked_done_at: null, holds: [{ words: 'held by a person' }],
};

const readOnlyFacts: ReadOnlyBatchPage = {
  summary: readOnlySummary,
  changes_refused: null,
  push_refused: null,
  lines: [
    { product: 'BC standard', quantity: 2, pack_size: 250, order_ref: 'W7001', held: false, hold_reasons: [] },
    { product: 'BC premium', quantity: 1, pack_size: 250, order_ref: 'W7002', held: true, hold_reasons: ['held by a person'] },
  ],
};

const fullFacts: BatchPageFacts = {
  summary,
  lines: [{ line_item_id: 'l1', order_id: 'o1', order_ref: 'W7001', customer: 'Sprouts', product: 'BC standard', quantity: 2, pack_size: 250, cards: 500, lane: 'press_run', art_files: 1 }],
  job_ticket: null,
  sheet: null,
  lines_with_art: 1,
  docket_send_enabled: false,
  docket_host: null,
  audit: [{ id: 'a1', timestamp: '2026-11-25T09:00:00Z', action: 'note_added', user_id: 'u-me', details: { text: 'call Pat before printing' } }],
};

const getBatchPage = vi.fn(() => Promise.resolve(fullFacts));
const getReadOnlyBatchPage = vi.fn(() => Promise.resolve(readOnlyFacts));
vi.mock('../../../api/production', () => ({
  getBatchPage: () => getBatchPage(),
  getReadOnlyBatchPage: () => getReadOnlyBatchPage(),
  openJobTicket: vi.fn(),
  markBatchDone: vi.fn(),
}));
vi.mock('../../../api/orders', () => ({ listShopTags: vi.fn(() => Promise.resolve({ tags: ['rush'] })), listPrinterOrders: vi.fn(() => Promise.resolve([])), updateOrder: vi.fn() }));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../lib/roles', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../lib/roles')>()), isShadowReader: () => false, currentUserId: () => 'u-me' }));

function mount(readOnly: boolean) {
  return render(
    <MemoryRouter initialEntries={['/production/batches/u-101']}>
      <Routes>
        <Route path="/production/batches/:unitId" element={<BatchPage readOnly={readOnly} />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  getBatchPage.mockClear();
  getReadOnlyBatchPage.mockClear();
});

describe('the batch page for a read-only sign-in', () => {
  it('reads the read-only route only and renders the facts and lines with no action control', async () => {
    mount(true);
    await screen.findByTestId('batch-title');
    expect(getReadOnlyBatchPage).toHaveBeenCalledTimes(1);
    expect(getBatchPage).not.toHaveBeenCalled();
    expect(screen.getByTestId('batch-title')).toHaveTextContent('Batch 101');
    // No tags (Clayton, 14 Dec 2026 09:57, decision 4 (b); Fable on #480, 12 Dec 2026): an order's tags are typed text.
    expect(screen.queryByTestId('batch-tags')).toBeNull();
    const lines = screen.getAllByTestId('batch-line');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toHaveTextContent('W7001');
    expect(lines[0]).toHaveTextContent('BC standard');
    expect(lines[1]).toHaveTextContent('Held: held by a person');
    // The batch's own hold: the reason in words and who can release it.
    expect(screen.getByTestId('read-only-held')).toHaveTextContent('Held: held by a person');
    expect(screen.getByTestId('held-next-step')).toHaveTextContent('Ask a shop admin to release it.');
    // No action control at all in the read-only view's own container (the
    // shell's header, with the account menu, is outside it): not a button,
    // an input, a select, a textbox.
    const view = within(screen.getByTestId('read-only-batch'));
    expect(view.queryAllByRole('button')).toHaveLength(0);
    expect(view.queryAllByRole('textbox')).toHaveLength(0);
    expect(view.queryAllByRole('combobox')).toHaveLength(0);
    expect(screen.getByTestId('read-only-batch').querySelectorAll('button, input, select, textarea')).toHaveLength(0);
    for (const id of ['batch-actions', 'push-out', 'mark-done', 'note', 'held-release', 'goes-with-it', 'batch-audit', 'audit-entry', 'note-placed', 'line-order-link', 'line-art-link', 'held-notice', 'held-fix']) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
    expect(screen.queryByText(/Audit trail/)).toBeNull();
    expect(screen.queryByText(/call Pat/)).toBeNull();
  });
});

describe('the batch page for a printer_admin', () => {
  it('still reads the full page, with its actions and audit trail', async () => {
    mount(false);
    await screen.findByTestId('batch-actions');
    expect(getBatchPage).toHaveBeenCalled();
    expect(getReadOnlyBatchPage).not.toHaveBeenCalled();
    expect(screen.getByTestId('batch-audit')).toBeInTheDocument();
    expect(screen.getAllByTestId('audit-entry')[0]).toHaveTextContent('call Pat before printing');
  });
});
