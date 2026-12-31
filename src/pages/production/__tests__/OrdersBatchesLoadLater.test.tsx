import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AllChannelOrdersPage, { BATCHES_FAILED_TEXT, BATCH_STATUS_FAILED, BATCH_STATUS_LOADING } from '../AllChannelOrdersPage';
import type { Order } from '../../../types/order';
import type { BatchSummary } from '../../../types/production';

/** The All Channel Orders lag (16 Dec 2026, Deploy 10): the table renders as
 * soon as the orders and the Taylor pool answer; the batches list (and the
 * held queue) fill in batch, stock and status when they answer. Until then a
 * line's status reads a loading word, never "Waiting for a batch"; if the
 * batches cannot be read, the lines stay, their status says so, and one line
 * above the table says why. */

const order = (id: string, po: string): Order =>
  ({
    id, order_number: `ORD-${id}`, po_number: po, placed_at: '2026-12-15T15:00:00Z', release_state: null, tags: [], channel: 'taylor',
    line_items: [{ id: `${id}-l1`, product_name: 'Business cards', product_sku: 'BC-1', quantity: 1, pack_size: 250 }],
  }) as unknown as Order;

const batch: BatchSummary = {
  unit_id: 'u-143', batch_number: 143, stock: '16 C2S', channel: 'press_run', used: 9, capacity: 24, blanks: 15, full: false, orders: 1, lines: 1, channels: ['press_run'],
  oldest_line_ref: 'W7001', oldest_line_age_seconds: 86400, release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false,
  fill_candidates: [], fillable_slots: 0, line_item_ids: ['o1-l1'],
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

let batches = deferred<BatchSummary[]>();
const listBatches = vi.fn(() => batches.promise);

vi.mock('../../../api/orders', () => ({
  listPrinterOrders: vi.fn(() => Promise.resolve([order('o1', 'W7001'), order('o2', 'W7002')])),
  listShopTags: vi.fn(() => Promise.resolve({ tags: [] })),
  updateOrder: vi.fn(),
}));
vi.mock('../../../api/production', () => ({
  listBatches: () => listBatches(),
  listTaylorPool: vi.fn(() => Promise.resolve([])),
  listTaylorPulls: vi.fn(() => Promise.resolve([])),
}));
vi.mock('../../../api/releaseUnits', () => ({
  listHeldQueue: vi.fn(() => Promise.resolve([])),
  getHeldCounts: vi.fn(() => Promise.resolve({ orders: 0, lines: 0, batches: 0 })),
}));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));

function statusOf(po: string): string {
  const row = screen.getByRole('link', { name: po }).closest('tr') as HTMLElement;
  const cells = within(row).getAllByRole('cell');
  // Status is the twelfth column, Batch the thirteenth.
  return `${cells[11].textContent} | ${cells[12].textContent}`;
}

function renderPage() {
  render(
    <MemoryRouter>
      <AllChannelOrdersPage readOnly={false} />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  batches = deferred<BatchSummary[]>();
  listBatches.mockClear();
});

describe('All Channel Orders renders before the batches answer', () => {
  it('shows the rows while /release-units is still loading', async () => {
    renderPage();
    expect(await screen.findByRole('link', { name: 'W7001' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'W7002' })).toBeInTheDocument();
    expect(listBatches).toHaveBeenCalledTimes(1);
  });

  it('reads the loading word in the status column, never "Waiting for a batch", then fills in', async () => {
    renderPage();
    await screen.findByRole('link', { name: 'W7001' });
    expect(statusOf('W7001')).toBe(`${BATCH_STATUS_LOADING} | …`);
    expect(statusOf('W7002')).toBe(`${BATCH_STATUS_LOADING} | …`);
    expect(within(screen.getByRole('table')).queryByText('Waiting for a batch')).toBeNull();

    batches.resolve([batch]);
    await waitFor(() => expect(statusOf('W7001')).toBe('Waiting · batch 143 at 9/24 | 143'));
    expect(statusOf('W7002')).toBe('Waiting for a batch | —');
    expect(screen.queryByText(BATCH_STATUS_LOADING)).toBeNull();
  });

  it('keeps the rows when /release-units fails, says the status is not known, and says why', async () => {
    renderPage();
    await screen.findByRole('link', { name: 'W7001' });
    batches.reject(new Error('Internal Server Error'));
    expect(await screen.findByTestId('batches-failed')).toHaveTextContent(BATCHES_FAILED_TEXT);
    expect(statusOf('W7001')).toBe(`${BATCH_STATUS_FAILED} | not known`);
    expect(statusOf('W7002')).toBe(`${BATCH_STATUS_FAILED} | not known`);
    expect(within(screen.getByRole('table')).queryByText('Waiting for a batch')).toBeNull();
  });
});
