import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BatchPage from '../../../pages/production/BatchPage';
import OrderTrailPanel from '../../orders/OrderTrailPanel';
import { ApiError } from '../../../api/client';
import type { BatchPage as BatchPageFacts } from '../../../types/batchPage';
import type { AuditTrailEntry } from '../../../types/notes';
import { ShopTimezoneForTests } from '../../../contexts/ShopTimezoneContext';

/** Rev 49 (30 Nov 2026), the Note… button on backend #339's endpoints: one
 * click where a person already acts, a one-field form under it, Save → one
 * audit row with the author; the result in words beside the button; the
 * trail re-read so the row appears newest first; nothing for a reader. */

const now = new Date();
now.setHours(14, 2, 0, 0);

function facts(audit: BatchPageFacts['audit'] = []): BatchPageFacts {
  return {
    summary: {
      unit_id: 'u-7', batch_number: 7, scan_code: 'TK-7', business_entities: ['SSUS'], tags: [], stock: '80#', channel: 'press_run', used: 4, capacity: 24, blanks: 20, half: false, full: false, orders: 1, lines: 1,
      channels: ['taylor'], oldest_line_ref: 'W1', oldest_line_age_seconds: 3600, release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, marked_done_at: null, marked_done_by_id: null,
      fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1'],
    },
    lines: [{ line_item_id: 'l1', order_id: 'o1', order_ref: 'W1', customer: 'Sprouts', product: 'BC', quantity: 1, pack_size: 250, cards: 250, lane: 'press_run', art_files: 0 }],
    job_ticket: null, sheet: null, lines_with_art: 0, docket_send_enabled: false, docket_host: null,
    audit,
  };
}

const noteRow: AuditTrailEntry = { id: 'n1', timestamp: now.toISOString(), action: 'note_added', user_id: 'u-me', author_name: 'Pat Printer', resource_type: 'release_unit', resource_id: 'u-7', details: { text: 'customer called, wants it Friday' } };

const getBatchPage = vi.fn();
const addUnitNote = vi.fn();
const addOrderNote = vi.fn();
const getOrderTrail = vi.fn();
vi.mock('../../../api/production', () => ({
  getBatchPage: () => getBatchPage(),
  getReadOnlyBatchPage: vi.fn(() =>
    Promise.resolve({
      summary: { unit_id: 'u-7', batch_number: 7, scan_code: 'TK-7', stock: '120#', used: 1, capacity: 24, half: false, blanks: 23, orders: 1, lines: 1, oldest_line_ref: null, oldest_line_age_seconds: null, business_entities: [], tags: [], state_words: '', needs_attention: false, path: null, empty: false, cancelled: false, marked_done_at: null, holds: [] },
      changes_refused: null,
      push_refused: null,
      lines: [],
    }),
  ),
  openJobTicket: vi.fn(),
  markBatchDone: vi.fn(),
}));
vi.mock('../../../api/notes', () => ({
  addUnitNote: (...args: unknown[]) => addUnitNote(...args),
  addOrderNote: (...args: unknown[]) => addOrderNote(...args),
  getOrderTrail: (...args: unknown[]) => getOrderTrail(...args),
}));
vi.mock('../../../api/orders', () => ({ listShopTags: vi.fn(() => Promise.resolve({ tags: [] })), listPrinterOrders: vi.fn(() => Promise.resolve([])), updateOrder: vi.fn() }));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../lib/roles', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../lib/roles')>()), isShadowReader: () => false, currentUserId: () => 'u-me' }));

// Shop-local dates (9 Dec 2026): the expected "14:02" is built from local
// time (setHours), so the zone given is the runner's own. null mounts with no
// zone at all, as on first load before the shell answers.
const RUNNER_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

function mountBatch(readOnly = false, zone: string | null = RUNNER_ZONE) {
  const page = (
    <MemoryRouter initialEntries={['/production/batches/u-7']}>
      <Routes>
        <Route path="/production/batches/:unitId" element={<BatchPage readOnly={readOnly} />} />
      </Routes>
    </MemoryRouter>
  );
  return render(zone ? <ShopTimezoneForTests zone={zone}>{page}</ShopTimezoneForTests> : page);
}

beforeEach(() => {
  getBatchPage.mockReset();
  addUnitNote.mockReset();
  addOrderNote.mockReset();
  getOrderTrail.mockReset();
});

