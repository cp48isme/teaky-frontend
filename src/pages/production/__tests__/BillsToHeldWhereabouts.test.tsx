import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import HeldPage from '../HeldPage';
import WhereaboutsPage from '../WhereaboutsPage';
import { billsToName } from '../../../lib/billsTo';
import type { HeldQueueEntry } from '../../../types/releaseUnit';
import type { OrderWhereabouts } from '../../../types/whereabouts';

/** Walk 5 (9 Dec 2026, Fable; as the batch's, fe #210): "Bills to" on Held
 * and on the whereabouts page prints each entity's own stored name, as the
 * server carries it, never its code. One entity was renamed by its shop. */

const printingSolutions = { id: 'e-ps', code: 'printing_solutions', name: 'Printing Solutions' };
const singleSource = { id: 'e-ss', code: 'single_source', name: 'Single Source RGI' };

const entry = (over: Partial<HeldQueueEntry>): HeldQueueEntry => ({
  unit_id: 'u-1', kind: 'production', source_order_id: 'o1', order_number: 'ORD-1', reference: 'Batch 101', release_state: 'needs_human', age_seconds: 3600,
  open_holds: [], ...over,
});
const queue: HeldQueueEntry[] = [
  entry({ unit_id: 'u-1', reference: 'Batch 101', business_entity: 'printing_solutions', business_entity_ref: printingSolutions }),
  entry({ unit_id: 'u-2', reference: 'Batch 102', order_number: 'ORD-2', source_order_id: 'o2', business_entity: 'single_source', business_entity_ref: singleSource }),
];

const unit = { kind: 'production', formation: 'gang', release_state: null, scan_code: 'K7M2Q9XA', docket_number: null, pushed_at: null, cancelled_at: null, line_item_ids: ['l1'], location: { state: 'none' as const, position: null, step: '', since: null }, scans: [], holds: [] };
const whereabouts: OrderWhereabouts = {
  order_id: 'o1', order_ref: 'W7001', order_number: 'ORD-1', channel: 'taylor', customer: 'Sprouts', placed_at: new Date().toISOString(), status: 'approved', release_state: null, tags: [],
  business_entity: 'single_source', business_entity_ref: singleSource,
  lines: [], pushes: [], shipped: null, last_scan: null, waiting_on: [],
  units: [
    { ...unit, unit_id: 'u-101', reference: 'Batch 101', ordinal: 101, business_entity: 'printing_solutions', business_entity_ref: printingSolutions },
    { ...unit, unit_id: 'u-102', kind: 'shipment', reference: 'ORD-1-1', ordinal: 1, business_entity: 'single_source', business_entity_ref: singleSource },
  ],
};

vi.mock('../../../api/releaseUnits', () => ({
  listHeldQueue: vi.fn(() => Promise.resolve(queue)),
  getHeldCounts: vi.fn(() => Promise.resolve({ orders: 2, lines: 2, batches: 2 })),
  clearUnitHold: vi.fn(), splitHoldOnce: vi.fn(),
}));
vi.mock('../../../api/orders', () => ({ listPrinterOrders: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../api/production', () => ({
  listTaylorPool: vi.fn(() => Promise.resolve([])),
  getProductionSettings: vi.fn(() => Promise.resolve({ split_when_unplaceable: false, gang_whole_orders: true, hold_age_days: 2, shop_name: 'S', timezone: 'UTC' })),
  updateProductionSettings: vi.fn(), getSpecSuggestion: vi.fn(), getBatchPage: vi.fn(), fetchTaylorLineArt: vi.fn(), pullTaylorNow: vi.fn(),
}));
vi.mock('../../../api/whereabouts', () => ({ getOrderWhereabouts: vi.fn(() => Promise.resolve(whereabouts)) }));
vi.mock('../../../api/organizations', () => ({ getMyOrganization: vi.fn(), getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o', name: 'S', mark: { url: 'x', alt: 'S', source: 'shop_profile' } })) }));
vi.mock('../../../lib/roles', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../lib/roles')>()), isShadowReader: () => true, currentUserId: () => 'u-me' }));

describe('"Bills to" prints the stored name', () => {
  it('on Held: each row its own entity, the renamed one by its new name, no code', async () => {
    render(
      <MemoryRouter>
        <HeldPage readOnly />
      </MemoryRouter>,
    );
    const rows = await screen.findAllByTestId('queue-row');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText('Printing Solutions')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('Single Source RGI')).toBeInTheDocument();
    expect(screen.queryByText('printing_solutions')).toBeNull();
    expect(screen.queryByText('single_source')).toBeNull();
  });

  it('on the whereabouts page: the order and each unit, no code', async () => {
    render(
      <MemoryRouter initialEntries={['/production/orders/o1/whereabouts']}>
        <Routes>
          <Route path="/production/orders/:orderId/whereabouts" element={<WhereaboutsPage readOnly />} />
        </Routes>
      </MemoryRouter>,
    );
    const rows = await screen.findAllByTestId('unit-row');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText('Printing Solutions')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('Single Source RGI')).toBeInTheDocument();
    const billsTo = screen.getAllByText('Bills to').find((el) => el.tagName === 'SPAN')!;
    expect(billsTo.parentElement).toHaveTextContent('Single Source RGI');
    expect(screen.queryByText('printing_solutions')).toBeNull();
    expect(screen.queryByText('single_source')).toBeNull();
  });

  it('an older backend with no reference shows the code as it did', () => {
    expect(billsToName({ business_entity: 'single_source' })).toBe('single_source');
    expect(billsToName({ business_entity: null })).toBe('');
    expect(billsToName({ business_entity: 'single_source', business_entity_ref: singleSource })).toBe('Single Source RGI');
  });
});
