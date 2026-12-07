import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import HeldPage from '../HeldPage';
import type { TaylorPoolLine } from '../../../types/production';

/** Fix C (Clayton, 6 Dec 2026): "fetch now" on a held Taylor line fetches
 * that line's art only (POST /intake/taylor/pool/{id}/fetch-art), never a
 * pull of the whole window; the answer's sentence is what the page says. */

const heldLine = {
  id: 'pool-1', po: 'W700001', line_no: 1, product: 'PHC_BC', quantity: 1, pack: 500, cards: 500,
  source_created_at: '2026-11-06T00:00:00Z', received_at: '2026-12-06T23:40:00Z',
  art_state: 'hold', art_error: 'art download timed out: https://procure.taylorcommunications.com/art/W700001_L1.pdf',
  held_by: [], stock: '', line_item_id: null, canonical_state: 'pending', canonical_error: null,
} as unknown as TaylorPoolLine;

const fetchTaylorLineArt = vi.fn(() =>
  Promise.resolve({
    line_id: 'pool-1', po: 'W700001', line_no: 1, art_state: 'fetched', art_error: null, attached: false,
    sentence: 'The art for W700001 line 1 arrived. The line becomes an order on the next pull, with its art.',
  }),
);
const pullTaylorNow = vi.fn();

vi.mock('../../../api/releaseUnits', () => ({
  listHeldQueue: vi.fn(() => Promise.resolve([])),
  clearUnitHold: vi.fn(),
}));
vi.mock('../../../api/orders', () => ({
  listPrinterOrders: vi.fn(() => Promise.resolve([])),
}));
vi.mock('../../../api/production', () => ({
  listTaylorPool: vi.fn(() => Promise.resolve([heldLine])),
  getProductionSettings: vi.fn(() => Promise.resolve({ split_when_unplaceable: false, gang_whole_orders: true, hold_age_days: 2, shop_name: 'Single Source', timezone: 'America/Chicago' })),
  updateProductionSettings: vi.fn(),
  getSpecSuggestion: vi.fn(),
  getBatchPage: vi.fn(),
  fetchTaylorLineArt: (...args: unknown[]) => fetchTaylorLineArt(...(args as [])),
  pullTaylorNow: (...args: unknown[]) => pullTaylorNow(...(args as [])),
  getTaylorPull: vi.fn(),
}));

describe('"fetch now" on a held Taylor line (fix C)', () => {
  it("fetches that line's art only, never a pull, and says what happened", async () => {
    render(
      <MemoryRouter>
        <HeldPage />
      </MemoryRouter>,
    );
    const button = await screen.findByRole('button', { name: 'fetch now' });
    await userEvent.click(button);
    await waitFor(() => expect(fetchTaylorLineArt).toHaveBeenCalledTimes(1));
    expect(fetchTaylorLineArt).toHaveBeenCalledWith('pool-1');
    expect(pullTaylorNow).not.toHaveBeenCalled();
    expect(await screen.findByTestId('pull-result')).toHaveTextContent(
      'The art for W700001 line 1 arrived. The line becomes an order on the next pull, with its art.',
    );
  });
});
