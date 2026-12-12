import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import HeldPage from '../HeldPage';
import AllChannelOrdersPage, { rowsFromTaylor } from '../AllChannelOrdersPage';
import { isTaylorWriteBlocked, splitHeld } from '../../../lib/held';
import type { TaylorPoolLine } from '../../../types/production';

/** Blocked-write design note (12 Dec 2026): a Taylor pool row the pull could
 * not write (the writer refused it, or the write raised) is listed on Held
 * with the server's sentence and no action, for every sign-in. A row Taylor
 * shows cancelled or shipped (path A) stays counted, not listed. All Channel
 * Orders' "Held · needs a person on Held" lands on that section. */

const NOW = new Date('2026-12-12T18:00:00Z');
const SENTENCE = 'Taylor sent line 2 with no product number, so its order was not written. The next pull tries again.';

const blocked: TaylorPoolLine = {
  id: 'b1', po: 'W800001', line_no: 2, product: 'BB-STD-BC', quantity: 1, pack: 250, cards: 250,
  source_created_at: '2026-12-12T09:00:00Z', received_at: '2026-12-12T09:12:00Z', art_state: 'missing', art_error: null,
  held_by: [], stock: '120#', line_item_id: null, order_number: null, canonical_state: 'blocked', canonical_error: SENTENCE,
  taylor_status: 'New', taylor_stop: null,
};

const stopped: TaylorPoolLine = {
  ...blocked, id: 's1', po: 'W800002', line_no: 1, taylor_status: 'Cancelled', taylor_stop: 'cancelled',
  canonical_error: 'Taylor shows this PO cancelled (status "Cancelled"); it is not written or batched.',
};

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
  fetchTaylorLineArt: vi.fn(),
}));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../api/organizations', () => ({ getMyOrganization: vi.fn(), getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o', name: 'S', mark: { url: 'x', alt: 'S', source: 'shop_profile' } })) }));

function mount(readOnly: boolean, entry = '/production/held') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <HeldPage readOnly={readOnly} />
    </MemoryRouter>,
  );
}

const originalScroll = Element.prototype.scrollIntoView;
afterEach(() => {
  Element.prototype.scrollIntoView = originalScroll;
});

describe('splitHeld: blocked and stopped Taylor rows', () => {
  it('lists a write-blocked row with its sentence; counts a stopped row, never lists it', () => {
    const lists = splitHeld([], [], [blocked, stopped], NOW);
    expect(lists.taylorStopped).toBe(1);
    expect(lists.taylorWriteBlocked.map((r) => [r.po, r.lineNo, r.product, r.sentence])).toEqual([['W800001', 2, 'BB-STD-BC', SENTENCE]]);
    expect([...lists.waitingForFact, ...lists.needsDecision]).toEqual([]);
    expect(lists.counts.held).toBe(0);
  });

  it('a row both blocked and art-held is a write block, not an art hold', () => {
    const lists = splitHeld([], [], [{ ...blocked, art_state: 'hold', art_error: '404 on the artwork link' }], NOW);
    expect(lists.taylorWriteBlocked).toHaveLength(1);
    expect(lists.waitingForFact).toEqual([]);
  });

  it('taylor_stop tells them apart', () => {
    expect(isTaylorWriteBlocked(blocked)).toBe(true);
    expect(isTaylorWriteBlocked({ ...blocked, taylor_stop: undefined })).toBe(true);
    expect(isTaylorWriteBlocked(stopped)).toBe(false);
    expect(isTaylorWriteBlocked({ ...blocked, canonical_state: 'pending' })).toBe(false);
  });
});

describe('Held lists write-blocked Taylor rows', () => {
  it('a blocked row appears with its PO, line, product and sentence, and no action', async () => {
    pool = [blocked];
    mount(false);
    const section = await screen.findByTestId('held-write-blocked');
    const row = within(section).getByTestId('held-write-blocked-row');
    expect(row).toHaveTextContent('W800001 · line 2 · BB-STD-BC');
    expect(within(row).getByTestId('held-write-blocked-sentence')).toHaveTextContent(SENTENCE);
    expect(within(section).queryAllByRole('button')).toHaveLength(0);
    expect(within(section).queryAllByRole('link')).toHaveLength(0);
    expect(screen.queryByText('fetch now')).toBeNull();
  });

  it('a product Taylor did not send is left out of the label', async () => {
    pool = [{ ...blocked, product: '  ' }];
    mount(false);
    const row = await screen.findByTestId('held-write-blocked-row');
    expect(row).toHaveTextContent('W800001 · line 2');
    expect(row).not.toHaveTextContent('line 2 ·');
  });

  it('a stopped row is still counted, not listed', async () => {
    pool = [stopped, blocked];
    mount(false);
    expect(await screen.findByTestId('held-taylor-stopped')).toHaveTextContent('1 Taylor row is not written: Taylor shows it cancelled or shipped.');
    const rows = await screen.findAllByTestId('held-write-blocked-row');
    expect(rows).toHaveLength(1);
    expect(screen.queryByText(/W800002/)).toBeNull();
  });

  it('no section when nothing is write-blocked', async () => {
    pool = [stopped];
    mount(false);
    await screen.findByTestId('held-taylor-stopped');
    expect(screen.queryByTestId('held-write-blocked')).toBeNull();
  });

  it('the read-only sign-in sees the same row, with no buttons', async () => {
    pool = [blocked];
    mount(true);
    const section = await screen.findByTestId('held-write-blocked');
    expect(within(section).getByTestId('held-write-blocked-sentence')).toHaveTextContent(SENTENCE);
    expect(within(section).getByTestId('held-write-blocked-row')).toHaveTextContent('W800001 · line 2 · BB-STD-BC');
    expect(within(section).queryAllByRole('button')).toHaveLength(0);
  });

  it('the link from All Channel Orders lands on the section', async () => {
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      scrolled.push((this as HTMLElement).id);
    };
    pool = [blocked];
    mount(false, '/production/held#not-written');
    await screen.findByTestId('held-write-blocked');
    expect(scrolled).toContain('not-written');
  });
});

describe('All Channel Orders for a write-blocked Taylor row', () => {
  it('says "Held · needs a person on Held" and links to the section on Held', () => {
    const [row] = rowsFromTaylor([blocked], NOW);
    expect(row.status).toBe('Held · needs a person on Held');
    expect(row.statusKind).toBe('held');
    expect(row.statusHref).toBe('/production/held#not-written');
  });

  it('on the page, the status is a link to the section (read-only sign-in too)', async () => {
    pool = [blocked, stopped];
    render(
      <MemoryRouter>
        <AllChannelOrdersPage readOnly />
      </MemoryRouter>,
    );
    const link = await screen.findByRole('link', { name: 'Held · needs a person on Held' });
    expect(link).toHaveAttribute('href', '/production/held#not-written');
    expect(screen.getAllByTestId('status-link')).toHaveLength(1);
  });

  it('a stopped row keeps its own words and no link', () => {
    const [row] = rowsFromTaylor([stopped], NOW);
    expect(row.status).toBe('Not written · Taylor shows it cancelled');
    expect(row.statusHref).toBeUndefined();
  });

  it('an art-held row that is not blocked has no link', () => {
    const [row] = rowsFromTaylor([{ ...blocked, canonical_state: 'pending', art_state: 'hold', art_error: 'missing' }], NOW);
    expect(row.statusHref).toBeUndefined();
  });
});
