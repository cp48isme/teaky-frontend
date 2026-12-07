import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import OrderEntryPage from '../OrderEntryPage';

/** Fable on backend #413 (O7): an order saved on a customer's behalf while
 * the portal's customer email is off says the customer was not emailed. */

const product = { id: 'p-bc', name: 'Business cards, 3.5 x 2', sku: 'BC-100', pack_size: 250, lead_time_band: 'days_2_5', pricing_tiers: [{ min_qty: 1, max_qty: null, unit_price: 68 }], base_price: 68 };
const past = {
  id: 'o-10391', order_number: 'T-10391', po_number: 'HIE-4471', portal_id: 'portal-1', placed_at: '2026-10-14T15:00:00Z', needed_by: '2026-10-20', status: 'submitted',
  shipping_address: { name: 'Holiday Inn Express Atlanta Airport North', attention: 'Front desk', line1: '1380 Virginia Ave', city: 'Atlanta', state: 'GA', postal_code: '30344', country: 'US' },
  ordering_contact: { name: 'Pat Buyer', title: 'GM', email: 'pat@example.com', phone: '404-555-0100' },
  for_whom: { name: 'Sam Front', title: 'Front desk', email: null, phone: null },
  line_items: [{ id: 'l1', product_id: 'p-bc', product_name: 'Business cards, 3.5 x 2', quantity: 2, pack_size: 250, unit_price: 62, line_total: 124 }],
};
let outcome: string = 'off_for_portal';
const createOrderOnBehalf = vi.fn(() => Promise.resolve({ id: 'o-new', order_number: 'T-10443', portal_id: 'portal-1', customer_emailed: outcome }));
vi.mock('../../api/orders', () => ({
  getPrinterOrder: vi.fn(() => Promise.resolve(past)),
  createOrderOnBehalf: (...args: unknown[]) => createOrderOnBehalf(...(args as [])),
}));
vi.mock('../../api/portals', () => ({ listPortals: vi.fn(() => Promise.resolve([{ id: 'portal-1', name: 'Holiday Inn Express Atlanta Airport North', slug: 'hie-atl' }])) }));
vi.mock('../../api/products', () => ({ listProducts: vi.fn(() => Promise.resolve([product])) }));

async function saveReorder() {
  render(
    <MemoryRouter initialEntries={['/orders/entry?reorder=o-10391']}>
      <OrderEntryPage />
    </MemoryRouter>,
  );
  await waitFor(() => expect((screen.getByLabelText('Contact name') as HTMLInputElement).value).toBe('Pat Buyer'));
  await userEvent.click(screen.getByTestId('save-order'));
  await waitFor(() => expect(createOrderOnBehalf).toHaveBeenCalled());
}

describe('Order entry, when the customer was not emailed', () => {
  it('says so beside the saved order, with the way to the portal setting', async () => {
    outcome = 'off_for_portal';
    await saveReorder();
    expect(await screen.findByTestId('not-emailed')).toHaveTextContent('Not emailed: customer email is off for this portal.');
    expect(screen.getByTestId('not-emailed-setting')).toHaveAttribute('href', '/portals/portal-1');
  });

  it('says nothing when the confirmation went', async () => {
    outcome = 'emailed';
    await saveReorder();
    await screen.findByText('T-10443');
    expect(screen.queryByTestId('not-emailed')).toBeNull();
  });
});
