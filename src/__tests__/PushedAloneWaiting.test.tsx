import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearSession, setSession } from '../api/client';
import { resetProductionShell } from '../hooks/useProductionShell';
import type { BatchSummary } from '../types/production';
import BatchesPage from '../pages/production/BatchesPage';
import PushedAloneWaiting from '../components/production/PushedAloneWaiting';
import { listBatches } from '../api/production';
import { getHeldCounts } from '../api/releaseUnits';

/** Clayton's condition on Push alone (backend PR 1, 8 Dec 2026): auto-push
 * never sends a batch Push alone made, so the Batches page carries a card,
 * "Pushed alone, waiting for a person: N", with each batch's number, order,
 * age (from pushed_alone_at) and the server's sentence, and a Push out button
 * only when the server would take the push and the sign-in is not read-only. */

const WHY = 'Made by Push alone: auto-push never sends these; a person pushes it out.';
const NOW = new Date('2026-12-08T12:00:00Z');

function token(roles: string[]): string {
  const payload = btoa(JSON.stringify({ sub: 'u-me', roles, org: 'o1' })).replace(/=+$/, '');
  return `h.${payload}.s`;
}

const base = {
  scan_code: 'TK', business_entities: [], tags: [], stock: '80#', channel: 'press_run', used: 5, capacity: 24, blanks: 19, half: false, full: false, orders: 1, lines: 2,
  channels: ['hotel_portal'], oldest_line_age_seconds: 3600, docket_number: null, released_at: null, released_by_id: null, marked_done_at: null, marked_done_by_id: null,
  fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1'], holds: [], changes_refused: null, push_refused: null, empty: false, cancelled: false, release_state: null,
  batch_state: 'open', state_words: 'Open: 5 of 24.', since: null, filters: ['working', 'open', 'all'], pushed_alone: true,
};
const first = {
  ...base, unit_id: 'u-301', batch_number: 301, oldest_line_ref: 'ORD-AAA111', pushed_alone_at: '2026-12-06T12:00:00Z', why_not_auto_pushed: WHY,
} as unknown as BatchSummary;
const second = {
  ...base, unit_id: 'u-302', batch_number: 302, oldest_line_ref: 'ORD-BBB222', pushed_alone_at: '2026-12-08T09:00:00Z', why_not_auto_pushed: WHY,
} as unknown as BatchSummary;
const refused = {
  ...second, unit_id: 'u-303', batch_number: 303, push_refused: 'Order ORD-CCC333 on this batch is cancelled; nothing is pushed out.',
} as unknown as BatchSummary;
const heldAlone = {
  ...second, unit_id: 'u-304', batch_number: 304, batch_state: 'held', state_words: 'Held: plate scratched.',
  holds: [{ hold_id: 'h1', reason: 'held_by_person', why: 'held by a person (plate scratched)', opened_by: 'Jeni', opened_at: '2026-12-08T10:00:00Z', step: null, line_item_id: null, order_id: null, order_ref: null }],
} as unknown as BatchSummary;
const pushedOut = {
  ...second, unit_id: 'u-305', batch_number: 305, batch_state: 'recorded_not_sent', why_not_auto_pushed: null, filters: ['working', 'recorded_or_pushed', 'all'],
} as unknown as BatchSummary;
const ordinary = {
  ...second, unit_id: 'u-306', batch_number: 306, pushed_alone: false, pushed_alone_at: null, why_not_auto_pushed: null,
} as unknown as BatchSummary;

