import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearSession, setSession } from '../api/client';
import BatchPage from '../pages/production/BatchPage';
import ClosedToPlacement, { closedLine } from '../components/production/ClosedToPlacement';
import type { BatchPage as BatchPageFacts } from '../types/batchPage';
import type { BatchSummary } from '../types/production';

/** 1b (backend #415, 7 Dec 2026): a batch recorded, started on the floor or
 * marked done takes no new lines; the page and the list say why in one plain
 * line, and a person reopens it with a reason when the server would accept it
 * (L11: the way through). An older backend sends neither field: nothing shows. */

const reopenToPlacement = vi.fn((..._a: unknown[]) =>
  Promise.resolve({ unit_id: 'u-113', batch_number: 113, reopened_at: '2026-12-07T17:00:00Z', reason: 'more cards came in', lines_placed: 2 }),
);
vi.mock('../api/releaseUnits', () => ({
  reopenToPlacement: (...a: unknown[]) => reopenToPlacement(...a),
  linkUnit: vi.fn(), unitNotFound: vi.fn(), clearUnitHold: vi.fn(), releaseUnit: vi.fn(), cancelHeldUnits: vi.fn(),
  listHeldQueue: vi.fn(() => Promise.resolve([])), splitHoldOnce: vi.fn(),
}));

const summary: BatchSummary = {
  unit_id: 'u-113', batch_number: 113, scan_code: 'TK-113', business_entities: [], tags: [], stock: 'BC 120#', channel: 'press_run', used: 2, capacity: 24, blanks: 22, half: false, full: false, orders: 1, lines: 1,
  channels: ['taylor'], oldest_line_ref: 'W7001', oldest_line_age_seconds: 3600, release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, marked_done_at: null, marked_done_by_id: null,
  fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1'],
} as unknown as BatchSummary;

