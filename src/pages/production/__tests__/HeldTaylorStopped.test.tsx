import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import HeldPage from '../HeldPage';
import type { TaylorPoolLine } from '../../../types/production';

/** Fable on fe #193 (7 Dec 2026): Held lists what a person acts on. A Taylor
 * pool row Taylor shows cancelled or shipped (backend #416) is never written
 * and needs nothing, so Held gives one counted line linking to All Channel
 * Orders, never a row, and its "held" count leaves them out. */

const row = (id: string, stop: 'cancelled' | 'shipped'): TaylorPoolLine => ({
  id, po: `W79${id}`, line_no: 1, product: 'BB-STD-BC', quantity: 1, pack: 250, cards: 250,
  source_created_at: '2026-12-07T09:00:00Z', received_at: '2026-12-07T09:12:00Z', art_state: 'missing', art_error: null,
  held_by: [], stock: '120#', line_item_id: null, order_number: null, canonical_state: 'blocked',
  canonical_error: `Taylor shows this PO ${stop}; it is not written or batched.`, taylor_status: stop === 'cancelled' ? 'Cancelled' : 'Shipped', taylor_stop: stop,
});

let pool: TaylorPoolLine[] = [];
vi.mock('../../../api/releaseUnits', () => ({ listHeldQueue: vi.fn(() => Promise.resolve([])), getHeldCounts: vi.fn(() => Promise.resolve({ orders: 0, lines: 0, batches: 0 })), clearUnitHold: vi.fn(), splitHoldOnce: vi.fn() }));
vi.mock('../../../api/orders', () => ({ listPrinterOrders: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../api/production', () => ({
  listBatches: vi.fn(() => Promise.resolve([])),
  markHalfBatch: vi.fn(),
  listTaylorPool: vi.fn(() => Promise.resolve(pool)),
  getProductionSettings: vi.fn(() => Promise.resolve({ production_view: 'cards', split_when_unplaceable: false, gang_whole_orders: true, hold_age_days: 2, shop_name: 'Single Source', timezone: 'America/Chicago' })),
  updateProductionSettings: vi.fn(),
  getSpecSuggestion: vi.fn(),
  pullTaylorNow: vi.fn(),
  getTaylorPull: vi.fn(() => Promise.resolve(null)),
  getBatchPage: vi.fn(),
}));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../api/organizations', () => ({ getMyOrganization: vi.fn(), getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o', name: 'S', mark: { url: 'x', alt: 'S', source: 'shop_profile' } })) }));

function mount() {
  return render(
    <MemoryRouter>
      <HeldPage readOnly={false} />
    </MemoryRouter>,
  );
}

describe('Held and Taylor rows Taylor shows stopped', () => {
  it('one line with the count and a link to All Channel Orders; not counted as held', async () => {
    pool = [row('1', 'cancelled'), row('2', 'shipped'), row('3', 'cancelled')];
    mount();
    const line = await screen.findByTestId('held-taylor-stopped');
    expect(line).toHaveTextContent('3 Taylor rows are not written: Taylor shows them cancelled or shipped.');
    expect(screen.getByRole('link', { name: 'See them on All Channel Orders' })).toHaveAttribute('href', '/production/orders');
    expect(await screen.findByTestId('held-counts')).toHaveTextContent('0 orders held');
    expect(screen.queryByText('W791')).toBeNull();
  });

  it('no line when there are none', async () => {
    pool = [];
    mount();
    await screen.findByTestId('held-counts');
    expect(screen.queryByTestId('held-taylor-stopped')).toBeNull();
  });
});
