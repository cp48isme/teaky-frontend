import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import BatchPage from '../BatchPage';
import type { BatchPage as BatchPageFacts } from '../../../types/batchPage';

/** D4 #17 (the #audit anchor) and W3 (the desk's Hold) on the batch page. */

const facts: BatchPageFacts = {
  summary: {
    unit_id: 'u-101', batch_number: 101, scan_code: 'TK-101', business_entities: ['SSUS'], tags: [], stock: 'BC 120#', channel: 'press_run', used: 8, capacity: 24, blanks: 16, half: false, full: false, orders: 3, lines: 8,
    channels: ['taylor'], oldest_line_ref: 'W7001', oldest_line_age_seconds: 3600, release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, marked_done_at: null, marked_done_by_id: null,
    fill_candidates: [], fillable_slots: 0, line_item_ids: [],
  },
  lines: [], job_ticket: null, sheet: null, lines_with_art: 0, docket_send_enabled: false, docket_host: null, audit: [],
};
const step = { id: 's1', production_unit_id: 'u-101', position: 2, name: 'Press', owner_kind: 'station' as const, owner_id: null, state: 'pending' as const, entered_at: null, left_at: null, note: null };
const holdFromStation = vi.fn(() => Promise.resolve({}));
vi.mock('../../../api/production', () => ({
  getBatchPage: vi.fn(() => Promise.resolve(facts)),
  openJobTicket: vi.fn(),
  markBatchDone: vi.fn(),
  getStationView: vi.fn(() => Promise.resolve({ unit_id: 'u-101', batch_number: 101, stock: null, docket_number: null, steps: [step], expected: step, expected_scan: 'arrived', held: false })),
  holdFromStation: (...a: unknown[]) => holdFromStation(...(a as [])),
}));
vi.mock('../../../api/orders', () => ({ listShopTags: vi.fn(() => Promise.resolve({ tags: [] })), listPrinterOrders: vi.fn(() => Promise.resolve([])), updateOrder: vi.fn() }));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
// Fix 4 (Clayton's word, 6 Dec 2026): the desk's hold names the signed-in person.
const loadCurrentUser = vi.fn(() => Promise.resolve({ display_name: 'Clayton Pummill', email: 'person@example.test' }));
vi.mock('../../../lib/currentUser', () => ({ loadCurrentUser: () => loadCurrentUser(), resetCurrentUser: vi.fn() }));
vi.mock('../../../lib/roles', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../lib/roles')>()), isShadowReader: () => false, currentUserId: () => 'u-me' }));

function mount() {
  return render(
    <MemoryRouter initialEntries={['/production/batches/u-101']}>
      <Routes>
        <Route path="/production/batches/:unitId" element={<BatchPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('the batch page', () => {
  it('#17: the audit trail is the #audit anchor the push-out result links to', async () => {
    mount();
    expect(await screen.findByTestId('batch-audit')).toHaveAttribute('id', 'audit');
  });

  it('W3: the desk holds a batch from its page, with a note, at its next step', async () => {
    mount();
    await userEvent.click(await screen.findByTestId('desk-hold-open'));
    expect(screen.getByTestId('desk-hold')).toBeDisabled();
    expect(screen.getByTestId('desk-hold-why')).toHaveTextContent('3 characters or more');
    await userEvent.type(screen.getByLabelText('What is wrong'), 'wrong stock');
    await userEvent.click(screen.getByTestId('desk-hold'));
    expect(holdFromStation).toHaveBeenCalledWith('u-101', 2, 'Clayton Pummill', 'Desk', 'wrong stock');
    expect(await screen.findByTestId('desk-hold-result')).toHaveTextContent('Batch 101 is held at Press');
  });
});
