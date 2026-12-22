import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AllChannelOrdersPage, { POOL_FAILED_TEXT, QUEUE_FAILED_TEXT, QUEUE_STATUS_FAILED } from '../AllChannelOrdersPage';
import type { Order } from '../../../types/order';
import type { BatchSummary, TaylorPoolLine } from '../../../types/production';
import type { HeldQueueEntry } from '../../../types/releaseUnit';

/** zolf (Guardian B9, 22 Dec 2026): the held queue and the Taylor pool fail
 * the way the batches do (fe #250). Each failure is said in its own line above
 * the table, and what depends on it reads "not known" — never zero, never
 * empty. */

const order = (id: string, po: string): Order =>
  ({
    id, order_number: `ORD-${id}`, po_number: po, placed_at: '2026-12-15T15:00:00Z', release_state: null, tags: [], channel: 'standard',
    line_items: [{ id: `${id}-l1`, product_name: 'Business cards', product_sku: 'BC-1', quantity: 1, pack_size: 250 }],
  }) as unknown as Order;

const batch: BatchSummary = {
  unit_id: 'u-143', batch_number: 143, stock: '16 C2S', channel: 'press_run', used: 9, capacity: 24, blanks: 15, full: false, orders: 1, lines: 1, channels: ['press_run'],
  oldest_line_ref: 'W7001', oldest_line_age_seconds: 86400, release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false,
  fill_candidates: [], fillable_slots: 0, line_item_ids: ['o1-l1'],
};

const poolLine = {
  id: 'tp-1', po: 'W9001', line_no: 1, customer: 'Hotel A', product: 'BC-9 Business cards', quantity: 1, pack: 250, cards: 250, stock: '16 C2S',
  received_at: '2026-12-15T15:00:00Z', source_created_at: '2026-12-15T15:00:00Z', canonical_state: 'pending', lane: 'press_run', art_state: 'ok',
  line_item_id: null, differs_from_written: null, taylor_stop: null,
} as unknown as TaylorPoolLine;

const listHeldQueue = vi.fn<() => Promise<HeldQueueEntry[]>>();
const listTaylorPool = vi.fn<() => Promise<TaylorPoolLine[]>>();

vi.mock('../../../api/orders', () => ({
  listPrinterOrders: vi.fn(() => Promise.resolve([order('o1', 'W7001'), order('o2', 'W7002')])),
  listShopTags: vi.fn(() => Promise.resolve({ tags: [] })),
  updateOrder: vi.fn(),
}));
vi.mock('../../../api/production', () => ({
  listBatches: vi.fn(() => Promise.resolve([batch])),
  listTaylorPool: () => listTaylorPool(),
  listTaylorPulls: vi.fn(() => Promise.resolve([])),
}));
vi.mock('../../../api/releaseUnits', () => ({
  listHeldQueue: () => listHeldQueue(),
  getHeldCounts: vi.fn(() => Promise.resolve({ orders: 0, lines: 0, batches: 0 })),
}));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));

function cellsOf(po: string): HTMLElement[] {
  const row = screen.getByText(po).closest('tr') as HTMLElement;
  return within(row).getAllByRole('cell');
}

/** Stock | Status | Batch (the eleventh to thirteenth columns). */
function tailOf(po: string): string {
  const cells = cellsOf(po);
  return `${cells[10].textContent} | ${cells[11].textContent} | ${cells[12].textContent}`;
}

function waitingTile(): HTMLElement {
  return screen.getByText('Waiting for a batch', { selector: 'div' }).parentElement as HTMLElement;
}

function renderPage() {
  render(
    <MemoryRouter>
      <AllChannelOrdersPage readOnly={false} />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  listHeldQueue.mockReset();
  listTaylorPool.mockReset();
  listHeldQueue.mockResolvedValue([]);
  listTaylorPool.mockResolvedValue([poolLine]);
});

describe('All Channel Orders when the held queue cannot be read', () => {
  it('says so above the table, marks each line\'s status not known, and shows no waiting count', async () => {
    listHeldQueue.mockRejectedValue(new Error('Internal Server Error'));
    renderPage();
    expect(await screen.findByTestId('queue-failed')).toHaveTextContent(QUEUE_FAILED_TEXT);
    expect(screen.queryByTestId('pool-failed')).toBeNull();
    expect(screen.queryByTestId('batches-failed')).toBeNull();
    // The batch and stock are still known; only whether the line is held is not.
    expect(tailOf('W7001')).toBe(`16 C2S | ${QUEUE_STATUS_FAILED} | 143`);
    expect(tailOf('W7002')).toBe(`unknown | ${QUEUE_STATUS_FAILED} | —`);
    // Clayton 22 Dec 2026 (item 1): the order rows (pinned above) do not read
    // "Waiting for a batch"; the pool line W9001 does, since its state comes
    // from the pool, not from the held queue.
    expect(within(screen.getByText('W7001').closest('tr') as HTMLElement).queryByText('Waiting for a batch')).toBeNull();
    expect(within(screen.getByText('W7002').closest('tr') as HTMLElement).queryByText('Waiting for a batch')).toBeNull();
    expect(within(screen.getByText('W9001').closest('tr') as HTMLElement).getByText('Waiting for a batch')).toBeInTheDocument();
    expect(within(screen.getByRole('table')).queryByText(/^Waiting · batch/)).toBeNull();
    const tile = waitingTile();
    expect(tile).toHaveTextContent('not known');
    expect(tile).toHaveTextContent('held queue could not be read');
    expect(within(tile).queryByText('0')).toBeNull();
    expect(within(tile).queryByText('1')).toBeNull();
  });
});

describe('All Channel Orders when the Taylor pool cannot be read', () => {
  it('says so above the table and shows no waiting count, the orders still listed', async () => {
    listTaylorPool.mockRejectedValue(new Error('Internal Server Error'));
    renderPage();
    expect(await screen.findByTestId('pool-failed')).toHaveTextContent(POOL_FAILED_TEXT);
    expect(screen.queryByTestId('queue-failed')).toBeNull();
    expect(screen.queryByTestId('batches-failed')).toBeNull();
    // The orders' own lines are known and keep their status.
    expect(await screen.findByText('Waiting · batch 143 at 9/24')).toBeInTheDocument();
    expect(screen.queryByText('W9001')).toBeNull();
    expect(screen.getByText(/Taylor lines not yet written: not known/)).toBeInTheDocument();
    const tile = waitingTile();
    expect(tile).toHaveTextContent('not known');
    expect(tile).toHaveTextContent('Taylor pool could not be read');
    expect(within(tile).queryByText('0')).toBeNull();
    expect(within(tile).queryByText('1')).toBeNull();
  });

  it('with both read, shows the count and no notice (the control)', async () => {
    renderPage();
    expect(await screen.findByText('W9001')).toBeInTheDocument();
    expect(await screen.findByText('Waiting · batch 143 at 9/24')).toBeInTheDocument();
    expect(screen.queryByTestId('pool-failed')).toBeNull();
    expect(screen.queryByTestId('queue-failed')).toBeNull();
    // W7002 and the pool line wait for a batch.
    expect(within(waitingTile()).getByText('2')).toBeInTheDocument();
  });
});
