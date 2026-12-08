import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import ProposalsPage from '../ProposalsPage';
import BatchesPage from '../BatchesPage';
import { approvalHref, proposeHref } from '../../../components/production/ProposalsPanel';
import { PROPOSALS_CHANGED_EVENT } from '../../../lib/proposalsEvents';
import { listProposals } from '../../../api/proposals';
import type { BatchSummary } from '../../../types/production';
import { serverOpen } from '../../../__tests__/fixtures/batchState';
import type { HeldQueueEntry } from '../../../types/releaseUnit';
import type { ActionProposal } from '../../../types/proposals';

/** Rev 48 walk (30 Nov 2026), item 7: Proposals is a floor page of its own,
 * its nav item carries the waiting count; Batches shows one line, "N waiting →",
 * at the top; a batch's page keeps its own block. */

const batch: BatchSummary = {
  ...serverOpen(24, 24),
  unit_id: 'u-101', batch_number: 101, scan_code: 'K7M2Q9XA', business_entities: ['single_source'], stock: '120#', channel: 'press_run',
  used: 24, capacity: 24, blanks: 0, full: true, orders: 8, lines: 8, channels: ['press_run'], oldest_line_ref: 'W678797', oldest_line_age_seconds: 13 * 86400,
  release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1'], tags: [],
};
const held: HeldQueueEntry = {
  unit_id: 'u-1', kind: 'shipment', source_order_id: 'o1', order_number: 'ORD-1', reference: '13361-02', release_state: null, age_seconds: 172800,
  open_holds: [{ hold_id: 'h-1', reason: 'stock_unknown', detail: 'stock unknown', line_item_id: 'l1', case_key: 'product_key:X', prior_decision: null }],
};
const proposal = {
  id: 'p1', kind: 'push_short_run', target_kind: 'release_unit', target_id: 'u-101', status: 'proposed', reason: 'the customer is waiting', note: '', category: null,
  proposed_by: 'u-other', proposed_at: '2026-11-30T10:00:00Z', decided_by: null, decided_at: null, decision_note: null, failure: null,
  facts: { captured_at: '2026-11-30T10:00:00Z', target_kind: 'release_unit', target_id: 'u-101', reference: 'Batch 101', channel: 'press_run', batch_number: 101, used: 24, capacity: 24, blanks: 0, full: true, stock: '120#', release_state: null, docket_number: null, open_holds: [], units: [], lines_moving: [] },
} as unknown as ActionProposal;
vi.mock('../../../api/production', () => ({ listBatches: vi.fn(() => Promise.resolve([batch])), markHalfBatch: vi.fn(), getProductionSettings: vi.fn(() => Promise.resolve({ production_view: 'cards' })) }));
vi.mock('../../../api/releaseUnits', () => ({ listHeldQueue: vi.fn(() => Promise.resolve([held])), getHeldCounts: vi.fn(() => Promise.resolve({ orders: 1, lines: 1, batches: 0 })) }));
vi.mock('../../../api/orders', () => ({ listShopTags: vi.fn(() => Promise.resolve({ tags: [] })) }));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([proposal])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../api/organizations', () => ({ getMyOrganization: vi.fn(), getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o', name: 'S', mark: { url: 'x', alt: 'S', source: 'shop_profile' } })) }));
vi.mock('../../../lib/roles', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../lib/roles')>()), isShadowReader: () => false, currentUserId: () => 'u-me' }));

describe('the Proposals page', () => {
  it('is a floor page with the form and the shop\'s proposals; its nav item carries the waiting count', async () => {
    render(
      <MemoryRouter initialEntries={['/production/proposals']}>
        <ProposalsPage readOnly={false} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Proposals' })).toBeInTheDocument();
    const form = await screen.findByTestId('propose-form');
    const options = within(form).getByLabelText('Proposal target').querySelectorAll('option');
    expect([...options].map((o) => o.textContent)).toEqual(['Batch 101', 'Order ORD-1']);
    expect(await screen.findByTestId('proposal-push_short_run')).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Production' });
    const item = within(nav).getByRole('link', { name: /Proposals/ });
    expect(item).toHaveAttribute('href', '/production/proposals');
    expect(await within(item).findByTestId('proposals-waiting-count')).toHaveTextContent('1');
  });

  it('"Propose…" from Held lands here, the form filled in for the order on its first action', async () => {
    expect(proposeHref('order', 'o1')).toBe('/production/proposals?propose=order%3Ao1');
    expect(approvalHref('order')).toBe('/production/proposals');
    expect(approvalHref('release_unit')).toBe('/production/proposals');
    render(
      <MemoryRouter initialEntries={[proposeHref('order', 'o1')]}>
        <ProposalsPage readOnly={false} />
      </MemoryRouter>,
    );
    const form = await screen.findByTestId('propose-form');
    await waitFor(() => expect(within(form).getByLabelText('Proposal target')).toHaveDisplayValue('Order ORD-1'));
    expect(within(form).getByLabelText('Proposed action')).toHaveDisplayValue('Push this order alone');
    expect(screen.getByTestId('propose-arrival')).toHaveTextContent('Proposing for Order ORD-1');
  });
});

describe('Batches points at the page', () => {
  it('shows one line, how many wait, linking to the page, and no panel of its own', async () => {
    render(
      <MemoryRouter initialEntries={['/production/batches']}>
        <BatchesPage readOnly={false} />
      </MemoryRouter>,
    );
    const line = await screen.findByTestId('proposals-waiting-line');
    await waitFor(() => expect(line).toHaveTextContent('1 proposal waiting →'));
    expect(within(line).getByRole('link')).toHaveAttribute('href', '/production/proposals');
    expect(screen.queryByTestId('proposals-panel')).toBeNull();
  });

  it('a read-only reader gets no line (the proposals routes are staff\'s)', async () => {
    render(
      <MemoryRouter initialEntries={['/production/batches']}>
        <BatchesPage readOnly />
      </MemoryRouter>,
    );
    await screen.findByTestId('batch-card');
    expect(screen.queryByTestId('proposals-waiting-line')).toBeNull();
  });
});

describe('the waiting count follows the panel', () => {
  it('re-reads when the panel says the proposals changed', async () => {
    render(
      <MemoryRouter initialEntries={['/production/proposals']}>
        <ProposalsPage readOnly={false} />
      </MemoryRouter>,
    );
    await screen.findByTestId('proposals-waiting-count');
    const before = vi.mocked(listProposals).mock.calls.length;
    vi.mocked(listProposals).mockResolvedValueOnce([]);
    window.dispatchEvent(new Event(PROPOSALS_CHANGED_EVENT));
    await waitFor(() => expect(vi.mocked(listProposals).mock.calls.length).toBeGreaterThan(before));
    await waitFor(() => expect(screen.queryByTestId('proposals-waiting-count')).toBeNull());
  });
});
