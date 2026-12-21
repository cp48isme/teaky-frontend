import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import HeldPage from '../HeldPage';
import type { TaylorPoolLine } from '../../../types/production';

/** Bead 7u1s item 4 (Clayton, 15 Dec 2026): a Taylor line held for "no art
 * URL on the line" is never offered "fetch now" — the backend always refuses
 * it (fetch_line_art: no art link, nothing to fetch). Add art shows where the
 * server offers it (upload_offered), as on every other row. */

const base = {
  line_no: 1, product: 'PHC_BC', quantity: 1, pack: 500, cards: 500,
  source_created_at: '2026-11-06T00:00:00Z', art_state: 'hold',
  held_by: [], stock: '', canonical_error: null,
};

const noUrlUnwritten = {
  ...base, id: 'pool-nourl', po: 'W693289', received_at: '2026-12-06T23:40:00Z',
  art_error: 'no art URL on the line',
  line_item_id: null, order_id: null, upload_offered: false, canonical_state: 'pending',
} as unknown as TaylorPoolLine;

const noUrlOffered = {
  ...base, id: 'pool-nourl-2', po: 'W693290', received_at: '2026-12-06T23:40:30Z',
  art_error: 'no art URL on the line',
  line_item_id: 'line-3', order_id: 'order-3', upload_offered: true, canonical_state: 'written',
} as unknown as TaylorPoolLine;

const timedOutLine = {
  ...base, id: 'pool-timeout', po: 'W700001', received_at: '2026-12-06T23:41:00Z',
  art_error: 'art download timed out: https://procure.taylorcommunications.com/art/W700001_L1.pdf',
  line_item_id: null, order_id: null, upload_offered: false, canonical_state: 'pending',
} as unknown as TaylorPoolLine;

vi.mock('../../../lib/roles', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../lib/roles')>()),
  currentRoles: () => ['printer_admin'],
}));
vi.mock('../../../api/releaseUnits', () => ({
  listHeldQueue: vi.fn(() => Promise.resolve([])),
  clearUnitHold: vi.fn(),
}));
vi.mock('../../../api/orders', () => ({
  listPrinterOrders: vi.fn(() => Promise.resolve([])),
}));
vi.mock('../../../api/production', () => ({
  listTaylorPool: vi.fn(() => Promise.resolve([noUrlUnwritten, noUrlOffered, timedOutLine])),
  getProductionSettings: vi.fn(() => Promise.resolve({ split_when_unplaceable: false, gang_whole_orders: true, hold_age_days: 2, shop_name: 'Single Source', timezone: 'America/Chicago' })),
  updateProductionSettings: vi.fn(),
  getSpecSuggestion: vi.fn(),
  getBatchPage: vi.fn(),
  fetchTaylorLineArt: vi.fn(),
  pullTaylorNow: vi.fn(),
  getTaylorPull: vi.fn(),
}));

function rowOf(po: string): HTMLElement {
  const order = screen.getByText(po);
  const row = order.closest('div[style*="grid"]');
  if (!(row instanceof HTMLElement)) throw new Error(`no row for ${po}`);
  return row;
}


describe('Held: no fetch now on a line Taylor sent with no art link (7u1s item 4)', () => {
  it('offers no fetch now on a no-art-URL line, Add art where the server offers it, and fetch now where a fetch may fix it', async () => {
    render(
      <MemoryRouter>
        <HeldPage />
      </MemoryRouter>,
    );
    await screen.findByText('W693289');
    const unwritten = rowOf('W693289');
    expect(within(unwritten).queryByRole('button', { name: 'fetch now' })).toBeNull();
    expect(within(unwritten).getByTestId('held-no-art-link')).toHaveTextContent('no art link in Taylor yet; a pull brings it once Taylor adds one');

    const offered = rowOf('W693290');
    expect(within(offered).queryByRole('button', { name: 'fetch now' })).toBeNull();
    expect(within(offered).getByTestId('pool-art-upload')).toBeInTheDocument();

    const timedOut = rowOf('W700001');
    expect(within(timedOut).getByRole('button', { name: 'fetch now' })).toBeInTheDocument();
    expect(within(timedOut).queryByTestId('held-no-art-link')).toBeNull();
  });
});
