import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BatchesPage from '../BatchesPage';
import BatchPage from '../BatchPage';
import type { BatchSummary } from '../../../types/production';
import { serverMarkedDone, serverOpen } from '../../../__tests__/fixtures/batchState';
import { listBatches } from '../../../api/production';

/** The list view (a26, 18 Nov 2026): cards by default (RGI untouched); the
 * shop's production setting opens the list; the browser's toggle overrides
 * either and is remembered; the list carries the design's columns; the tag
 * chips keep or drop batches by their orders' tags, exclude winning. */

const batch = (over: Partial<BatchSummary>): BatchSummary => ({
  ...serverOpen(over.used ?? 24, over.capacity ?? 24),
  unit_id: 'u-101', batch_number: 101, scan_code: 'K7M2Q9XA', business_entities: ['single_source'], stock: '120#', channel: 'press_run',
  used: 24, capacity: 24, blanks: 0, full: true, orders: 8, lines: 8, channels: ['press_run'], oldest_line_ref: 'W678797', oldest_line_age_seconds: 13 * 86400,
  release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1'], tags: ['Express'], ...over,
});
const batches = [batch({}), batch({ unit_id: 'u-102', batch_number: 102, scan_code: '44RJBPZS', used: 23, full: false, blanks: 1, tags: [], oldest_line_ref: 'W680797', oldest_line_age_seconds: 10 * 86400 })];
let shopView: 'cards' | 'list' = 'cards';
const getProductionSettings = vi.fn(() => Promise.resolve({ split_when_unplaceable: true, gang_whole_orders: true, hold_age_days: 3, shop_name: 'S', timezone: 'UTC', production_view: shopView }));
const getBatchPage = vi.fn();
const getReadOnlyBatchPage = vi.fn(() =>
  Promise.resolve({
    summary: { unit_id: 'u-101', batch_number: 101, scan_code: 'K7M2Q9XA', stock: '120#', used: 24, capacity: 24, half: false, blanks: 0, orders: 8, lines: 8, oldest_line_ref: 'W678797', oldest_line_age_seconds: 13 * 86400, business_entities: [], tags: ['Express'], state_words: '', needs_attention: false, path: null, empty: false, cancelled: false, marked_done_at: null, holds: [] },
    changes_refused: null,
    push_refused: null,
    lines: [],
  }),
);
vi.mock('../../../api/production', () => ({
  listBatches: vi.fn(() => Promise.resolve(batches)),
  getBatchPage: () => getBatchPage(),
  getReadOnlyBatchPage: () => getReadOnlyBatchPage(),
  markHalfBatch: vi.fn(),
  getProductionSettings: () => getProductionSettings(),
}));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../api/organizations', () => ({ getMyOrganization: vi.fn(), getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o', name: 'S', mark: { url: 'x', alt: 'S', source: 'shop_profile' } })) }));

function mount(readOnly = false) {
  return render(
    <MemoryRouter>
      <BatchesPage readOnly={readOnly} />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  shopView = 'cards';
  getProductionSettings.mockClear();
  getBatchPage.mockClear();
  getReadOnlyBatchPage.mockClear();
});

describe('the batches list view', () => {
  it('opens on cards by default and the toggle switches to the list, remembered for this browser', async () => {
    const user = userEvent.setup();
    mount();
    await waitFor(() => expect(screen.getAllByText(/W678797/).length).toBeGreaterThan(0));
    expect(screen.queryByTestId('batches-table')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'List' }));
    const table = await screen.findByTestId('batches-table');
    expect(within(table).getAllByTestId('batch-row').length).toBe(2);
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent?.replace(/ [▲▼]$/, ''))).toEqual(['Batch', 'Ticket code', 'Stock', 'Positions', 'Orders · lines', 'Oldest line', 'Bills to', 'Tags', 'State']);
    const first = within(table).getAllByTestId('batch-row')[0]!;
    expect(first).toHaveTextContent('101');
    expect(first).toHaveTextContent('24 / 24 · full');
    expect(first).toHaveTextContent('Express');
    expect(within(first).getByRole('link', { name: '101' })).toHaveAttribute('href', '/production/batches/u-101');
    expect(localStorage.getItem('teaky.production.view')).toBe('list');
  });

  it("opens on the list when the shop's setting says so, and a read-only reader's rows link to the read-only batch page", async () => {
    shopView = 'list';
    const staff = mount();
    expect(await screen.findByTestId('batches-table')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('link', { name: '101' })).toBeTruthy();
    staff.unmount();
    localStorage.setItem('teaky.production.view', 'list');
    // 8 Dec 2026 (Clayton): read-only opens a batch page too — its read-only form.
    render(
      <MemoryRouter initialEntries={['/production/batches']}>
        <Routes>
          <Route path="/production/batches" element={<BatchesPage readOnly />} />
          <Route path="/production/batches/:unitId" element={<BatchPage readOnly />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('batches-table')).toBeTruthy();
    expect(getProductionSettings).toHaveBeenCalledTimes(1); // the reader never asks for the setting
    const link = screen.getByRole('link', { name: '101' });
    expect(link).toHaveAttribute('href', '/production/batches/u-101');
    await userEvent.setup().click(link);
    expect(await screen.findByTestId('read-only-batch')).toBeTruthy();
    expect(getReadOnlyBatchPage).toHaveBeenCalledTimes(1);
    expect(getBatchPage).not.toHaveBeenCalled();
  });

  it('the tag chips keep or drop batches by their orders tags; exclude wins', async () => {
    const user = userEvent.setup();
    localStorage.setItem('teaky.production.view', 'list');
    mount();
    const table = await screen.findByTestId('batches-table');
    expect(within(table).getAllByTestId('batch-row').length).toBe(2);
    const chip = within(screen.getByTestId('tag-chips')).getByRole('button', { name: 'Express' });
    await user.click(chip); // only Express
    expect(within(table).getAllByTestId('batch-row').length).toBe(1);
    await user.click(chip); // without Express
    expect(within(table).getAllByTestId('batch-row').map((r) => r.textContent)).toEqual(expect.arrayContaining([expect.stringContaining('102')]));
    expect(within(table).getAllByTestId('batch-row').length).toBe(1);
    await user.click(chip); // off
    expect(within(table).getAllByTestId('batch-row').length).toBe(2);
  });

  it('a batch marked done by a person leaves Open and sits under Done with the mark (a27)', async () => {
    vi.mocked(listBatches).mockResolvedValueOnce([
      ...batches,
      batch({ unit_id: 'u-103', batch_number: 103, scan_code: 'EF1374TE', marked_done_at: '2026-11-20T14:00:00Z', marked_done_by_id: 'person-1', ...serverMarkedDone('20 Nov') }),
    ]);
    localStorage.setItem('teaky.production.view', 'list');
    mount();
    expect(await screen.findByTestId('batches-table')).toBeTruthy();
    expect(screen.getByText(/2 open/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '101' })).toBeTruthy();
    expect(screen.queryAllByRole('link', { name: '103' })).toEqual([]);
    await userEvent.selectOptions(screen.getByDisplayValue('Working set'), 'done');
    expect(await screen.findByRole('link', { name: '103' })).toBeTruthy();
    expect(screen.getByText(/Marked done/)).toBeInTheDocument();
    expect(screen.queryAllByRole('link', { name: '101' })).toEqual([]);
  });
});
