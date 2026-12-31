import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AllChannelOrdersPage, { QUEUE_FAILED_TEXT, rowsFromOrders } from '../AllChannelOrdersPage';
import type { Order } from '../../../types/order';
import type { BatchSummary } from '../../../types/production';
import type { HeldQueueEntry } from '../../../types/releaseUnit';

/** Fable, 31 Dec 2026 (FLAG 1 on f19f32a after #253): with the held queue
 * unread, an order whose stored state is held_for_proof reads plain "Held".
 * The record says it is held; only the reason is not known, so no reason is
 * named. The page still says the held queue could not be read. */

const heldOrder = (id: string, po: string): Order =>
  ({
    id, order_number: `ORD-${id}`, po_number: po, placed_at: '2026-12-15T15:00:00Z', release_state: 'held_for_proof', tags: [], channel: 'standard',
    line_items: [{ id: `${id}-l1`, product_name: 'Business cards', product_sku: 'BC-1', quantity: 1, pack_size: 250 }],
  }) as unknown as Order;

const now = new Date('2026-12-31T15:00:00Z');
const noHeld = { byLine: new Map<string, string>(), byOrder: new Map<string, string>() };
const batches: BatchSummary[] = [];

const listHeldQueue = vi.fn<() => Promise<HeldQueueEntry[]>>();

vi.mock('../../../api/orders', () => ({
  listPrinterOrders: vi.fn(() => Promise.resolve([heldOrder('h1', 'W8001')])),
  listShopTags: vi.fn(() => Promise.resolve({ tags: [] })),
  updateOrder: vi.fn(),
}));
vi.mock('../../../api/production', () => ({
  listBatches: vi.fn(() => Promise.resolve([])),
  listTaylorPool: vi.fn(() => Promise.resolve([])),
  listTaylorPulls: vi.fn(() => Promise.resolve([])),
}));
vi.mock('../../../api/releaseUnits', () => ({
  listHeldQueue: () => listHeldQueue(),
  getHeldCounts: vi.fn(() => Promise.resolve({ orders: 0, lines: 0, batches: 0 })),
}));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));

beforeEach(() => {
  listHeldQueue.mockReset();
});

describe('A stored hold with the held queue unread', () => {
  it('reads exactly "Held", kind held, with no reason named', () => {
    const [row] = rowsFromOrders([heldOrder('h1', 'W8001')], batches, now, noHeld, 'loaded', 'failed');
    expect(row.status).toBe('Held');
    expect(row.status).not.toMatch(/for proof|Proof not approved|·/);
    expect(row.statusKind).toBe('held');
  });

  it('with the queue read and a title present, reads "Held · <title>" (the control)', () => {
    const held = { byLine: new Map<string, string>(), byOrder: new Map([['h1', 'Product type unknown']]) };
    const [row] = rowsFromOrders([heldOrder('h1', 'W8001')], batches, now, held, 'loaded', 'loaded');
    expect(row.status).toBe('Held · Product type unknown');
    expect(row.statusKind).toBe('held');
  });

  it('on the page, still says the held queue could not be read, and the line reads "Held"', async () => {
    listHeldQueue.mockRejectedValue(new Error('Internal Server Error'));
    render(
      <MemoryRouter>
        <AllChannelOrdersPage readOnly={false} />
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('queue-failed')).toHaveTextContent(QUEUE_FAILED_TEXT);
    const row = (await screen.findByText('W8001')).closest('tr') as HTMLElement;
    expect(within(row).getAllByRole('cell')[11].textContent).toBe('Held');
  });
});
