import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import PrinterOrdersPage from '../PrinterOrdersPage';

/** Wording 7 (functional audit A-G22, A-G24, 7 Dec 2026): a cancelled order
 * that was held shows no empty amber pill beside "cancelled"; the held queue
 * says each hold in words, never its code. */

const orders = [
  { id: 'o1', order_number: 'ORD-CANCELLED', rgi_order_number: null, portal_id: 'p1', placed_at: '2026-12-07T10:00:00Z', line_items: [{}], total: '10.00', status: 'cancelled', release_state: 'needs_human' },
  { id: 'o2', order_number: 'ORD-HELD', rgi_order_number: null, portal_id: 'p1', placed_at: '2026-12-07T11:00:00Z', line_items: [{}], total: '10.00', status: 'submitted', release_state: 'held_for_proof' },
];
vi.mock('../../api/orders', () => ({ listPrinterOrders: vi.fn(() => Promise.resolve(orders)) }));
vi.mock('../../api/portals', () => ({ listPortals: vi.fn(() => Promise.resolve([{ id: 'p1', name: 'Sandbox Hotel' }])) }));
vi.mock('../../api/releaseUnits', () => ({
  listHeldQueue: vi.fn(() => Promise.resolve([
    { unit_id: 'u1', kind: 'shipment', order_id: 'o2', order_number: 'ORD-HELD', reference: 'G1', release_state: 'held_for_proof', age_seconds: 60, open_holds: [{ reason: 'awaiting_proof', detail: 'Menu' }] },
  ])),
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <PrinterOrdersPage />
    </MemoryRouter>,
  );
}

describe('the orders list', () => {
  it('a cancelled order carries no held pill; a held one still does', async () => {
    renderPage();
    const cancelledRow = (await screen.findByText('ORD-CANCELLED')).closest('tr')!;
    expect(within(cancelledRow).queryByText(/Check DocketManager|Held for proof|Releasing/)).toBeNull();
    expect(cancelledRow.querySelectorAll('.bg-amber-100')).toHaveLength(0);
    const heldRow = screen.getByText('ORD-HELD').closest('tr')!;
    expect(heldRow.querySelectorAll('.bg-amber-100')).toHaveLength(1);
  });

  it('the held queue says each hold in words', async () => {
    renderPage();
    await screen.findByText('ORD-CANCELLED');
    await userEvent.click(screen.getByRole('button', { name: 'Held for proof' }));
    const queue = await screen.findByTestId('held-queue');
    expect(queue).toHaveTextContent('Proof not approved yet: Menu');
    expect(queue).not.toHaveTextContent('awaiting_proof');
  });
});
