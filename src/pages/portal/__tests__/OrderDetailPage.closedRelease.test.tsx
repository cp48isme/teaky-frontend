import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';
import OrderDetailPage from '../OrderDetailPage';

// Clayton, 16 Dec 2026 14:06 (ruling 3b (c)): "The buyer does NOT see
// "closed". The buyer's order shows: "Not going to production — Single Source
// will contact you." No reason, no person." The buyer's read (backend #507)
// carries release_state null and production_notice in place of a closed state.

const NOTICE = 'Not going to production — Single Source will contact you.';

const { menu, unit } = vi.hoisted(() => {
  const menu = { id: 'li-menu', product_id: 'p1', product_name: 'Breakfast Menu', quantity: 2, unit_price: 10, line_total: 20, size: null, color: null, needs_proof: false, proof_status: null };
  const unit = (over: object) => ({
    id: 'u', portal_id: 'p', kind: 'shipment', formation: 'single', channel: 'hotel_portal',
    ordinal: 1, release_state: null, released_at: null, frozen_at: '2026-12-15T15:00:00Z',
    reference: 'ORD-1-1', subtotal: '0', freight: '0', tax: '0', total: '0', cancelled_at: null,
    line_item_ids: ['li-menu'], holds: [], created_at: '2026-12-15', updated_at: '2026-12-15', ...over,
  });
  return { menu, unit };
});

vi.mock('../../../api/orders', () => ({
  getMyOrder: vi.fn().mockResolvedValue({
    id: 'o1', order_number: 'ORD-1', status: 'submitted', payment_method: 'invoice',
    subtotal: 20, shipping_cost: 0, tax_amount: 0, total: 20, po_number: null, notes: null, tracking_number: null, production_status: null,
    shipping_address: { name: 'Front Desk', line1: '325 Ward Pkwy', city: 'Kansas City', state: 'MO', postal_code: '64112', country: 'US' },
    line_items: [menu],
    release_state: null,
    production_notice: 'Not going to production — Single Source will contact you.',
    release_units: [
      unit({ id: 'u1', production_notice: 'Not going to production — Single Source will contact you.' }),
      unit({ id: 'u2', kind: 'production', production_notice: 'Not going to production — Single Source will contact you.' }),
    ],
  }),
}));
vi.mock('../../../api/shipping', () => ({ getTrackingInfo: vi.fn() }));
vi.mock('../../../contexts/CartContext', () => ({ useCart: () => ({ addItem: vi.fn() }) }));
vi.mock('../../../contexts/PortalContext', () => ({ usePortalContext: () => ({ products: [] }) }));

describe('OrderDetailPage — a closed release, in the hotel’s words', () => {
  it('shows "Not going to production — Single Source will contact you." and never "closed"', async () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/p/raphael/orders/o1']}>
        <Routes>
          <Route path="/p/:slug/orders/:orderId" element={<OrderDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText('ORD-1')).toBeInTheDocument();
    expect(screen.getByTestId('buyer-production-notice')).toHaveTextContent(NOTICE);
    const groups = screen.getAllByTestId('buyer-group');
    expect(groups).toHaveLength(1);
    expect(within(groups[0]).getByTestId('buyer-group-status')).toHaveTextContent(NOTICE);
    // Not "going to the printer", and no closed vocabulary anywhere.
    expect(container.textContent).not.toMatch(/going to the printer|sent to the printer/);
    expect(container.textContent).not.toMatch(/\bclosed\b/i);
  });
});
