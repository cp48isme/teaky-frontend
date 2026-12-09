import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import OrderCostsPanel from '../components/orders/OrderCostsPanel';
import ReleaseUnitsPanel from '../components/orders/ReleaseUnitsPanel';
import ProductManagementGrid from '../components/products/ProductManagementGrid';
import { clearSession, setSession } from '../api/client';
import type { Order } from '../types/order';
import type { OrderCosts } from '../types/orderCosts';
import type { ReleaseUnit } from '../types/releaseUnit';

/** S2 F2 (Fable's read of #399; Clayton 6 Dec 2026): Desk loses bulk reprice,
 * cost editing and cancelling held groups. The server refuses them (403);
 * the screens hide the controls so Desk never meets a button that 403s.
 * Desk still reads the costs. */

const costs: OrderCosts = {
  order_id: 'ord-1', order_number: 'ORD-TEST1', status: 'submitted',
  outbound_freight_cost: 12.5, processing_fee_actual: null, processing_fee_source: null,
  invoice_month: null, revenue_share_rate_snapshot: 0.7,
  lines: [{
    line_item_id: 'li-1', product_name: 'Breakfast Door Hangers', quantity: 2, pack_size: 1000,
    unit_price: 420, line_total: 840, unit_cost: 285, cost_source: 'Single Source trade price',
    decoration_charge: null, inbound_freight_allocation: null,
  }],
};
vi.mock('../api/orderCosts', () => ({
  getOrderCosts: vi.fn(() => Promise.resolve(costs)),
  updateOrderCosts: vi.fn(),
  updateLineItemCosts: vi.fn(),
}));
vi.mock('../api/releaseUnits', () => ({
  cancelHeldUnits: vi.fn(), clearUnitHold: vi.fn(), linkUnit: vi.fn(), releaseUnit: vi.fn(), unitNotFound: vi.fn(),
}));
vi.mock('../api/products', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/products')>()),
  listProducts: vi.fn(() => Promise.resolve([])),
}));

function tokenWithRoles(roles: string[]): string {
  const b64 = (s: string) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${b64('{"alg":"none"}')}.${b64(JSON.stringify({ roles }))}.sig`;
}
function signInAs(roles: string[]) {
  setSession({ access_token: tokenWithRoles(roles), token_type: 'bearer', expires_in: 900 });
}

beforeEach(() => localStorage.clear());
afterEach(() => clearSession());

describe('the cost panel', () => {
  it('Desk reads the costs with no way to edit them', async () => {
    signInAs(['order_desk']);
    render(<OrderCostsPanel orderId="ord-1" subtotal={840} />);
    const unitCost = await screen.findByLabelText('Breakfast Door Hangers cost per pack');
    expect(unitCost).toHaveValue('285');
    expect(unitCost).toHaveAttribute('readonly');
    expect(screen.queryByRole('button', { name: 'Save line' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save order costs' })).toBeNull();
    expect(screen.getByText("The shop's admin edits costs.")).toBeInTheDocument();
  });
  it('an admin edits them', async () => {
    signInAs(['printer_admin']);
    render(<OrderCostsPanel orderId="ord-1" subtotal={840} />);
    const unitCost = await screen.findByLabelText('Breakfast Door Hangers cost per pack');
    expect(unitCost).not.toHaveAttribute('readonly');
    expect(screen.getByRole('button', { name: 'Save line' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save order costs' })).toBeInTheDocument();
  });
});

const order = {
  id: 'o1', order_number: 'ORD-1',
  line_items: [{ id: 'a', product_name: 'Voucher', quantity: 3, needs_proof: false, proof_status: null }],
} as unknown as Order;
const shipment = (id: string, ordinal: number, held: boolean) => ({
  id, organization_id: 'o', portal_id: 'p', source_order_id: 'o1', kind: 'shipment', formation: 'single', channel: 'hotel_portal',
  ordinal, partition_key: null, release_state: held ? 'held_for_proof' : 'released', release_attempts: 0, released_at: null,
  released_by_id: null, frozen_at: held ? null : '2026-11-03', reference: 'ORD-1', references: [], subtotal: '0', freight: '0',
  tax: '0', total: '0', cancelled_at: null, cancel_reason: null, line_item_ids: ['a'], holds: [],
  created_at: '2026-11-03', updated_at: '2026-11-03',
}) as ReleaseUnit;
const units = [shipment('u1', 1, true), shipment('u2', 2, false)];

describe('cancelling held groups', () => {
  it('Desk is not offered it', () => {
    signInAs(['order_desk']);
    render(<ReleaseUnitsPanel order={order} units={units} onChanged={async () => {}} />);
    expect(screen.queryByRole('button', { name: 'Cancel held groups' })).toBeNull();
  });
  it('an admin is', () => {
    signInAs(['printer_admin']);
    render(<ReleaseUnitsPanel order={order} units={units} onChanged={async () => {}} />);
    expect(screen.getByRole('button', { name: 'Cancel held groups' })).toBeInTheDocument();
  });
});

describe('bulk reprice', () => {
  const grid = () =>
    render(<MemoryRouter><ProductManagementGrid portalId="p1" /></MemoryRouter>);
  it('Desk has no Bulk reprice link', async () => {
    signInAs(['order_desk']);
    grid();
    // Desk keeps adding products, so the toolbar is there; only the link is gone.
    expect(await screen.findByRole('button', { name: '+ Add Product' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Bulk reprice' })).toBeNull();
  });
  it('an admin has it', async () => {
    signInAs(['printer_admin']);
    grid();
    expect(await screen.findByRole('link', { name: 'Bulk reprice' })).toBeInTheDocument();
  });
});
