import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearSession, setSession } from '../api/client';
import BatchPage, { auditText } from '../pages/production/BatchPage';
import ReopenAfterDone, { REOPEN_DONE_NOTE, offersReopenAfterDone, reopenedStepLine } from '../components/production/ReopenAfterDone';
import type { BatchPage as BatchPageFacts, BatchPageAuditEntry } from '../types/batchPage';
import type { BatchSummary, ReopenAfterDoneResult } from '../types/production';

/** Reopen after mark done (backend, 16 Dec 2026; Guardian 09:46, Q2): a
 * "Reopen…" button beside "Marked done" on the batch page, shown only when the
 * server sends can_reopen_done and the viewer holds production:reopen (the
 * printer admin's). A reason, then the server's plan, then Yes. */

const PLAN: ReopenAfterDoneResult = {
  applied: false,
  reason: 'marked done by mistake',
  unit_id: 'u-113',
  batch_number: 113,
  steps: [
    { position: 2, name: 'Press', from: 'skipped', to: 'at', source: 'mark_done_record' },
    { position: 3, name: 'Cut', from: 'skipped', to: 'pending', source: 'mark_done_record' },
  ],
  marked_done_at: '2026-12-16T15:00:00Z',
  marked_done_by_id: 'u-me',
  reopened_at: null,
};

