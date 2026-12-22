import { render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import OrderDetailPage from '../OrderDetailPage';
import MyOrdersPage from '../MyOrdersPage';
import OrderConfirmationPage from '../OrderConfirmationPage';

// Clayton, 22 Dec 2026 (item 5), what a hotel sees on a closed order:
// - "Every job on the order closed: the order page shows the notice and DROPS
//   the status reading and the step tracker. My orders shows the notice in
//   place of the status. A reopened confirmation page shows the notice and
//   drops 'It goes straight to the printer as ordered' and 'go to the printer
//   now'. 'Proof: pending' is hidden while the notice shows. Reorder stays."
// - "Only some jobs closed: the status and step tracker STAY, and only the
//   closed group shows the notice."
// (Not Clayton's words: the "never says In production with Not going to
// production" tests below hold for the every-job-closed case only, where the
// status reading is dropped; a partly closed order keeps its status, per Q5.)
// The notice is the API's production_notice, printed as sent; the order-level
// notice is present only when every production unit is closed (backend #507).

const NOTICE = 'Not going to production — Single Source will contact you.';

const { getMyOrder, listMyOrders } = vi.hoisted(() => ({ getMyOrder: vi.fn(), listMyOrders: vi.fn() }));
vi.mock('../../../api/orders', () => ({ getMyOrder, listMyOrders }));
vi.mock('../../../api/shipping', () => ({ getTrackingInfo: vi.fn() }));
vi.mock('../../../contexts/CartContext', () => ({ useCart: () => ({ addItem: vi.fn() }) }));
vi.mock('../../../contexts/PortalContext', () => ({
  usePortalContext: () => ({
    portal: { name: 'The Raphael Hotel', slug: 'raphael', brand_config: { support_name: 'RGI orders', support_email: null, support_phone: null } },
    products: [],
    loading: false,
  }),
}));

const menu = { id: 'li-menu', product_id: 'p1', product_name: 'Breakfast Menu', quantity: 2, unit_price: 10, line_total: 20, size: null, color: null, needs_proof: true, proof_status: 'pending' };
const passes = { id: 'li-pass', product_id: 'p2', product_name: 'Parking Passes', quantity: 5, unit_price: 1, line_total: 5, size: null, color: null, needs_proof: false, proof_status: null };

function unit(over: object) {
  return {
    id: 'u', portal_id: 'p', kind: 'shipment', formation: 'single', channel: 'hotel_portal',
    ordinal: 1, release_state: null, released_at: null, frozen_at: null,
    reference: 'ORD-1-1', subtotal: '0', freight: '0', tax: '0', total: '0', cancelled_at: null,
    line_item_ids: [], holds: [], created_at: '2026-12-15', updated_at: '2026-12-15', ...over,
  };
}

function order(over: object) {
  return {
    id: 'o1', order_number: 'ORD-1', status: 'in_production', production_status: 'in_production', payment_method: 'invoice',
    placed_at: '2026-12-15T15:00:00Z',
    subtotal: 25, shipping_cost: 0, tax_amount: 0, total: 25, po_number: null, notes: null, tracking_number: null,
    shipping_address: { name: 'Front Desk', line1: '325 Ward Pkwy', city: 'Kansas City', state: 'MO', postal_code: '64112', country: 'US' },
    line_items: [menu, passes],
    release_state: null,
    ...over,
  };
}

/** Every job closed: the order and both groups carry the notice. */
const allClosed = order({
  production_notice: NOTICE,
  release_units: [
    unit({ id: 'g1', ordinal: 1, reference: 'ORD-1-1', line_item_ids: ['li-menu'], production_notice: NOTICE }),
    unit({ id: 'g2', ordinal: 2, reference: 'ORD-1-2', line_item_ids: ['li-pass'], production_notice: NOTICE }),
    unit({ id: 'p1', kind: 'production', line_item_ids: ['li-menu', 'li-pass'], production_notice: NOTICE }),
  ],
});

/** One job closed of two: no order-level notice; only the closed group carries it. */
const partlyClosed = order({
  status: 'submitted',
  production_status: null,
  production_notice: null,
  release_units: [
    unit({ id: 'g1', ordinal: 1, reference: 'ORD-1-1', line_item_ids: ['li-menu'], production_notice: NOTICE }),
    unit({ id: 'g2', ordinal: 2, reference: 'ORD-1-2', line_item_ids: ['li-pass'], release_state: 'released', frozen_at: '2026-12-15T16:00:00Z' }),
    unit({ id: 'p1', kind: 'production', line_item_ids: ['li-menu'], production_notice: NOTICE }),
    unit({ id: 'p2', kind: 'production', line_item_ids: ['li-pass'], release_state: 'released' }),
  ],
});

function renderAt(path: string, route: string, element: ReactElement) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={route} element={element} />
      </Routes>
    </MemoryRouter>,
  );
}

const renderDetail = () => renderAt('/p/raphael/orders/o1', '/p/:slug/orders/:orderId', <OrderDetailPage />);
const renderList = () => renderAt('/p/raphael/orders', '/p/:slug/orders', <MyOrdersPage />);
const renderConfirmation = () =>
  renderAt('/p/raphael/orders/o1/confirmation', '/p/:slug/orders/:orderId/confirmation', <OrderConfirmationPage />);

