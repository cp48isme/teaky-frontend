import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import OrderDetailPage, { BUYER_PROOF_ORDER_CANCELLED, buyerProof } from '../pages/portal/OrderDetailPage';
import { buyerGroupStatus } from '../lib/proofStatusCopy';
import type { LineItem } from '../types/order';
import type { ReleaseUnit } from '../types/releaseUnit';

/** Deploy 5 (7 Dec 2026), the buyer side — Clayton's yes, 8 Dec 2026 (morning list, item 3) (tier 4): a
 * cancelled order shows the buyer no live proof state. A line reads "Proof:
 * not needed — the order was cancelled"; its group reads "Cancelled." in
 * place of "Waiting for your proof". */

const pendingLine = { id: 'l1', product_id: 'p1', product_name: 'Parking Passes', quantity: 1000, unit_price: 0.07, line_total: 70, size: null, color: null, needs_proof: true, proof_status: 'pending' } as unknown as LineItem;
let buyerOrder: Record<string, unknown> = {};

vi.mock('../api/orders', () => ({ getMyOrder: vi.fn(() => Promise.resolve(buyerOrder)) }));
vi.mock('../api/shipping', () => ({ getTrackingInfo: vi.fn() }));
vi.mock('../contexts/CartContext', () => ({ useCart: () => ({ addItem: vi.fn() }) }));
vi.mock('../contexts/PortalContext', () => ({ usePortalContext: () => ({ products: [] }) }));

describe('the buyer order page on a cancelled order', () => {
  it('shows no "Proof: pending", and its group reads "Cancelled."', async () => {
    buyerOrder = {
      id: 'o1', order_number: 'ORD-F055E828', status: 'cancelled', payment_method: 'invoice', subtotal: 70, shipping_cost: 0, tax_amount: 0, total: 70,
      po_number: null, notes: null, tracking_number: null, production_status: null,
      shipping_address: { name: 'Front Desk', line1: '325 Ward Pkwy', city: 'Kansas City', state: 'MO', postal_code: '64112', country: 'US' }, line_items: [pendingLine],
      release_units: [{ id: 's1', kind: 'shipment', ordinal: 1, holds: [{ id: 'h1', reason: 'awaiting_proof', cleared_at: null }], frozen_at: null, cancelled_at: null, line_item_ids: ['l1'] }],
    };
    render(
      <MemoryRouter initialEntries={['/p/raphael/orders/o1']}>
        <Routes>
          <Route path="/p/:slug/orders/:orderId" element={<OrderDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('line-proof')).toHaveTextContent(`Proof: ${BUYER_PROOF_ORDER_CANCELLED}`);
    expect(screen.queryByText(/Proof: pending/)).toBeNull();
    expect(screen.getByTestId('buyer-group-status')).toHaveTextContent('Cancelled.');
    expect(screen.queryByText(/Waiting for your proof/)).toBeNull();
  });

  it('a live order still reads its proof state', () => {
    expect(buyerProof('submitted', 'pending')).toEqual({ words: 'pending', className: 'text-yellow-600' });
    expect(buyerProof('cancelled', 'pending').words).toBe('not needed — the order was cancelled');
    expect(buyerProof('cancelled', 'approved').words).toBe('approved');
    const live = { holds: [], frozen_at: null, cancelled_at: null } as unknown as ReleaseUnit;
    expect(buyerGroupStatus(live, [pendingLine], true)).toBe('Cancelled.');
    expect(buyerGroupStatus(live, [pendingLine])).toMatch(/^Waiting for your proof: Parking Passes/);
  });
});
