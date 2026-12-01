import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import BatchPage from '../BatchPage';
import HeldPage from '../HeldPage';
import OrderFilesSection from '../../../components/orders/OrderFilesSection';
import type { BatchPage as BatchPageFacts } from '../../../types/batchPage';
import type { HeldQueueEntry } from '../../../types/releaseUnit';

/** Rev 48 walk (30 Nov 2026), item 3: on the batch page each line's PO is a
 * visible link to its order, the Art cell links to where art is added for that
 * line today (the order's Files section), and the "N of M lines have art"
 * sentence links to the held list filtered to this batch. */

const facts: BatchPageFacts = {
  summary: {
    unit_id: 'u-101', batch_number: 101, scan_code: 'TK-101', business_entities: ['SSUS'], tags: [], stock: 'BC 120#', channel: 'press_run', used: 8, capacity: 24, blanks: 16, half: false, full: false, orders: 3, lines: 8,
    channels: ['taylor'], oldest_line_ref: 'W7001', oldest_line_age_seconds: 2 * 86400, release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, marked_done_at: null, marked_done_by_id: null,
    fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1', 'l2'],
  },
  lines: [
    { line_item_id: 'l1', order_id: 'o1', order_ref: 'W7001', customer: 'Sprouts', product: 'BC standard', quantity: 2, pack_size: 250, cards: 500, lane: 'press_run', art_files: 1 },
    { line_item_id: 'l2', order_id: 'o2', order_ref: 'W7002', customer: 'Front Desk', product: 'BC premium', quantity: 1, pack_size: 250, cards: 250, lane: 'press_run', art_files: 0 },
  ],
  job_ticket: null,
  sheet: null,
  lines_with_art: 1,
  docket_send_enabled: false,
  docket_host: null,
  audit: [],
};
const heldOnBatch: HeldQueueEntry = {
  unit_id: 'u-1', kind: 'shipment', source_order_id: 'o2', order_number: 'ORD-2', reference: 'W7002', release_state: null, age_seconds: 3600,
  open_holds: [{ hold_id: 'h-1', reason: 'art_missing', detail: 'no art on the line', line_item_id: 'l2', case_key: null, prior_decision: null }],
};
const heldElsewhere: HeldQueueEntry = {
  unit_id: 'u-9', kind: 'shipment', source_order_id: 'o9', order_number: 'ORD-9', reference: 'W7009', release_state: null, age_seconds: 7200,
  open_holds: [{ hold_id: 'h-9', reason: 'art_missing', detail: 'no art on the line', line_item_id: 'l9', case_key: null, prior_decision: null }],
};
vi.mock('../../../api/production', () => ({
  getBatchPage: vi.fn(() => Promise.resolve(facts)),
  openJobTicket: vi.fn(),
  markBatchDone: vi.fn(),
  listTaylorPool: vi.fn(() => Promise.resolve([])),
  getProductionSettings: vi.fn(() => Promise.resolve({ split_when_unplaceable: false, gang_whole_orders: true, hold_age_days: 2, shop_name: 'Single Source', timezone: 'America/Chicago' })),
  updateProductionSettings: vi.fn(),
  getSpecSuggestion: vi.fn(),
  pullTaylorNow: vi.fn(),
}));
vi.mock('../../../api/releaseUnits', () => ({ listHeldQueue: vi.fn(() => Promise.resolve([heldOnBatch, heldElsewhere])), clearUnitHold: vi.fn(), splitHoldOnce: vi.fn() }));
vi.mock('../../../api/orders', () => ({ listShopTags: vi.fn(() => Promise.resolve({ tags: [] })), listPrinterOrders: vi.fn(() => Promise.resolve([])), updateOrder: vi.fn() }));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../../../api/orderFiles', () => ({ listOrderFiles: vi.fn(() => Promise.resolve([])), uploadOrderFile: vi.fn(), deleteOrderFile: vi.fn() }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../lib/roles', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../lib/roles')>()), isShadowReader: () => false, currentUserId: () => 'u-me' }));

