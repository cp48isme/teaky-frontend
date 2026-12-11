import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearSession, setSession } from '../api/client';
import { resetProductionShell } from '../hooks/useProductionShell';
import type { BatchPage as BatchPageFacts } from '../types/batchPage';
import type { BatchSummary, HeldCounts } from '../types/production';
import BatchesPage from '../pages/production/BatchesPage';
import BatchPage from '../pages/production/BatchPage';
import HeldPage from '../pages/production/HeldPage';
import AllChannelOrdersPage from '../pages/production/AllChannelOrdersPage';
import BatchesTable from '../components/production/BatchesTable';
import { stateText } from '../lib/batchesList';
import { nextToPush } from '../lib/batchActions';
import { getBatchPage, listBatches } from '../api/production';
import { getHeldCounts } from '../api/releaseUnits';

/** Fable's note (batch-state-one-answer, 7 Dec 2026), the frontend pair:
 * every batch screen reads the server's ``batch_state``, ``state_words`` and
 * ``filters``, and the three held counts from ``/release-units/held-counts``.
 * No screen works out a state or a count: the rows below carry facts that
 * contradict their state (cancelled, marked done, released), and the label
 * is still the server's words. */

function token(roles: string[]): string {
  const payload = btoa(JSON.stringify({ sub: 'u-me', roles, org: 'o1' })).replace(/=+$/, '');
  return `h.${payload}.s`;
}

const base = {
  scan_code: 'TK', business_entities: ['SSUS'], tags: [], stock: '120#', channel: 'press_run', used: 3, capacity: 24, blanks: 21, half: false, full: false, orders: 2, lines: 3,
  channels: ['taylor'], oldest_line_ref: 'W7001', oldest_line_age_seconds: 3600, docket_number: null, released_at: null, released_by_id: null, marked_done_by_id: null,
  fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1'], holds: [], changes_refused: null, push_refused: null, empty: false,
};

/** A batch whose stored facts say cancelled, done and released, but whose
 * server state is open: the screens must show "Open: 3 of 24.". */
const contradicting = {
  ...base, unit_id: 'u-201', batch_number: 201, release_state: 'released', cancelled: true, marked_done_at: '2026-12-01T10:00:00Z',
  batch_state: 'open', state_words: 'Open: 3 of 24.', since: null, filters: ['working', 'open', 'all'],
} as unknown as BatchSummary;
const openBatch = {
  ...base, unit_id: 'u-202', batch_number: 202, release_state: null, cancelled: false, marked_done_at: null,
  batch_state: 'open', state_words: 'Open: 3 of 24.', since: null, filters: ['working', 'open', 'all'],
} as unknown as BatchSummary;
const held = {
  ...openBatch, unit_id: 'u-203', batch_number: 203,
  batch_state: 'held', state_words: 'Held: held by a person (plate scratched).', filters: ['working', 'open', 'held', 'all'], needs_attention: true,
} as unknown as BatchSummary;
const recorded = {
  ...openBatch, unit_id: 'u-204', batch_number: 204,
  batch_state: 'recorded_not_sent', state_words: 'Recorded 7 Dec, not sent.', filters: ['working', 'recorded_or_pushed', 'all'],
} as unknown as BatchSummary;
const done = {
  ...openBatch, unit_id: 'u-205', batch_number: 205,
  batch_state: 'done', state_words: 'Done 6 Dec.', filters: ['done', 'all'],
} as unknown as BatchSummary;
const counts: HeldCounts = { orders: 4, lines: 7, batches: 2 };

