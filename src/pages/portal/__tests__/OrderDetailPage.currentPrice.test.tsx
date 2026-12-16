import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';
import OrderDetailPage from '../OrderDetailPage';

/** Price override (Clayton 09:34, 16 Dec 2026): "the buyer's order page
 * shows the current (overridden) price; no email." The page reads the line
 * total, subtotal and total from the order as the server answers it now,
 * never from the catalogue's price, and shows no "changed" mark. */

vi.mock('../../../api/orders', () => ({
  getMyOrder: vi.fn().mockResolvedValue({
    id: 'o1', order_number: 'ORD-1', status: 'submitted', payment_method: 'invoice',
    // After an override from $420.00 to $400.00 a pack: the current money.
    subtotal: 400, shipping_cost: 9.99, tax_amount: 5, total: 414.99,
    po_number: null, notes: null, tracking_number: null, production_status: null,
    shipping_address: { name: 'Front Desk', line1: '325 Ward Pkwy', city: 'Kansas City', state: 'MO', postal_code: '64112', country: 'US' },
    line_items: [{ id: 'li1', product_id: 'prod-dh', product_name: 'Door Hangers', quantity: 1, unit_price: 400, line_total: 400, size: null, color: null, needs_proof: false, proof_status: null }],
  }),
}));
vi.mock('../../../api/shipping', () => ({ getTrackingInfo: vi.fn() }));
vi.mock('../../../contexts/CartContext', () => ({ useCart: () => ({ addItem: vi.fn() }) }));
vi.mock('../../../contexts/PortalContext', () => ({
  // The catalogue still says $420.00: the order page must not show it.
  usePortalContext: () => ({ products: [{ id: 'prod-dh', name: 'Door Hangers', pack_size: 1, pack_price: 420, pricing_tiers: [{ min_qty: 1, max_qty: null, unit_price: 420 }] }] }),
}));

describe("the buyer's order page after a price override", () => {
  it('shows the current line total, subtotal and total, and no old price', async () => {
    render(
      <MemoryRouter initialEntries={['/p/raphael/orders/o1']}>
        <Routes>
          <Route path="/p/:slug/orders/:orderId" element={<OrderDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText('ORD-1')).toBeInTheDocument();
    const page = document.body;
    expect(within(page).getAllByText('$400.00').length).toBeGreaterThanOrEqual(2);
    expect(within(page).getByText('$414.99')).toBeInTheDocument();
    expect(page.textContent).not.toContain('$420.00');
    expect(page.textContent?.toLowerCase()).not.toContain('overrid');
  });
});
