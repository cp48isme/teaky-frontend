import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import BatchesPage from '../BatchesPage';
import BatchPage from '../BatchPage';
import HeldPage from '../HeldPage';
import WhereaboutsPage from '../WhereaboutsPage';
import ReleaseUnitsPanel from '../../../components/orders/ReleaseUnitsPanel';
import type { BatchSummary } from '../../../types/production';
import { serverOpen } from '../../../__tests__/fixtures/batchState';
import type { BatchPage as BatchPageFacts } from '../../../types/batchPage';
import type { HeldQueueEntry, ReleaseUnit } from '../../../types/releaseUnit';
import type { OrderWhereabouts } from '../../../types/whereabouts';
import type { Order } from '../../../types/order';
import type { Path } from '../../../types/path';

/** C1 (step-in report, 28 Nov 2026): the strip is on the Batches row and
 * card, the Held row, the batch page's facts, the whereabouts page (the
 * order and each unit) and the order detail's unit cards — the current step
 * lit, what it waits on beneath. */

const hourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
const batched: Path = { step: 'batched', since: hourAgo, waiting_on: [{ what: 'a push-out', since: hourAgo, on_whom: 'a person' }] };
const pooled: Path = { step: 'pooled', since: hourAgo, waiting_on: [{ what: 'line 2 BC-100: a batch', since: hourAgo, on_whom: 'the planner' }] };

const batch: BatchSummary = {
  ...serverOpen(24, 24),
  unit_id: 'u-101', batch_number: 101, scan_code: 'K7M2Q9XA', business_entities: ['single_source'], stock: '120#', channel: 'press_run',
  used: 24, capacity: 24, blanks: 0, full: true, orders: 8, lines: 8, channels: ['press_run'], oldest_line_ref: 'W678797', oldest_line_age_seconds: 13 * 86400,
  release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1'], tags: [], path: batched,
};
const held: HeldQueueEntry = {
  unit_id: 'u-1', kind: 'shipment', source_order_id: 'o1', order_number: 'ORD-1', reference: 'ORD-1', release_state: null, age_seconds: 172800,
  open_holds: [{ hold_id: 'h-1', reason: 'awaiting_proof', detail: null, line_item_id: 'l1', case_key: null, prior_decision: null }], path: pooled,
};
const facts: BatchPageFacts = {
  summary: { ...batch, half: false, marked_done_at: null, marked_done_by_id: null },
  lines: [{ line_item_id: 'l1', order_id: 'o1', order_ref: 'W7001', customer: 'Sprouts', product: 'BC standard', quantity: 2, pack_size: 250, cards: 500, lane: 'press_run', art_files: 1 }],
  job_ticket: null, sheet: null, lines_with_art: 1, docket_send_enabled: false, docket_host: null, audit: [],
};
const whereabouts: OrderWhereabouts = {
  order_id: 'o1', order_ref: 'W7001', order_number: 'ORD-1', channel: 'taylor', customer: 'Sprouts', business_entity: 'SSUS', placed_at: hourAgo, status: 'approved', release_state: null, tags: [],
  lines: [], pushes: [], shipped: null, last_scan: null, waiting_on: ['Batch 101: a push-out'], path: batched,
  units: [{ unit_id: 'u-101', kind: 'production', reference: 'Batch 101', formation: 'gang', ordinal: 101, release_state: null, scan_code: 'K7M2Q9XA', docket_number: null, business_entity: 'SSUS', pushed_at: null, cancelled_at: null, line_item_ids: ['l1'], location: { state: 'none', position: null, step: '', since: null }, scans: [], holds: [], path: batched }],
};