vi.mock('../api/production', () => ({
  listBatches: vi.fn(() => Promise.resolve([])),
  markHalfBatch: vi.fn(),
  getProductionSettings: vi.fn(() => Promise.resolve({ production_view: 'cards' })),
  getBatchPage: vi.fn(),
  listTaylorPool: vi.fn(() => Promise.resolve([])),
  listTaylorPulls: vi.fn(() => Promise.resolve([])),
  getSpecSuggestion: vi.fn(),
  getTaylorPull: vi.fn(() => Promise.resolve(null)),
  pullTaylorNow: vi.fn(),
}));
vi.mock('../api/releaseUnits', () => ({
  getHeldCounts: vi.fn(() => Promise.resolve(counts)),
  listHeldQueue: vi.fn(() => Promise.resolve([])),
  clearUnitHold: vi.fn(),
  splitHoldOnce: vi.fn(),
}));
vi.mock('../api/orders', () => ({ listPrinterOrders: vi.fn(() => Promise.resolve([])), listShopTags: vi.fn(() => Promise.resolve({ tags: [] })), updateOrder: vi.fn() }));
vi.mock('../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../api/organizations', () => ({ getMyOrganization: vi.fn(), getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o', name: 'S', mark: { url: 'x', alt: 'S', source: 'shop_profile' } })) }));

function renderAt(path: string, pattern: string, element: React.ReactElement) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={pattern} element={element} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  resetProductionShell();
  setSession({ access_token: token(['printer_admin']), token_type: 'bearer', expires_in: 900 });
  vi.mocked(getHeldCounts).mockResolvedValue(counts);
});
afterEach(() => {
  cleanup();
  clearSession();
});

describe('the label is the server\'s words, never worked out', () => {
  it('stateText returns state_words whatever release_state, marked_done_at and cancelled say', () => {
    expect(stateText(contradicting)).toBe('Open: 3 of 24.');
    expect(stateText({ ...contradicting, state_words: 'Held: held by a person.' })).toBe('Held: held by a person.');
  });

  it('Next to push is never on a batch whose server state is not open', () => {
    expect(nextToPush([held, recorded, openBatch])?.unit_id).toBe('u-202');
    expect(nextToPush([held, recorded])).toBeUndefined();
  });
});

describe('Batches', () => {
  it('the card shows the server\'s words where the pill was, not "cancelled" or "marked done"', async () => {
    vi.mocked(listBatches).mockResolvedValue([contradicting]);
    renderAt('/production/batches', '/production/batches', <BatchesPage readOnly={false} />);
    const state = await screen.findByTestId('batch-card-state');
    expect(state).toHaveTextContent('Open: 3 of 24.');
    expect(state).not.toHaveTextContent(/cancelled|marked done|released/i);
  });

  it('opens on the working set; "Open" shows the server\'s open filter (states 9 to 11) only', async () => {
    vi.mocked(listBatches).mockResolvedValue([openBatch, held, recorded, done]);
    renderAt('/production/batches', '/production/batches', <BatchesPage readOnly={false} />);
    await screen.findAllByTestId('batch-card');
    const select = screen.getByRole('combobox');
    expect(select).toHaveValue('working');
    const shown = () => screen.getAllByTestId('batch-number-link').map((a) => a.textContent);
    expect(shown().sort()).toEqual(['202', '203', '204']);
    await userEvent.selectOptions(select, 'open');
    expect(shown().sort()).toEqual(['202', '203']);
    await userEvent.selectOptions(select, 'recorded_or_pushed');
    expect(shown()).toEqual(['204']);
    await userEvent.selectOptions(select, 'done');
    expect(shown()).toEqual(['205']);
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['Working set', 'Open', 'Held', 'Recorded or pushed', 'On the floor', 'Done', 'Cancelled', 'All']);
  });

  it('the chip says "Batches held" from the server\'s count, not the rows it holds', async () => {
    vi.mocked(listBatches).mockResolvedValue([openBatch, held]);
    renderAt('/production/batches', '/production/batches', <BatchesPage readOnly={false} />);
    const chip = await screen.findByTestId('held-count');
    expect(chip).toHaveTextContent('2 batches held');
    await userEvent.click(chip);
    expect(screen.getByRole('combobox')).toHaveValue('held');
    expect(screen.getAllByTestId('batch-number-link').map((a) => a.textContent)).toEqual(['203']);
  });

  it('a batch whose last push failed stays open and its card says so in the danger colour (needs_attention)', async () => {
    const retryable = {
      ...openBatch, unit_id: 'u-206', batch_number: 206, release_state: 'retryable',
      batch_state: 'open', state_words: 'Open: 3 of 24. The last push failed; push it out again.', filters: ['working', 'open', 'all'], needs_attention: true,
    } as unknown as BatchSummary;
    vi.mocked(listBatches).mockResolvedValue([retryable, openBatch]);
    renderAt('/production/batches', '/production/batches', <BatchesPage readOnly={false} />);
    const states = await screen.findAllByTestId('batch-card-state');
    const failed = states.find((el) => el.textContent?.includes('The last push failed'))!;
    expect(failed).toHaveTextContent('Open: 3 of 24. The last push failed; push it out again.');
    expect(failed.getAttribute('style')).toContain('var(--sg-danger)');
    const plain = states.find((el) => el.textContent === 'Open: 3 of 24.')!;
    expect(plain.getAttribute('style') ?? '').not.toContain('var(--sg-danger)');
  });

  it('the recorded-or-pushed panel lists the server\'s words', async () => {
    vi.mocked(listBatches).mockResolvedValue([openBatch, recorded]);
    renderAt('/production/batches', '/production/batches', <BatchesPage readOnly={false} />);
    const row = await screen.findByTestId('recorded-not-sent-row');
    expect(row).toHaveTextContent('Recorded 7 Dec, not sent.');
    expect(screen.getByTestId('pushed-out-summary')).toHaveTextContent('0 pushed out · 0 being pushed out · 1 recorded, not sent');
  });

  it('the list view\'s State column is the server\'s words', () => {
    render(
      <MemoryRouter>
        <BatchesTable batches={[contradicting]} readOnly={false} sort={{ key: 'batch', direction: 'asc' }} onSort={() => undefined} />
      </MemoryRouter>,
    );
    const table = screen.getByTestId('batches-table');
    expect(table).toHaveTextContent('Open: 3 of 24.');
    expect(table).not.toHaveTextContent(/^cancelled$|marked done ·/);
  });
});

