import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';
import OrderDetailPage from '../OrderDetailPage';

// Guardian 22 Dec 2026 08:40 item 7: the buyer's order page prints the API's
// production_notice as sent, on the order and on the group, not a frontend
// copy of the sentence. A text the frontend has never held proves it.

const SERVER_TEXT = 'Words the server chose for this order.';

const { menu, unit } = vi.hoisted(() => {
  const menu = { id: 'li-menu', product_id: 'p1', product_name: 'Breakfast Menu', quantity: 2, unit_price: 10, line_total: 20, size: null, color: null, needs_proof: false, proof_status: null };
  const unit = (over: object) => ({
    id: 'u', portal_id: 'p', kind: 'shipment', formation: 'single', channel: 'hotel_portal',
    ordinal: 1, release_state: null, released_at: null, frozen_at: '2026-12-15T15:00:00Z',
    reference: 'ORD-2-1', subtotal: '0', freight: '0', tax: '0', total: '0', cancelled_at: null,
    line_item_ids: ['li-menu'], holds: [], created_at: '2026-12-15', updated_at: '2026-12-15', ...over,
  });
  return { menu, unit };
});

vi.mock('../../../api/orders', () => ({
  getMyOrder: vi.fn().mockResolvedValue({
    id: 'o2', order_number: 'ORD-2', status: 'submitted', payment_method: 'invoice',
    subtotal: 20, shipping_cost: 0, tax_amount: 0, total: 20, po_number: null, notes: null, tracking_number: null, production_status: null,
    shipping_address: { name: 'Front Desk', line1: '325 Ward Pkwy', city: 'Kansas City', state: 'MO', postal_code: '64112', country: 'US' },
    line_items: [menu],
    release_state: null,
    production_notice: 'Words the server chose for this order.',
    release_units: [unit({ id: 'u1', production_notice: 'Words the server chose for this order.' })],
  }),
}));
vi.mock('../../../api/shipping', () => ({ getTrackingInfo: vi.fn() }));
vi.mock('../../../contexts/CartContext', () => ({ useCart: () => ({ addItem: vi.fn() }) }));
vi.mock('../../../contexts/PortalContext', () => ({ usePortalContext: () => ({ products: [] }) }));

describe("OrderDetailPage — the notice is the API's text", () => {
  it('prints production_notice as sent, on the order and on the group', async () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/p/raphael/orders/o2']}>
        <Routes>
          <Route path="/p/:slug/orders/:orderId" element={<OrderDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText('ORD-2')).toBeInTheDocument();
    expect(screen.getByTestId('buyer-production-notice').textContent).toBe(SERVER_TEXT);
    const groups = screen.getAllByTestId('buyer-group');
    expect(within(groups[0]).getByTestId('buyer-group-status').textContent).toBe(SERVER_TEXT);
    expect(container.textContent).not.toContain('Not going to production');
  });
});