vi.mock('../api/production', () => ({
  listBatches: vi.fn(() => Promise.resolve([])),
  markHalfBatch: vi.fn(),
  getProductionSettings: vi.fn(() => Promise.resolve({ production_view: 'cards' })),
  getBatchPage: vi.fn(),
}));
vi.mock('../api/releaseUnits', () => ({
  getHeldCounts: vi.fn(() => Promise.resolve({ orders: 0, lines: 0, batches: 0 })),
  listHeldQueue: vi.fn(() => Promise.resolve([])),
  clearUnitHold: vi.fn(),
  splitHoldOnce: vi.fn(),
}));
vi.mock('../api/orders', () => ({ listPrinterOrders: vi.fn(() => Promise.resolve([])), listShopTags: vi.fn(() => Promise.resolve({ tags: [] })), updateOrder: vi.fn() }));
vi.mock('../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../api/organizations', () => ({ getMyOrganization: vi.fn(), getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o', name: 'S', mark: { url: 'x', alt: 'S', source: 'shop_profile' } })) }));

function card(batches: BatchSummary[], readOnly = false) {
  return render(
    <MemoryRouter>
      <PushedAloneWaiting batches={batches} readOnly={readOnly} onPushOut={() => undefined} now={NOW} />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  resetProductionShell();
  setSession({ access_token: token(['printer_admin']), token_type: 'bearer', expires_in: 900 });
  vi.mocked(getHeldCounts).mockResolvedValue({ orders: 0, lines: 0, batches: 0 });
});
afterEach(() => {
  cleanup();
  clearSession();
});

describe('the Pushed alone card', () => {
  it('lists two waiting batches with their ages, orders and a Push out button each', () => {
    card([second, ordinary, first]);
    expect(screen.getByTestId('pushed-alone-waiting-title').textContent).toBe('Pushed alone, waiting for a person: 2');
    const rows = screen.getAllByTestId('pushed-alone-row');
    expect(rows).toHaveLength(2);
    // Oldest first, by pushed_alone_at.
    expect(within(rows[0]).getByTestId('pushed-alone-batch').textContent).toBe('Batch 301');
    expect(within(rows[0]).getByTestId('pushed-alone-order').textContent).toBe('ORD-AAA111');
    expect(within(rows[0]).getByTestId('pushed-alone-age').textContent).toBe('2 d old');
    expect(within(rows[1]).getByTestId('pushed-alone-batch').textContent).toBe('Batch 302');
    expect(within(rows[1]).getByTestId('pushed-alone-age').textContent).toBe('3 h old');
    expect(within(rows[0]).getByTestId('pushed-alone-push-out').textContent).toBe('Push out 301 →');
    expect(within(rows[1]).getByTestId('pushed-alone-push-out').textContent).toBe('Push out 302 →');
  });

  it("shows the server's sentence byte for byte", () => {
    card([first]);
    expect(screen.getByTestId('pushed-alone-why').textContent).toBe(WHY);
  });

  it('offers no Push out when the server refuses the push', () => {
    card([refused]);
    expect(screen.getByTestId('pushed-alone-row')).toBeTruthy();
    expect(screen.queryByTestId('pushed-alone-push-out')).toBeNull();
  });

  it('offers no Push out to a read-only sign-in', () => {
    card([first, second], true);
    expect(screen.getAllByTestId('pushed-alone-row')).toHaveLength(2);
    expect(screen.queryByTestId('pushed-alone-push-out')).toBeNull();
  });

  it("shows a held batch's hold in the server's words", () => {
    card([heldAlone]);
    expect(screen.getByTestId('pushed-alone-hold').textContent).toBe('held by a person (plate scratched)');
  });

  it('is not there when no batch waits: none pushed alone, or pushed out already', () => {
    card([ordinary, pushedOut]);
    expect(screen.queryByTestId('pushed-alone-waiting')).toBeNull();
  });
});

describe('on the Batches page', () => {
  it('carries the card from the server rows', async () => {
    vi.mocked(listBatches).mockResolvedValue([first, second, ordinary]);
    render(
      <MemoryRouter initialEntries={['/production/batches']}>
        <Routes>
          <Route path="/production/batches" element={<BatchesPage readOnly={false} />} />
        </Routes>
      </MemoryRouter>,
    );
    expect((await screen.findByTestId('pushed-alone-waiting-title')).textContent).toBe('Pushed alone, waiting for a person: 2');
  });

  it("reads the page's whole batch list, not the list the Show menu filters", async () => {
    // The open alone batch is not in the Done view; the card still lists it.
    const doneBatch = { ...ordinary, unit_id: 'u-307', batch_number: 307, batch_state: 'done', state_words: 'Done 7 Dec.', filters: ['done', 'all'] } as unknown as BatchSummary;
    vi.mocked(listBatches).mockResolvedValue([first, doneBatch]);
    render(
      <MemoryRouter initialEntries={['/production/batches']}>
        <Routes>
          <Route path="/production/batches" element={<BatchesPage readOnly={false} />} />
        </Routes>
      </MemoryRouter>,
    );
    await screen.findByTestId('pushed-alone-waiting');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'done' } });
    expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('done');
    expect(screen.getByTestId('pushed-alone-waiting-title').textContent).toBe('Pushed alone, waiting for a person: 1');
    expect(within(screen.getByTestId('pushed-alone-row')).getByTestId('pushed-alone-batch').textContent).toBe('Batch 301');
  });

  it('has no card when the server lists none', async () => {
    vi.mocked(listBatches).mockResolvedValue([ordinary]);
    render(
      <MemoryRouter initialEntries={['/production/batches']}>
        <Routes>
          <Route path="/production/batches" element={<BatchesPage readOnly={false} />} />
        </Routes>
      </MemoryRouter>,
    );
    // The rows have loaded: the counts read one open batch.
    expect((await screen.findByText(/^1 open/)).textContent).toContain('1 open');
    expect(screen.queryByTestId('pushed-alone-waiting')).toBeNull();
  });
});