describe('the batch page', () => {
  it('shows the server\'s words in the heading and the State fact', async () => {
    const facts = { summary: contradicting, lines: [], job_ticket: null, sheet: null, lines_with_art: 0, docket_send_enabled: false, docket_host: null, changes_refused: null, push_refused: null, audit: [] } as unknown as BatchPageFacts;
    vi.mocked(getBatchPage).mockResolvedValue(facts);
    renderAt('/production/batches/u-201', '/production/batches/:unitId', <BatchPage readOnly={false} />);
    const state = await screen.findByTestId('batch-state');
    expect(state).toHaveTextContent('Open: 3 of 24.');
    expect(within(screen.getByTestId('batch-facts')).getAllByText('Open: 3 of 24.')).toHaveLength(1);
  });
});

describe('the held counts, one answer', () => {
  it('Held\'s heading is "Orders held" from the server', async () => {
    renderAt('/production/held', '/production/held', <HeldPage readOnly={false} />);
    expect(await screen.findByTestId('held-counts')).toHaveTextContent('4 orders held');
  });

  it('All Channel Orders shows "Lines held" from the server', async () => {
    renderAt('/production/orders', '/production/orders', <AllChannelOrdersPage readOnly={false} />);
    const label = await screen.findByText('Lines held');
    await waitFor(() => expect(label.parentElement).toHaveTextContent('7lines with an open hold'));
  });
});

describe('a read-only sign-in sees the held counts (Clayton, 8 Dec 13:45)', () => {
  beforeEach(() => {
    setSession({ access_token: token(['shadow_reader']), token_type: 'bearer', expires_in: 900 });
    vi.mocked(getHeldCounts).mockClear();
  });

  it('Held keeps its heading and shows the orders-held count', async () => {
    renderAt('/production/held', '/production/held', <HeldPage readOnly />);
    const line = await screen.findByTestId('held-counts');
    expect(screen.getByRole('heading', { name: 'Held' })).toBeInTheDocument();
    await waitFor(() => expect(line).toHaveTextContent('4 orders held'));
    expect(line).not.toHaveTextContent(/not known/);
    expect(getHeldCounts).toHaveBeenCalled();
  });

  it('All Channel Orders shows the "Lines held" tile with its number', async () => {
    renderAt('/production/orders', '/production/orders', <AllChannelOrdersPage readOnly />);
    const label = await screen.findByText('Lines held');
    await waitFor(() => expect(label.parentElement?.textContent).toBe('Lines held7lines with an open hold'));
    expect(getHeldCounts).toHaveBeenCalled();
  });

  it('Batches shows the "batches held" chip', async () => {
    vi.mocked(listBatches).mockResolvedValue([openBatch, held]);
    renderAt('/production/batches', '/production/batches', <BatchesPage readOnly />);
    await screen.findAllByTestId('batch-card');
    expect(await screen.findByTestId('held-count')).toHaveTextContent('2 batches held');
    expect(getHeldCounts).toHaveBeenCalled();
  });
});