let facts: BatchPageFacts;
const getBatchPage = vi.fn(() => Promise.resolve(facts));
vi.mock('../api/production', () => ({ getBatchPage: () => getBatchPage(), openJobTicket: vi.fn(), markBatchDone: vi.fn() }));
vi.mock('../api/orders', () => ({ listShopTags: vi.fn(() => Promise.resolve({ tags: [] })), listPrinterOrders: vi.fn(() => Promise.resolve([])), updateOrder: vi.fn() }));
vi.mock('../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../lib/roles', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/roles')>()), isShadowReader: () => false, currentUserId: () => 'u-me' }));

const RECORDED = 'Recorded on 7 Dec, not sent.';

function pageFacts(s: Partial<BatchSummary>): BatchPageFacts {
  return { summary: { ...summary, ...s }, lines: [], job_ticket: null, sheet: null, lines_with_art: 0, docket_send_enabled: false, docket_host: null, audit: [] } as unknown as BatchPageFacts;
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

beforeEach(() => {
  reopenToPlacement.mockClear();
  getBatchPage.mockClear();
});

describe('the closed line', () => {
  it('reads the server sentence after "Takes no new lines:"', () => {
    expect(closedLine({ closed_to_placement: RECORDED })).toBe(`Takes no new lines: ${RECORDED}`);
  });
  it('is nothing for an open batch, a blank value, or an older backend', () => {
    expect(closedLine({ closed_to_placement: null })).toBeNull();
    expect(closedLine({ closed_to_placement: '  ' })).toBeNull();
    expect(closedLine({})).toBeNull();
  });
});

describe('Reopen to new lines', () => {
  it('is offered with a reason of three characters or more, calls the server, then reloads', async () => {
    const onReopened = vi.fn();
    render(<ClosedToPlacement canReopen batch={{ ...summary, closed_to_placement: RECORDED, reopen_offered: true }} onReopened={onReopened} />);
    expect(screen.getByTestId('closed-line')).toHaveTextContent(`Takes no new lines: ${RECORDED}`);
    await userEvent.click(screen.getByTestId('reopen-open'));
    await userEvent.type(screen.getByTestId('reopen-reason'), 'ab');
    expect(screen.getByTestId('reopen-confirm')).toBeDisabled();
    expect(screen.getByTestId('reopen-reason-hint')).toHaveTextContent('Add a reason (3 characters or more).');
    await userEvent.type(screen.getByTestId('reopen-reason'), 'c more cards');
    expect(screen.getByTestId('reopen-confirm')).toBeEnabled();
    await userEvent.click(screen.getByTestId('reopen-confirm'));
    expect(reopenToPlacement).toHaveBeenCalledWith('u-113', 'abc more cards');
    expect(await screen.findByTestId('reopen-result')).toHaveTextContent('Batch 113 takes new lines again: 2 lines placed.');
    expect(onReopened).toHaveBeenCalled();
  });

  it('a refusal reads the server sentence', async () => {
    reopenToPlacement.mockRejectedValueOnce(new Error('Batch 113 is in DocketManager as #86993; it cannot take new lines.'));
    render(<ClosedToPlacement canReopen batch={{ ...summary, closed_to_placement: RECORDED, reopen_offered: true }} onReopened={vi.fn()} />);
    await userEvent.click(screen.getByTestId('reopen-open'));
    await userEvent.type(screen.getByTestId('reopen-reason'), 'try again');
    await userEvent.click(screen.getByTestId('reopen-confirm'));
    expect(await screen.findByTestId('reopen-result')).toHaveTextContent('Batch 113 is in DocketManager as #86993; it cannot take new lines.');
  });

  it('is not offered when the server would refuse it, or to a reader; the line still shows', () => {
    const { unmount } = render(<ClosedToPlacement canReopen batch={{ ...summary, closed_to_placement: 'Marked done on 7 Dec.', reopen_offered: false }} onReopened={vi.fn()} />);
    expect(screen.getByTestId('closed-line')).toHaveTextContent('Takes no new lines: Marked done on 7 Dec.');
    expect(screen.queryByTestId('reopen-open')).toBeNull();
    unmount();
    render(<ClosedToPlacement canReopen batch={{ ...summary, closed_to_placement: RECORDED, reopen_offered: true }} readOnly onReopened={vi.fn()} />);
    expect(screen.getByTestId('closed-line')).toBeInTheDocument();
    expect(screen.queryByTestId('reopen-open')).toBeNull();
  });

  it('renders nothing for an open batch or an older backend', () => {
    const { container } = render(<ClosedToPlacement canReopen batch={summary} onReopened={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});

function signInAs(roles: string[]) {
  const b64 = (text: string) => btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  setSession({ access_token: `${b64('{"alg":"none"}')}.${b64(JSON.stringify({ roles }))}.sig`, token_type: 'bearer', expires_in: 900 });
}

describe('the batch page', () => {
  // S2 (Clayton 8 Dec 2026): Reopen is production:reopen's, so the page is
  // read signed in as the printer admin (setup only; confirmed by Fable).
  beforeEach(() => signInAs(['printer_admin']));
  afterEach(() => clearSession());

  it('shows the closed line and Reopen, and reloads after a reopen', async () => {
    facts = pageFacts({ closed_to_placement: 'Started at Prepress on 7 Dec.', reopen_offered: true });
    mountPage();
    expect(await screen.findByTestId('closed-line')).toHaveTextContent('Takes no new lines: Started at Prepress on 7 Dec.');
    await userEvent.click(screen.getByTestId('reopen-open'));
    await userEvent.type(screen.getByTestId('reopen-reason'), 'restarted on purpose');
    facts = pageFacts({ closed_to_placement: null, reopen_offered: false });
    await userEvent.click(screen.getByTestId('reopen-confirm'));
    await waitFor(() => expect(getBatchPage).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId('closed-line')).toBeNull();
    expect(screen.getByTestId('reopen-result')).toHaveTextContent('Batch 113 takes new lines again');
  });

  it('an open batch shows neither', async () => {
    facts = pageFacts({});
    mountPage();
    await screen.findByTestId('batch-facts');
    expect(screen.queryByTestId('closed-to-placement')).toBeNull();
  });
});

describe('the batch page for the order desk (S2, Clayton 8 Dec 2026)', () => {
  beforeEach(() => signInAs(['order_desk']));
  afterEach(() => clearSession());

  it('shows the closed line and no Reopen: production:reopen is the admin\'s', async () => {
    facts = pageFacts({ closed_to_placement: 'Started at Prepress on 7 Dec.', reopen_offered: true });
    mountPage();
    expect(await screen.findByTestId('closed-line')).toHaveTextContent('Takes no new lines: Started at Prepress on 7 Dec.');
    expect(screen.queryByTestId('reopen-open')).toBeNull();
    expect(screen.queryByTestId('reopen-form')).toBeNull();
  });
});
