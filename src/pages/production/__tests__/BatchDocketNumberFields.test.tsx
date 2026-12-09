import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import BatchPage from '../BatchPage';
import type { BatchSummary } from '../../../types/production';
import type { BatchPage as BatchPageFacts } from '../../../types/batchPage';
import { serverOpen } from '../../../__tests__/fixtures/batchState';

/** fe #188 left the DocketManager number's input and reason bare on the batch
 * page too (the order page's are covered beside its buttons). They carry the
 * page's own input look, as the proposals form's: a bordered field. */

const batch: BatchSummary = {
  ...serverOpen(24, 24),
  unit_id: 'u-101', batch_number: 101, scan_code: 'K7M2Q9XA', business_entities: ['single_source'], stock: '120#', channel: 'press_run',
  used: 24, capacity: 24, blanks: 0, full: true, orders: 8, lines: 8, channels: ['press_run'], oldest_line_ref: 'W678797', oldest_line_age_seconds: 86400,
  release_state: null, docket_number: '94013', docket_number_recorded_by_person: true, released_at: null, released_by_id: null, cancelled: false,
  fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1'], tags: [],
};
const facts: BatchPageFacts = {
  summary: { ...batch, half: false, marked_done_at: null, marked_done_by_id: null },
  lines: [{ line_item_id: 'l1', order_id: 'o1', order_ref: 'W7001', customer: 'Sprouts', product: 'BC standard', quantity: 2, pack_size: 250, cards: 500, lane: 'press_run', art_files: 1 }],
  job_ticket: null, sheet: null, lines_with_art: 1, docket_send_enabled: false, docket_host: null, audit: [],
};

vi.mock('../../../api/production', () => ({
  getBatchPage: vi.fn(() => Promise.resolve(facts)),
  listBatches: vi.fn(() => Promise.resolve([batch])),
  openJobTicket: vi.fn(),
  markBatchDone: vi.fn(),
}));
vi.mock('../../../api/orders', () => ({ listShopTags: vi.fn(() => Promise.resolve({ tags: [] })), updateOrder: vi.fn() }));
vi.mock('../../../api/docketNumber', () => ({ recordDocketNumber: vi.fn(), withdrawDocketNumber: vi.fn() }));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../api/organizations', () => ({ getMyOrganization: vi.fn(), getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o', name: 'S', mark: { url: 'x', alt: 'S', source: 'shop_profile' } })) }));
vi.mock('../../../lib/roles', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../lib/roles')>()),
  isShadowReader: () => false,
  currentUserId: () => 'u-me',
  currentRoles: () => ['printer_admin'],
  hasProductionRules: () => true,
}));

function expectBordered(field: HTMLElement) {
  expect(field.style.border).toBe('1px solid var(--sg-line-2)');
  expect(field.style.borderRadius).toBe('6px');
}

describe("the batch page's DocketManager number fields carry the page's input look", () => {
  it('Record: the number and the reason; Withdraw: the reason', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/production/batches/u-101']}>
        <Routes>
          <Route path="/production/batches/:unitId" element={<BatchPage readOnly={false} />} />
        </Routes>
      </MemoryRouter>,
    );
    const record = await screen.findByTestId('record-docket-number-batch');
    await user.click(within(record).getByTestId('docket-number-open'));
    expectBordered(within(record).getByTestId('docket-number-input'));
    expectBordered(within(record).getByTestId('docket-number-reason'));
    const withdraw = screen.getByTestId('withdraw-docket-number-batch');
    await user.click(within(withdraw).getByTestId('withdraw-open'));
    expectBordered(within(withdraw).getByTestId('withdraw-reason'));
  });
});