beforeEach(() => {
  getMyOrder.mockReset();
  listMyOrders.mockReset();
});

describe('Order page, every job closed', () => {
  it('shows the notice, drops the status reading and the tracker, hides "Proof: pending", keeps Reorder', async () => {
    getMyOrder.mockResolvedValue(allClosed);
    const { container } = renderDetail();
    expect(await screen.findByText('ORD-1')).toBeInTheDocument();
    expect(screen.getByTestId('buyer-production-notice').textContent).toBe(NOTICE);
    expect(screen.queryByTestId('order-status-reading')).toBeNull();
    expect(screen.queryByTestId('order-step-tracker')).toBeNull();
    expect(container.textContent).not.toContain('Proof: pending');
    expect(screen.getByRole('button', { name: 'Reorder' })).toBeInTheDocument();
  });

  it('never says "In production" with "Not going to production"', async () => {
    getMyOrder.mockResolvedValue(allClosed);
    const { container } = renderDetail();
    expect(await screen.findByText('ORD-1')).toBeInTheDocument();
    expect(container.textContent).toContain('Not going to production');
    expect(container.textContent).not.toMatch(/in production/i);
  });
});

describe('Order page, only some jobs closed', () => {
  it('keeps the status and the tracker, and only the closed group shows the notice', async () => {
    getMyOrder.mockResolvedValue(partlyClosed);
    renderDetail();
    expect(await screen.findByText('ORD-1')).toBeInTheDocument();
    expect(screen.queryByTestId('buyer-production-notice')).toBeNull();
    expect(screen.getByTestId('order-status-reading')).toHaveTextContent('Submitted');
    expect(screen.getByTestId('order-step-tracker')).toBeInTheDocument();
    const groups = screen.getAllByTestId('buyer-group');
    expect(groups).toHaveLength(2);
    expect(within(groups[0]).getByTestId('buyer-group-status').textContent).toBe(NOTICE);
    expect(within(groups[1]).getByTestId('buyer-group-status').textContent).not.toContain('Not going to production');
    // The proof reading is hidden only while the order-level notice shows.
    expect(within(groups[0]).getByTestId('line-proof')).toHaveTextContent('Proof: pending');
  });
});

describe('My orders', () => {
  it('every job closed: shows the notice in place of the status, never "In production" with it', async () => {
    listMyOrders.mockResolvedValue([allClosed]);
    const { container } = renderList();
    expect(await screen.findByText('ORD-1')).toBeInTheDocument();
    expect(screen.getByTestId('order-production-notice').textContent).toBe(NOTICE);
    expect(screen.queryByTestId('order-status')).toBeNull();
    expect(container.textContent).not.toMatch(/in production/i);
    expect(screen.getByRole('button', { name: 'Reorder' })).toBeInTheDocument();
  });

  it('only some jobs closed: the status stays and no notice', async () => {
    listMyOrders.mockResolvedValue([partlyClosed]);
    renderList();
    expect(await screen.findByText('ORD-1')).toBeInTheDocument();
    expect(screen.getByTestId('order-status')).toHaveTextContent('Submitted');
    expect(screen.queryByTestId('order-production-notice')).toBeNull();
  });
});

describe('Confirmation page, reopened', () => {
  it('every job closed: shows the notice and drops "go to the printer now"', async () => {
    getMyOrder.mockResolvedValue(allClosed);
    const { container } = renderConfirmation();
    expect(await screen.findByText('ORD-1')).toBeInTheDocument();
    expect(screen.getByTestId('buyer-production-notice').textContent).toBe(NOTICE);
    expect(screen.queryByTestId('order-status')).toBeNull();
    expect(container.textContent).not.toContain('go to the printer now');
    expect(container.textContent).not.toContain('goes straight to the printer');
  });

  it('every job closed, one group: drops "It goes straight to the printer as ordered"', async () => {
    getMyOrder.mockResolvedValue({
      ...allClosed,
      line_items: [passes],
      release_units: [unit({ id: 'g1', line_item_ids: ['li-pass'], production_notice: NOTICE })],
    });
    const { container } = renderConfirmation();
    expect(await screen.findByText('ORD-1')).toBeInTheDocument();
    expect(screen.getByText(/Parking Passes: no artwork is involved, so no proof is needed\./)).toBeInTheDocument();
    expect(container.textContent).not.toContain('It goes straight to the printer as ordered');
  });

  it('every job closed: never says "In production" with "Not going to production"', async () => {
    getMyOrder.mockResolvedValue(allClosed);
    const { container } = renderConfirmation();
    expect(await screen.findByText('ORD-1')).toBeInTheDocument();
    expect(container.textContent).toContain('Not going to production');
    expect(container.textContent).not.toMatch(/in production/i);
  });

  it('only some jobs closed: the status stays and no order-level notice', async () => {
    getMyOrder.mockResolvedValue(partlyClosed);
    renderConfirmation();
    expect(await screen.findByText('ORD-1')).toBeInTheDocument();
    expect(screen.getByTestId('order-status')).toHaveTextContent('Submitted');
    expect(screen.queryByTestId('buyer-production-notice')).toBeNull();
  });
});