describe('Note… on the batch page', () => {
  it('opens a one-field form under the button; Cancel closes it with nothing sent', async () => {
    getBatchPage.mockResolvedValue(facts());
    mountBatch();
    const actions = within(await screen.findByTestId('batch-actions'));
    expect(actions.getByTestId('note-leads')).toHaveTextContent('Opens a one-line form below');
    expect(actions.queryByTestId('note-form')).toBeNull();
    await userEvent.click(actions.getByTestId('note'));
    expect(actions.getByTestId('note-form')).toBeInTheDocument();
    expect(actions.getByLabelText('Note on Batch 7')).toBeInTheDocument();
    await userEvent.click(actions.getByTestId('note-cancel'));
    expect(actions.queryByTestId('note-form')).toBeNull();
    expect(addUnitNote).not.toHaveBeenCalled();
  });

  it('Save posts the text to the unit, says so beside the button, and the trail re-reads with the note newest first, by you', async () => {
    getBatchPage.mockResolvedValueOnce(facts()).mockResolvedValueOnce(facts([noteRow]));
    addUnitNote.mockResolvedValue(noteRow);
    mountBatch();
    const actions = within(await screen.findByTestId('batch-actions'));
    expect(within(screen.getByTestId('batch-audit')).queryAllByTestId('audit-entry')).toHaveLength(0);
    await userEvent.click(actions.getByTestId('note'));
    await userEvent.type(actions.getByTestId('note-text'), 'customer called, wants it Friday');
    await userEvent.click(actions.getByTestId('note-save'));
    await waitFor(() => expect(addUnitNote).toHaveBeenCalledWith('u-7', 'customer called, wants it Friday'));
    expect(await actions.findByTestId('note-result')).toHaveTextContent('Note recorded 14:02 by you');
    expect(actions.queryByTestId('note-form')).toBeNull();
    const rows = await within(screen.getByTestId('batch-audit')).findAllByTestId('audit-entry');
    expect(rows[0]).toHaveTextContent('Note: customer called, wants it Friday · by you');
  });

  it('a refusal is said in words beside the button and the form stays open', async () => {
    getBatchPage.mockResolvedValue(facts());
    addUnitNote.mockRejectedValue(new ApiError(403, 'Insufficient permissions'));
    mountBatch();
    const actions = within(await screen.findByTestId('batch-actions'));
    await userEvent.click(actions.getByTestId('note'));
    await userEvent.type(actions.getByTestId('note-text'), 'x');
    await userEvent.click(actions.getByTestId('note-save'));
    expect(await actions.findByTestId('note-refusal')).toHaveTextContent('Refused: Insufficient permissions');
    expect(actions.getByTestId('note-form')).toBeInTheDocument();
    expect(getBatchPage).toHaveBeenCalledTimes(1);
  });

  it('a reader sees no Note… button', async () => {
    getBatchPage.mockResolvedValue(facts());
    mountBatch(true);
    await screen.findByTestId('batch-title');
    expect(screen.queryByTestId('note')).toBeNull();
    // 8 Dec 2026 (Clayton; Fable): the read-only page carries no audit trail.
    expect(screen.queryByTestId('batch-audit')).toBeNull();
    expect(screen.queryByTestId('audit-entry')).toBeNull();
  });
});

describe('the trail with Note… on the order page', () => {
  const older: AuditTrailEntry = { id: 'a0', timestamp: new Date(now.getTime() - 3_600_000).toISOString(), action: 'release_unit_placed', user_id: null, author_name: 'the system', resource_type: 'release_unit', resource_id: 'u-7', details: null };
  it('with no zone known, the note result carries no time, never the browser\'s clock', async () => {
    getBatchPage.mockResolvedValueOnce(facts()).mockResolvedValueOnce(facts([noteRow]));
    addUnitNote.mockResolvedValue(noteRow);
    mountBatch(false, null);
    const actions = within(await screen.findByTestId('batch-actions'));
    await userEvent.click(actions.getByTestId('note'));
    await userEvent.type(actions.getByTestId('note-text'), 'customer called, wants it Friday');
    await userEvent.click(actions.getByTestId('note-save'));
    const result = await actions.findByTestId('note-result');
    expect(result.textContent).toBe('Note recorded by you');
    expect(result.textContent).not.toContain('14:02');
    expect(result.textContent).not.toMatch(/\d\d:\d\d/);
  });

  const orderNote: AuditTrailEntry = { ...noteRow, id: 'n2', resource_type: 'order', resource_id: 'o1', details: { text: 'ship with the Monday run', order_number: 'W1' } };

  it('reads the trail newest first with the author; Save posts to the order and the new row appears first', async () => {
    getOrderTrail.mockResolvedValueOnce({ order_id: 'o1', entries: [older] }).mockResolvedValueOnce({ order_id: 'o1', entries: [orderNote, older] });
    addOrderNote.mockResolvedValue(orderNote);
    render(<ShopTimezoneForTests zone={RUNNER_ZONE}><OrderTrailPanel orderId="o1" readOnly={false} /></ShopTimezoneForTests>);
    const panel = within(await screen.findByTestId('order-trail'));
    const first = (await panel.findAllByTestId('order-trail-entry'))[0]!;
    expect(first).toHaveTextContent('release unit placed');
    expect(within(first).getByTestId('order-trail-author')).toHaveTextContent('— the system');
    await userEvent.click(panel.getByTestId('note'));
    await userEvent.type(panel.getByLabelText('Note on this order'), 'ship with the Monday run');
    await userEvent.click(panel.getByTestId('note-save'));
    await waitFor(() => expect(addOrderNote).toHaveBeenCalledWith('o1', 'ship with the Monday run'));
    expect(await panel.findByTestId('note-result')).toHaveTextContent('Note recorded 14:02 by you');
    await waitFor(() => expect(panel.getAllByTestId('order-trail-entry')).toHaveLength(2));
    const rows = panel.getAllByTestId('order-trail-entry');
    expect(rows[0]).toHaveTextContent('Note: ship with the Monday run');
    expect(within(rows[0]!).getByTestId('order-trail-author')).toHaveTextContent('— Pat Printer');
    expect(rows[1]).toHaveTextContent('release unit placed');
  });

  it('a reader gets no trail and no button', () => {
    render(<OrderTrailPanel orderId="o1" readOnly />);
    expect(screen.queryByTestId('order-trail')).toBeNull();
    expect(screen.queryByTestId('note')).toBeNull();
    expect(getOrderTrail).not.toHaveBeenCalled();
  });
});
