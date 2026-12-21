import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import AllChannelOrdersPage from '../AllChannelOrdersPage';
import HeldPage from '../HeldPage';
import type { Order } from '../../../types/order';
import type { HeldQueueEntry } from '../../../types/releaseUnit';

/** Bead e845 (Clayton, 15 Dec 2026): in a row list a click anywhere on the
 * row opens the item; the row's one link stays the keyboard's way in (Enter
 * opens); a control inside the row does its own job and does not open it. */

const order = (id: string, po: string): Order =>
  ({
    id, order_number: `ORD-${id}`, po_number: po, placed_at: '2026-11-17T15:00:00Z', release_state: null, tags: [], channel: 'taylor',
    line_items: [{ id: `${id}-l1`, product_name: 'Business cards', product_sku: 'BC-1', quantity: 1, pack_size: 250 }],
  }) as unknown as Order;

const proofHold: HeldQueueEntry = {
  unit_id: 'u-1', kind: 'production', source_order_id: 'o1', order_number: 'ORD-o1', reference: 'W7001234', release_state: null, age_seconds: 3600,
  open_holds: [{ hold_id: 'h-1', reason: 'awaiting_proof', detail: null, line_item_id: null, case_key: null, prior_decision: null }],
};

vi.mock('../../../lib/roles', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../lib/roles')>()),
  currentRoles: () => ['printer_admin'],
}));
vi.mock('../../../api/orders', () => ({
  listPrinterOrders: vi.fn(() => Promise.resolve([order('o1', 'W7001234'), order('o2', 'W7001235')])),
  listShopTags: vi.fn(() => Promise.resolve({ tags: [] })),
  updateOrder: vi.fn(),
}));
vi.mock('../../../api/releaseUnits', () => ({
  listHeldQueue: vi.fn(() => Promise.resolve([proofHold])),
  getHeldCounts: vi.fn(() => Promise.resolve({ orders: 1 })),
  clearUnitHold: vi.fn(),
  splitHoldOnce: vi.fn(),
}));
vi.mock('../../../api/production', () => ({
  listBatches: vi.fn(() => Promise.resolve([])),
  listTaylorPool: vi.fn(() => Promise.resolve([])),
  getProductionSettings: vi.fn(() => Promise.resolve({ split_when_unplaceable: false, gang_whole_orders: true, hold_age_days: 2, shop_name: 'Single Source', timezone: 'America/Chicago' })),
  updateProductionSettings: vi.fn(),
  getSpecSuggestion: vi.fn(),
  getBatchPage: vi.fn(),
  fetchTaylorLineArt: vi.fn(),
}));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));

function Where() {
  const location = useLocation();
  return <div data-testid="landed">{location.pathname}</div>;
}

function mountAt(path: string, page: React.ReactNode) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={path} element={page} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('All Channel Orders: the whole row opens the order', () => {
  it('a click on any cell opens the row’s whereabouts', async () => {
    mountAt('/production/orders', <AllChannelOrdersPage readOnly={false} />);
    const rows = await screen.findAllByTestId('order-row');
    await userEvent.click(within(rows[1]).getByText('BC-1 · Business cards'));
    expect(await screen.findByTestId('landed')).toHaveTextContent('/production/orders/o2/whereabouts');
  });

  it('Enter on the row’s one link opens it, and the link is the row’s only stop for the order', async () => {
    mountAt('/production/orders', <AllChannelOrdersPage readOnly={false} />);
    const rows = await screen.findAllByTestId('order-row');
    expect(rows[0]).not.toHaveAttribute('tabindex');
    expect(rows[0]).not.toHaveAttribute('role');
    const link = within(rows[0]).getByRole('link', { name: 'W7001234' });
    link.focus();
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByTestId('landed')).toHaveTextContent('/production/orders/o1/whereabouts');
  });
});

describe('Held: the whole fact row opens its order', () => {
  it('a click on the row opens the order; the order is a link; Propose… does its own job', async () => {
    mountAt('/production/held', <HeldPage readOnly={false} />);
    const row = (await screen.findAllByTestId('held-fact-row'))[0];
    expect(within(row).getByTestId('held-order-link')).toHaveAttribute('href', '/production/orders/o1');
    await userEvent.click(within(row).getByTestId('propose-for-order'));
    expect(await screen.findByTestId('landed')).toHaveTextContent('/production/proposals');
  });

  it('a click on the row’s words opens /production/orders/o1', async () => {
    mountAt('/production/held', <HeldPage readOnly={false} />);
    const row = (await screen.findAllByTestId('held-fact-row'))[0];
    await userEvent.click(within(row).getByTestId('held-next-step'));
    expect(await screen.findByTestId('landed')).toHaveTextContent('/production/orders/o1');
  });

  it('a read-only sign-in’s row opens nothing and shows no order link', async () => {
    mountAt('/production/held', <HeldPage readOnly />);
    const row = (await screen.findAllByTestId('held-fact-row'))[0];
    expect(within(row).queryByTestId('held-order-link')).toBeNull();
    await userEvent.click(within(row).getByTestId('held-next-step'));
    expect(screen.queryByTestId('landed')).toBeNull();
  });
});