const reopenAfterDone = vi.fn((_unitId: string, _reason: string, confirm: boolean) =>
  Promise.resolve(confirm ? { ...PLAN, applied: true, reopened_at: '2026-12-16T16:00:00Z' } : PLAN),
);
let facts: BatchPageFacts;
const getBatchPage = vi.fn(() => Promise.resolve(facts));
vi.mock('../api/production', () => ({
  getBatchPage: () => getBatchPage(),
  openJobTicket: vi.fn(),
  markBatchDone: vi.fn(),
  reopenAfterDone: (unitId: string, reason: string, confirm: boolean) => reopenAfterDone(unitId, reason, confirm),
}));
vi.mock('../api/releaseUnits', () => ({
  reopenToPlacement: vi.fn(), linkUnit: vi.fn(), unitNotFound: vi.fn(), clearUnitHold: vi.fn(), releaseUnit: vi.fn(), cancelHeldUnits: vi.fn(),
  listHeldQueue: vi.fn(() => Promise.resolve([])), splitHoldOnce: vi.fn(),
}));
vi.mock('../api/orders', () => ({ listShopTags: vi.fn(() => Promise.resolve({ tags: [] })), listPrinterOrders: vi.fn(() => Promise.resolve([])), updateOrder: vi.fn() }));
vi.mock('../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../lib/roles', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/roles')>()), isShadowReader: () => false, currentUserId: () => 'u-me' }));

const summary: BatchSummary = {
  unit_id: 'u-113', batch_number: 113, scan_code: 'TK-113', business_entities: [], tags: [], stock: 'BC 120#', channel: 'press_run', used: 2, capacity: 24, blanks: 22, half: false, full: false, orders: 1, lines: 1,
  channels: ['taylor'], oldest_line_ref: 'W7001', oldest_line_age_seconds: 3600, release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false,
  marked_done_at: '2026-12-16T15:00:00Z', marked_done_by_id: 'u-me', can_reopen_done: true,
  fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1'],
} as unknown as BatchSummary;

function pageFacts(s: Partial<BatchSummary>): BatchPageFacts {
  return { summary: { ...summary, ...s }, lines: [], job_ticket: null, sheet: null, lines_with_art: 0, docket_send_enabled: false, docket_host: null, audit: [], note_placed: [] } as unknown as BatchPageFacts;
}

function mountPage() {
  return render(
    <MemoryRouter initialEntries={['/production/batches/u-113']}>
      <Routes>
        <Route path="/production/batches/:unitId" element={<BatchPage readOnly={false} />} />
      </Routes>
    </MemoryRouter>,
  );
}

function signInAs(roles: string[]) {
  const b64 = (text: string) => btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  setSession({ access_token: `${b64('{"alg":"none"}')}.${b64(JSON.stringify({ roles }))}.sig`, token_type: 'bearer', expires_in: 900 });
}

beforeEach(() => {
  reopenAfterDone.mockClear();
  getBatchPage.mockClear();
});
afterEach(() => clearSession());

describe('who is offered Reopen', () => {
  it('only when the server sends can_reopen_done true and the viewer may reopen, never read-only', () => {
    expect(offersReopenAfterDone({ can_reopen_done: true }, true)).toBe(true);
    expect(offersReopenAfterDone({ can_reopen_done: false }, true)).toBe(false);
    expect(offersReopenAfterDone({}, true)).toBe(false);
    expect(offersReopenAfterDone({ can_reopen_done: true }, false)).toBe(false);
    expect(offersReopenAfterDone({ can_reopen_done: true }, true, true)).toBe(false);
  });

  it('renders nothing when not offered', () => {
    const { container } = render(<ReopenAfterDone batch={{ ...summary, can_reopen_done: false }} canReopen onReopened={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('Reopen, the two steps', () => {
  it('a reason of three characters or more, then the plan (nothing written), then Yes', async () => {
    const onReopened = vi.fn();
    render(<ReopenAfterDone batch={summary} canReopen onReopened={onReopened} />);
    await userEvent.click(screen.getByTestId('reopen-done-open'));
    await userEvent.type(screen.getByTestId('reopen-done-reason'), 'ab');
    expect(screen.getByTestId('reopen-done-next')).toBeDisabled();
    expect(screen.getByTestId('reopen-done-hint')).toHaveTextContent('Add a reason (3 characters or more).');
    await userEvent.type(screen.getByTestId('reopen-done-reason'), 'c marked by mistake');
    await userEvent.click(screen.getByTestId('reopen-done-next'));
    expect(reopenAfterDone).toHaveBeenCalledTimes(1);
    expect(reopenAfterDone).toHaveBeenLastCalledWith('u-113', 'abc marked by mistake', false);
    const plan = await screen.findByTestId('reopen-done-plan');
    expect(within(plan).getByTestId('reopen-done-note')).toHaveTextContent(REOPEN_DONE_NOTE);
    expect(within(plan).getAllByTestId('reopen-done-step').map((li) => li.textContent)).toEqual([
      'Step 2 Press: skipped → at the step',
      'Step 3 Cut: skipped → not started',
    ]);
    expect(onReopened).not.toHaveBeenCalled();
    await userEvent.click(within(plan).getByTestId('reopen-done-confirm'));
    expect(reopenAfterDone).toHaveBeenCalledTimes(2);
    expect(reopenAfterDone).toHaveBeenLastCalledWith('u-113', 'abc marked by mistake', true);
    await waitFor(() => expect(onReopened).toHaveBeenCalledTimes(1));
    expect(onReopened.mock.calls[0][0].applied).toBe(true);
  });

  it('a refusal reads the server sentence, and nothing is confirmed', async () => {
    const SHIPPED = "Batch 113 can't be reopened: order ORD-1 on it shipped on 16 Dec 2026. Nothing was changed.";
    reopenAfterDone.mockRejectedValueOnce(new Error(SHIPPED));
    const onReopened = vi.fn();
    render(<ReopenAfterDone batch={summary} canReopen onReopened={onReopened} />);
    await userEvent.click(screen.getByTestId('reopen-done-open'));
    await userEvent.type(screen.getByTestId('reopen-done-reason'), 'try again');
    await userEvent.click(screen.getByTestId('reopen-done-next'));
    expect(await screen.findByTestId('reopen-done-result')).toHaveTextContent(SHIPPED);
    expect(screen.queryByTestId('reopen-done-confirm')).toBeNull();
    expect(reopenAfterDone).toHaveBeenCalledTimes(1);
    expect(onReopened).not.toHaveBeenCalled();
  });

  it('every step in words, never a code', () => {
    expect(reopenedStepLine({ position: 4, name: 'Foil', from: 'skipped', to: 'returned', source: 'timestamps' })).toBe('Step 4 Foil: skipped → back from the vendor');
    expect(reopenedStepLine({ position: 5, name: 'Emboss', from: 'skipped', to: 'out', source: 'timestamps' })).toBe('Step 5 Emboss: skipped → out at the vendor');
  });
});

describe('the batch page', () => {
  it('a printer admin sees Reopen beside "Marked done"; after it the page says so and reloads', async () => {
    signInAs(['printer_admin']);
    facts = pageFacts({});
    mountPage();
    const actions = await screen.findByTestId('batch-actions');
    expect(within(actions).getByTestId('marked-done-line')).toBeInTheDocument();
    await userEvent.click(within(actions).getByTestId('reopen-done-open'));
    await userEvent.type(within(actions).getByTestId('reopen-done-reason'), 'marked done by mistake');
    await userEvent.click(within(actions).getByTestId('reopen-done-next'));
    facts = pageFacts({ marked_done_at: null, marked_done_by_id: null, can_reopen_done: false });
    await userEvent.click(await within(actions).findByTestId('reopen-done-confirm'));
    await waitFor(() => expect(getBatchPage).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId('action-result')).toHaveTextContent('Batch 113 reopened; 2 steps put back.');
    expect(screen.queryByTestId('marked-done-line')).toBeNull();
    expect(screen.queryByTestId('reopen-done-open')).toBeNull();
  });

  it('the order desk sees "Marked done" and no Reopen, even when the server would accept it', async () => {
    signInAs(['order_desk']);
    facts = pageFacts({});
    mountPage();
    const actions = await screen.findByTestId('batch-actions');
    expect(within(actions).getByTestId('marked-done-line')).toBeInTheDocument();
    expect(within(actions).queryByTestId('reopen-done-open')).toBeNull();
  });

  it('a printer admin sees no Reopen when the server says no (a shipped order) or does not say (older backend)', async () => {
    signInAs(['printer_admin']);
    for (const over of [{ can_reopen_done: false }, { can_reopen_done: undefined }]) {
      facts = pageFacts(over);
      const { unmount } = mountPage();
      const actions = await screen.findByTestId('batch-actions');
      expect(within(actions).getByTestId('marked-done-line')).toBeInTheDocument();
      expect(within(actions).queryByTestId('reopen-done-open')).toBeNull();
      unmount();
    }
  });

  it('the audit row reads in words with its reason', () => {
    const entry = { id: 'a1', action: 'release_unit_mark_done_reopened', timestamp: '2026-12-16T16:00:00Z', user_id: 'u-me', user_name: null, details: { reason: 'marked done by mistake', supersedes_audit_id: 'a0' } } as unknown as BatchPageAuditEntry;
    expect(auditText(entry, 'u-me')).toBe('Reopened after mark done · marked done by mistake · by you');
  });
});