vi.mock('../../../api/production', () => ({
  listBatches: vi.fn(() => Promise.resolve([batch])),
  markHalfBatch: vi.fn(),
  getProductionSettings: vi.fn(() => Promise.resolve({ split_when_unplaceable: true, gang_whole_orders: true, hold_age_days: 3, shop_name: 'S', timezone: 'UTC', production_view: 'cards' })),
  updateProductionSettings: vi.fn(),
  getBatchPage: vi.fn(() => Promise.resolve(facts)),
  openJobTicket: vi.fn(),
  markBatchDone: vi.fn(),
  listTaylorPool: vi.fn(() => Promise.resolve([])),
  getSpecSuggestion: vi.fn(() => Promise.resolve({ product_key: 'x', library: null, proposals: [], history: [], leading_source: null, leading_value: null, agrees: null })),
  pullTaylorNow: vi.fn(),
}));
vi.mock('../../../api/releaseUnits', () => ({
  listHeldQueue: vi.fn(() => Promise.resolve([held])),
  getHeldCounts: vi.fn(() => Promise.resolve({ orders: 1, lines: 1, batches: 0 })),
  clearUnitHold: vi.fn(), cancelHeldUnits: vi.fn(), linkUnit: vi.fn(), releaseUnit: vi.fn(), unitNotFound: vi.fn(),
}));
vi.mock('../../../api/orders', () => ({
  listShopTags: vi.fn(() => Promise.resolve({ tags: [] })),
  listPrinterOrders: vi.fn(() => Promise.resolve([{ id: 'o1', order_number: 'ORD-1', po_number: 'W7001', line_items: [{ id: 'l1', product_name: 'BC-100', product_sku: 'BC-100', quantity: 1, pack_size: 250 }] }])),
  updateOrder: vi.fn(),
}));
vi.mock('../../../api/whereabouts', () => ({ getOrderWhereabouts: vi.fn(() => Promise.resolve(whereabouts)) }));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../api/organizations', () => ({ getMyOrganization: vi.fn(), getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o', name: 'S', mark: { url: 'x', alt: 'S', source: 'shop_profile' } })) }));
vi.mock('../../../lib/roles', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../lib/roles')>()), isShadowReader: () => false, currentUserId: () => 'u-me' }));

describe('the path strip on every site', () => {
  it('is on the Batches card and, in the list, under the state of the row', async () => {
    const user = userEvent.setup();
    localStorage.clear();
    render(
      <MemoryRouter>
        <BatchesPage readOnly={false} />
      </MemoryRouter>,
    );
    const card = await screen.findByTestId('batch-card');
    const cardStrip = within(card).getByTestId('batch-card-path');
    expect(cardStrip).toHaveAttribute('data-step', 'batched');
    expect(within(card).getByTestId('batch-card-path-waiting')).toHaveTextContent('waits on a push-out · 1 h · on a person');
    await user.click(screen.getByRole('button', { name: 'List' }));
    const row = (await screen.findAllByTestId('batch-row'))[0]!;
    expect(within(row).getByTestId('batch-row-path')).toHaveAttribute('data-step', 'batched');
    expect(within(row).getByTestId('batch-row-path').querySelector('[data-lit="true"]')).toHaveAttribute('data-path-step', 'batched');
  });

  it('is on the Held row, with the unit pooled and waiting on the planner', async () => {
    render(
      <MemoryRouter>
        <HeldPage readOnly={false} />
      </MemoryRouter>,
    );
    const strip = await screen.findByTestId('held-row-path');
    expect(strip).toHaveAttribute('data-step', 'pooled');
    expect(screen.getByTestId('held-row-path-waiting')).toHaveTextContent('waits on line 2 BC-100: a batch · 1 h · on the planner');
  });

  it("is among the batch page's facts", async () => {
    render(
      <MemoryRouter initialEntries={['/production/batches/u-101']}>
        <Routes>
          <Route path="/production/batches/:unitId" element={<BatchPage readOnly={false} />} />
        </Routes>
      </MemoryRouter>,
    );
    const facts = await screen.findByTestId('batch-facts');
    expect(within(facts).getByTestId('batch-path')).toHaveAttribute('data-step', 'batched');
    expect(within(facts).getByText('Path')).toBeInTheDocument();
  });

  it('is on the whereabouts page for the order and for each unit', async () => {
    render(
      <MemoryRouter initialEntries={['/production/orders/o1/whereabouts']}>
        <Routes>
          <Route path="/production/orders/:orderId/whereabouts" element={<WhereaboutsPage readOnly={false} />} />
        </Routes>
      </MemoryRouter>,
    );
    const order = await screen.findByTestId('order-path');
    expect(order).toHaveAttribute('data-step', 'batched');
    await waitFor(() => expect(screen.getAllByTestId('unit-path').length).toBe(1));
    expect(screen.getByTestId('unit-path')).toHaveAttribute('data-step', 'batched');
    // the prose stays beside the structure
    expect(screen.getByText('Batch 101: a push-out')).toBeInTheDocument();
  });

  it("is on the order detail's unit cards", () => {
    const order = { id: 'o1', order_number: 'ORD-1', line_items: [{ id: 'l1', product_name: 'BC-100', quantity: 1, needs_proof: false, proof_status: null }] } as unknown as Order;
    const shipment = {
      id: 'u1', organization_id: 'o', portal_id: 'p', source_order_id: 'o1', kind: 'shipment', formation: 'single', channel: 'hotel_portal', ordinal: 1, partition_key: null,
      release_state: null, release_attempts: 0, released_at: null, released_by_id: null, frozen_at: null, reference: 'ORD-1', references: [], subtotal: '0', freight: '0', tax: '0', total: '0',
      cancelled_at: null, cancel_reason: null, line_item_ids: ['l1'], holds: [], created_at: '2026-11-03', updated_at: '2026-11-03', path: pooled,
    } as ReleaseUnit;
    render(<ReleaseUnitsPanel order={order} units={[shipment]} onChanged={async () => {}} />);
    expect(screen.getByTestId('shipment-unit-path')).toHaveAttribute('data-step', 'pooled');
    expect(screen.getByTestId('shipment-unit-path-waiting')).toHaveTextContent('on the planner');
  });
});