describe('the batch page links every line to where it goes', () => {
  it('the PO is a visible link to its order; the Art cell links to the order files, where art is added today', async () => {
    render(
      <MemoryRouter initialEntries={['/production/batches/u-101']}>
        <Routes>
          <Route path="/production/batches/:unitId" element={<BatchPage readOnly={false} />} />
        </Routes>
      </MemoryRouter>,
    );
    const rows = await screen.findAllByTestId('batch-line');
    const po = within(rows[0]!).getByTestId('line-order-link');
    expect(po).toHaveAttribute('href', '/production/orders/o1?from=%2Fproduction%2Fbatches%2Fu-101&batch=101');
    expect(po).toHaveTextContent('W7001');
    expect(po).toHaveStyle({ textDecoration: 'underline' });
    expect(within(rows[0]!).getByTestId('line-art-link')).toHaveAttribute('href', '/production/orders/o1?from=%2Fproduction%2Fbatches%2Fu-101&batch=101#order-files');
    expect(within(rows[0]!).getByTestId('line-art-link')).toHaveTextContent('1 file');
    const noArt = within(rows[1]!).getByTestId('line-art-link');
    expect(noArt).toHaveAttribute('href', '/production/orders/o2?from=%2Fproduction%2Fbatches%2Fu-101&batch=101#order-files');
    expect(noArt).toHaveTextContent('none — add art');
  });

  it('the "N of M lines have art" sentence links to Held filtered to this batch', async () => {
    render(
      <MemoryRouter initialEntries={['/production/batches/u-101']}>
        <Routes>
          <Route path="/production/batches/:unitId" element={<BatchPage readOnly={false} />} />
        </Routes>
      </MemoryRouter>,
    );
    const link = await screen.findByTestId('art-summary-link');
    expect(link).toHaveAttribute('href', '/production/held?batch=u-101');
    expect(within(link).getByTestId('art-summary')).toHaveTextContent('1 of 2 lines has art — 1 without');
  });
});

describe('Held filtered to one batch', () => {
  it('?batch= shows the held lines of that batch only, names it, and offers the way back and the whole list', async () => {
    render(
      <MemoryRouter initialEntries={['/production/held?batch=u-101']}>
        <HeldPage readOnly={false} />
      </MemoryRouter>,
    );
    const filter = await screen.findByTestId('held-batch-filter');
    expect(filter).toHaveTextContent('The held lines of batch 101 only (1 of 2 held)');
    expect(within(filter).getByRole('link', { name: 'Back to the batch' })).toHaveAttribute('href', '/production/batches/u-101');
    expect(within(filter).getByRole('link', { name: 'Show all held' })).toHaveAttribute('href', '/production/held');
    // Rows name the order as Held does (the PO when the orders list has it, else the order number).
    expect(await screen.findByText('ORD-2')).toBeInTheDocument();
    expect(screen.queryByText('ORD-9')).toBeNull();
  });

  it('without ?batch= nothing is filtered and no filter line shows', async () => {
    render(
      <MemoryRouter initialEntries={['/production/held']}>
        <HeldPage readOnly={false} />
      </MemoryRouter>,
    );
    expect(await screen.findByText('ORD-9')).toBeInTheDocument();
    expect(screen.getByText('ORD-2')).toBeInTheDocument();
    expect(screen.queryByTestId('held-batch-filter')).toBeNull();
  });
});

describe('the order files section answers #order-files', () => {
  it('scrolls itself into view once it has loaded, when the link ends in #order-files', async () => {
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) { scrolled.push((this as HTMLElement).id); };
    render(
      <MemoryRouter initialEntries={['/orders/o1#order-files']}>
        <OrderFilesSection orderId="o1" />
      </MemoryRouter>,
    );
    await screen.findByTestId('order-files');
    await vi.waitFor(() => expect(scrolled).toEqual(['order-files']));
  });

  it('stays put without the hash', async () => {
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) { scrolled.push((this as HTMLElement).id); };
    render(
      <MemoryRouter initialEntries={['/orders/o1']}>
        <OrderFilesSection orderId="o1" />
      </MemoryRouter>,
    );
    await screen.findByTestId('order-files');
    expect(scrolled).toEqual([]);
  });
});
