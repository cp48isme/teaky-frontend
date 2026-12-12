import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import HeldPage from '../HeldPage';
import type { TaylorPoolLine } from '../../../types/production';

/** h4ul (12 Dec 2026): a held Taylor pool row whose art no pull can fix
 * (upload_offered, #475) offers "Add art" only; "fetch now" stays on a row a
 * later fetch may still fix (a timeout). */

const base = {
  line_no: 1, product: 'PHC_BC', quantity: 1, pack: 500, cards: 500,
  source_created_at: '2026-11-06T00:00:00Z', art_state: 'hold',
  held_by: [], stock: '', canonical_error: null,
};

const goneLine = {
  ...base, id: 'pool-gone', po: 'W700002', received_at: '2026-12-06T23:40:00Z',
  art_error: 'Taylor no longer has this art file.',
  line_item_id: 'line-2', order_id: 'order-2', upload_offered: true, canonical_state: 'written',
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
  listTaylorPool: vi.fn(() => Promise.resolve([goneLine, timedOutLine])),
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

describe('Held: "fetch now" beside "Add art" (h4ul)', () => {
  it('offers Add art and no fetch now on a row no pull can fix, and fetch now on a row a fetch may fix', async () => {
    render(
      <MemoryRouter>
        <HeldPage />
      </MemoryRouter>,
    );
    await screen.findByText('W700002');
    const gone = rowOf('W700002');
    expect(within(gone).getByTestId('pool-art-upload')).toBeInTheDocument();
    expect(within(gone).queryByRole('button', { name: 'fetch now' })).toBeNull();

    const timedOut = rowOf('W700001');
    expect(within(timedOut).getByRole('button', { name: 'fetch now' })).toBeInTheDocument();
    expect(within(timedOut).queryByTestId('pool-art-upload')).toBeNull();
  });
});
