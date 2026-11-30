import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import HeldPage from '../HeldPage';
import BatchesPage from '../BatchesPage';
import ProposalsPanel from '../../../components/production/ProposalsPanel';
import type { HeldQueueEntry } from '../../../types/releaseUnit';
import type { BatchSummary } from '../../../types/production';

/** Rev 48 walk (30 Nov 2026), item 2: "Propose…" on Held lands on the form,
 * filled in for the order and on the order's first action; Held never says
 * "0 · 0" before it has read anything. */

let releaseHeld: (entries: HeldQueueEntry[]) => void = () => undefined;
const heldEntry: HeldQueueEntry = {
  unit_id: 'u-1', kind: 'shipment', source_order_id: 'o1', order_number: 'ORD-1', reference: '13361-02', release_state: null, age_seconds: 172800,
  open_holds: [{ hold_id: 'h-1', reason: 'stock_unknown', detail: 'stock unknown for KU-MED-BC2', line_item_id: 'l1', case_key: 'product_key:KU-MED-BC2', prior_decision: null }],
};
vi.mock('../../../api/releaseUnits', () => ({
  listHeldQueue: vi.fn(() => new Promise<HeldQueueEntry[]>((resolve) => { releaseHeld = resolve; })),
  clearUnitHold: vi.fn(),
  splitHoldOnce: vi.fn(),
}));
vi.mock('../../../api/orders', () => ({
  listPrinterOrders: vi.fn(() => Promise.resolve([{ id: 'o1', order_number: 'ORD-1', po_number: '13361-02', line_items: [{ id: 'l1', product_name: 'KU Med BC', product_sku: 'KU-MED-BC2', quantity: 1, pack_size: 250 }] }])),
}));
const batch: BatchSummary = {
  unit_id: 'u-101', batch_number: 101, scan_code: 'K7M2Q9XA', business_entities: ['single_source'], stock: '120#', channel: 'press_run',
  used: 24, capacity: 24, blanks: 0, full: true, orders: 8, lines: 8, channels: ['press_run'], oldest_line_ref: 'W678797', oldest_line_age_seconds: 13 * 86400,
  release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1'], tags: [],
};
vi.mock('../../../api/production', () => ({
  listBatches: vi.fn(() => Promise.resolve([batch])),
  markHalfBatch: vi.fn(),
  listTaylorPool: vi.fn(() => Promise.resolve([])),
  getProductionSettings: vi.fn(() => Promise.resolve({ production_view: 'cards', split_when_unplaceable: false, gang_whole_orders: true, hold_age_days: 2, shop_name: 'Single Source', timezone: 'America/Chicago' })),
  updateProductionSettings: vi.fn(),
  getSpecSuggestion: vi.fn(() => Promise.resolve({ product_key: 'KU-MED-BC2', library: null, proposals: [], history: [], leading_source: null, leading_value: null, agrees: null })),
  pullTaylorNow: vi.fn(),
}));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../api/organizations', () => ({ getMyOrganization: vi.fn(), getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o', name: 'S', mark: { url: 'x', alt: 'S', source: 'shop_profile' } })) }));

describe('Held reads before it counts', () => {
  it('says it is reading until the held list arrives, then the counts', async () => {
    render(
      <MemoryRouter>
        <HeldPage readOnly={false} />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('held-loading')).toHaveTextContent('Reading the held lines…');
    expect(screen.queryByTestId('held-counts')).toBeNull();
    expect(screen.queryByText('Nothing needs a decision.')).toBeNull();
    releaseHeld([heldEntry]);
    const counts = await screen.findByTestId('held-counts');
    expect(counts).toHaveTextContent('1 held');
    expect(screen.queryByTestId('held-loading')).toBeNull();
  });
});

describe('"Propose…" lands on the form', () => {
  it('with ?propose= the panel comes first and waits for the held list, then the form is filled in for the order on its first action', async () => {
    render(
      <MemoryRouter initialEntries={['/production/batches?propose=order%3Ao1#proposals']}>
        <BatchesPage readOnly={false} />
      </MemoryRouter>,
    );
    // Before the held list arrives: no form on a wrong target, and the page says what it is doing.
    await screen.findByTestId('propose-arrival');
    expect(screen.getByTestId('propose-arrival')).toHaveTextContent('Reading the order you came from…');
    expect(screen.getByTestId('propose-form-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('propose-form')).toBeNull();
    releaseHeld([heldEntry]);
    const form = await screen.findByTestId('propose-form');
    await waitFor(() => expect(within(form).getByLabelText('Proposal target')).toHaveDisplayValue('Order ORD-1'));
    expect(within(form).getByLabelText('Proposed action')).toHaveDisplayValue('Push this order alone');
    expect(screen.getByTestId('propose-arrival')).toHaveTextContent('Proposing for Order ORD-1');
    // The panel sits above the batches.
    const panel = screen.getByTestId('proposals-panel');
    const card = await screen.findByTestId('batch-card');
    expect(panel.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('without ?propose= the batches come first and the panel follows, as before', async () => {
    render(
      <MemoryRouter initialEntries={['/production/batches']}>
        <BatchesPage readOnly={false} />
      </MemoryRouter>,
    );
    releaseHeld([heldEntry]);
    const card = await screen.findByTestId('batch-card');
    const panel = screen.getByTestId('proposals-panel');
    expect(screen.queryByTestId('propose-arrival')).toBeNull();
    expect(card.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('an order no longer held: the form opens on what is there and says so', async () => {
    render(
      <MemoryRouter initialEntries={['/production/batches?propose=order%3Agone#proposals']}>
        <BatchesPage readOnly={false} />
      </MemoryRouter>,
    );
    await screen.findByTestId('propose-form-loading');
    releaseHeld([]);
    await screen.findByTestId('propose-form');
    expect(screen.getByTestId('propose-target-missing')).toBeInTheDocument();
    expect(screen.getByTestId('propose-arrival')).toHaveTextContent('no longer held');
  });

  it('the action follows the target when the targets arrive after the first render (no "mark done" by accident)', async () => {
    const { rerender } = render(
      <MemoryRouter>
        <ProposalsPanel targets={[]} preselectTargetKey="order:o1" targetsReady={false} />
      </MemoryRouter>,
    );
    await screen.findByTestId('propose-form-loading');
    rerender(
      <MemoryRouter>
        <ProposalsPanel targets={[{ target_kind: 'release_unit', target_id: 'u1', label: 'Batch 141' }, { target_kind: 'order', target_id: 'o1', label: 'Order W7001234' }]} preselectTargetKey="order:o1" targetsReady />
      </MemoryRouter>,
    );
    const form = await screen.findByTestId('propose-form');
    await waitFor(() => expect(within(form).getByLabelText('Proposal target')).toHaveDisplayValue('Order W7001234'));
    expect(within(form).getByLabelText('Proposed action')).toHaveDisplayValue('Push this order alone');
  });
});
