import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import BatchPage from '../BatchPage';
import PushOutConfirmPage from '../PushOutConfirmPage';
import type { PushOutPreview } from '../../../types/production';
import type { BatchPage as BatchPageFacts, ReadOnlyBatchPage } from '../../../types/batchPage';

/** Clayton, 11 Dec 2026 (backend pair): a line whose Taylor art is undecided
 * still prints its earlier file; the server's one sentence shows on push-out's
 * confirm and beside the line on the batch page, word for word. */

const WARNING =
  'Line 1 of W700001 has more than one art file from Taylor and none has been picked. This batch prints the earlier file. Pick one on Held if it should be different.';

const preview: PushOutPreview = {
  unit_id: 'u-7', batch_number: 7, stock: '120#', used: 1, capacity: 24, blanks: 23, orders: 1, lines: 1,
  docket_send_enabled: false, docket_host: null, existing_docket_number: null,
  payload: null, payload_xml: null, payload_sha256: null, payload_problem: null,
  files: [], art_warnings: [WARNING],
};

const facts: BatchPageFacts = {
  summary: {
    unit_id: 'u-7', batch_number: 7, scan_code: 'TK-7', business_entities: [], tags: [], stock: '120#', channel: 'press_run', used: 1, capacity: 24, blanks: 23, half: false, full: false, orders: 1, lines: 2,
    channels: ['taylor'], oldest_line_ref: 'W700001', oldest_line_age_seconds: 60, release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, marked_done_at: null, marked_done_by_id: null,
    fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1', 'l2'],
  } as BatchPageFacts['summary'],
  lines: [
    { line_item_id: 'l1', order_id: 'o1', order_ref: 'W700001', customer: '', product: 'BC', quantity: 1, pack_size: 250, cards: 250, lane: 'press_run', art_files: 1, art_warning: WARNING },
    { line_item_id: 'l2', order_id: 'o1', order_ref: 'W700001', customer: '', product: 'BC', quantity: 1, pack_size: 250, cards: 250, lane: 'press_run', art_files: 1, art_warning: null },
  ],
  job_ticket: null,
  sheet: null,
  lines_with_art: 2,
  docket_send_enabled: false,
  docket_host: null,
  audit: [],
};

// A read-only sign-in's batch page reads its own route (read-only batch page,
// Clayton, 8 Dec 2026): the same two lines, as that route answers them.
const readOnlyFacts: ReadOnlyBatchPage = {
  summary: {
    unit_id: 'u-7', batch_number: 7, scan_code: 'TK-7', stock: '120#', used: 1, capacity: 24, half: false, blanks: 23, orders: 1, lines: 2,
    oldest_line_ref: 'W700001', oldest_line_age_seconds: 60, business_entities: [], tags: [], state_words: '', needs_attention: false,
    path: null, empty: false, cancelled: false, marked_done_at: null, holds: [],
  },
  changes_refused: null,
  push_refused: null,
  lines: [
    { product: 'BC', quantity: 1, pack_size: 250, order_ref: 'W700001', held: false, hold_reasons: [] },
    { product: 'BC', quantity: 1, pack_size: 250, order_ref: 'W700001', held: false, hold_reasons: [] },
  ],
};

vi.mock('../../../api/production', () => ({
  getPushOutPreview: vi.fn(() => Promise.resolve(preview)),
  getBatchPage: vi.fn(() => Promise.resolve(facts)),
  getReadOnlyBatchPage: vi.fn(() => Promise.resolve(readOnlyFacts)),
  openJobTicket: vi.fn(() => Promise.resolve()),
  pushOut: vi.fn(),
  markBatchDone: vi.fn(),
}));
vi.mock('../../../api/orders', () => ({ listShopTags: vi.fn(() => Promise.resolve({ tags: [] })), listPrinterOrders: vi.fn(() => Promise.resolve([])), updateOrder: vi.fn() }));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));

describe('the undecided-art warning', () => {
  it("shows the server's sentence on push-out's confirm", async () => {
    render(
      <MemoryRouter initialEntries={['/production/batches/u-7/push-out']}>
        <Routes>
          <Route path="/production/batches/:unitId/push-out" element={<PushOutConfirmPage />} />
        </Routes>
      </MemoryRouter>,
    );
    const warnings = await screen.findAllByTestId('art-warning');
    expect(warnings.map((w) => w.textContent)).toEqual([WARNING]);
  });

  it('shows it beside its line on the batch page and nowhere else; a read-only sign-in does not see it', async () => {
    const view = render(
      <MemoryRouter initialEntries={['/production/batches/u-7']}>
        <Routes>
          <Route path="/production/batches/:unitId" element={<BatchPage readOnly={false} />} />
        </Routes>
      </MemoryRouter>,
    );
    const rows = await screen.findAllByTestId('batch-line');
    expect(within(rows[0]).getByTestId('line-art-warning')).toHaveTextContent(WARNING);
    expect(within(rows[1]).queryByTestId('line-art-warning')).toBeNull();
    view.unmount();
    render(
      <MemoryRouter initialEntries={['/production/batches/u-7']}>
        <Routes>
          <Route path="/production/batches/:unitId" element={<BatchPage readOnly />} />
        </Routes>
      </MemoryRouter>,
    );
    await screen.findAllByTestId('batch-line');
    expect(screen.queryByTestId('line-art-warning')).toBeNull();
  });
});
