import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import PrinterOrdersPage from '../PrinterOrdersPage';

/** Clayton (16 Dec 2026): an order held only because its product type is
 * unknown carries "Held — product type unknown" in the orders list, never
 * "Held for proof"; an order held for its proof still says so. */

const orders = [
  { id: 'o1', order_number: 'ORD-TAYLOR', rgi_order_number: null, portal_id: 'p1', placed_at: '2026-12-16T10:00:00Z', line_items: [{}], total: '10.00', status: 'submitted', release_state: 'held_for_proof' },
  { id: 'o2', order_number: 'ORD-PROOF', rgi_order_number: null, portal_id: 'p1', placed_at: '2026-12-16T11:00:00Z', line_items: [{}], total: '10.00', status: 'submitted', release_state: 'held_for_proof' },
];
vi.mock('../../api/orders', () => ({ listPrinterOrders: vi.fn(() => Promise.resolve(orders)) }));
vi.mock('../../api/portals', () => ({ listPortals: vi.fn(() => Promise.resolve([{ id: 'p1', name: 'Sandbox Hotel' }])) }));
vi.mock('../../api/releaseUnits', () => ({
  listHeldQueue: vi.fn(() => Promise.resolve([
    { unit_id: 'u1', kind: 'shipment', source_order_id: 'o1', order_number: 'ORD-TAYLOR', reference: 'G1', release_state: 'held_for_proof', age_seconds: 60, open_holds: [{ reason: 'class_unknown', detail: null }] },
    { unit_id: 'u2', kind: 'shipment', source_order_id: 'o2', order_number: 'ORD-PROOF', reference: 'G2', release_state: 'held_for_proof', age_seconds: 60, open_holds: [{ reason: 'awaiting_proof', detail: 'Menu' }] },
  ])),
}));

describe('the orders list held pill', () => {
  it('names a non-proof hold and keeps "Held for proof" for a proof', async () => {
    render(
      <MemoryRouter>
        <PrinterOrdersPage />
      </MemoryRouter>,
    );
    const taylorRow = (await screen.findByText('ORD-TAYLOR')).closest('tr')!;
    expect(await screen.findByText('Held — product type unknown')).toBeInTheDocument();
    expect(taylorRow).toHaveTextContent('Held — product type unknown');
    expect(taylorRow).not.toHaveTextContent(/proof/i);
    const proofRow = screen.getByText('ORD-PROOF').closest('tr')!;
    expect(proofRow).toHaveTextContent('Held for proof');
  });
});
