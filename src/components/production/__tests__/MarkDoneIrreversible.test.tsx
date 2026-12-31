import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MarkDoneDialog from '../MarkDoneDialog';
import ProposalsPanel from '../ProposalsPanel';
import type { ActionProposal } from '../../../types/proposals';
import type { BatchSummary } from '../../../types/production';
import { serverOpen } from '../../../__tests__/fixtures/batchState';

/** Guardian 16 Dec 2026 (09:33 A): every confirm step that marks a batch done
 * says it cannot be undone, before the person presses Yes. */

const SENTENCE = "This can't be undone: it skips the batch's remaining steps and closes it.";
const ORDER_SENTENCE = "This can't be undone: it skips the order's remaining steps and closes it.";

const markBatchDone = vi.fn();
vi.mock('../../../api/production', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/production')>()),
  markBatchDone: (...args: unknown[]) => markBatchDone(...args),
}));

const facts = (over: Partial<ActionProposal['facts']> = {}): ActionProposal['facts'] => ({
  captured_at: '2026-11-18T01:00:00Z', target_kind: 'release_unit', target_id: 'u1', reference: 'Batch 141', channel: 'taylor', customer: 'Sprouts', portal_id: null, business_entity_id: null,
  order_status: 'submitted', lines: 2, cards: 500, units: [{ unit_id: 'u1', reference: 'Batch 141', kind: 'production', formation: 'gang', release_state: null, pushed_out: false, docket_number: null, cancelled: false }],
  stock: '80#', slots_used: 12, capacity: 24, half: false, open_holds: [], ...over,
});
const proposal: ActionProposal = {
  id: 'p2', organization_id: 'org', kind: 'mark_done', target_kind: 'release_unit', target_id: 'u1', reason: 'finished by hand on the old press', category: null, note: '',
  facts: facts(), status: 'proposed', proposed_by: 'u-dana', proposed_at: '2026-11-18T01:00:00Z', decided_by: null, decided_at: null, decision_note: '', result: null, failure: '', decision_context_id: null,
};
const approveProposal = vi.fn();
const listProposals = vi.fn(() => Promise.resolve([proposal]));
vi.mock('../../../api/proposals', () => ({
  listProposals: () => listProposals(),
  proposeAction: vi.fn(),
  approveProposal: (...a: unknown[]) => approveProposal(...a),
  declineProposal: vi.fn(),
}));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../lib/roles', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../lib/roles')>()), currentUserId: () => 'u-me' }));

function batch(): BatchSummary {
  return {
    ...serverOpen(9, 24),
    unit_id: 'u-143', batch_number: 143, stock: '16 C2S', channel: 'press_run', used: 9, capacity: 24, blanks: 15, full: false, orders: 2, lines: 2, channels: ['press_run'],
    oldest_line_ref: 'W621723', oldest_line_age_seconds: 7 * 86400, release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false,
    fill_candidates: [], fillable_slots: 0, line_item_ids: [],
  };
}

beforeEach(() => {
  markBatchDone.mockReset();
  approveProposal.mockReset();
  listProposals.mockReset();
  listProposals.mockImplementation(() => Promise.resolve([proposal]));
});

describe("Mark done says it can't be undone before the person confirms", () => {
  it('the batch dialog (batch page and Batches card): the sentence is on the confirm step, beside Yes and Not now, before anything is called', async () => {
    render(<MarkDoneDialog batch={batch()} onApplied={vi.fn()} onRefused={vi.fn()} onCancel={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: 'Mark Batch 143 done' });
    expect(within(dialog).queryByText(SENTENCE)).toBeNull();
    await userEvent.type(within(dialog).getByLabelText('Reason'), 'finished by hand');
    await userEvent.click(within(dialog).getByTestId('mark-done-next'));
    expect(within(dialog).getByTestId('mark-done-irreversible')).toHaveTextContent(SENTENCE);
    expect(within(dialog).getByText(SENTENCE)).toBeVisible();
    expect(within(dialog).getByRole('button', { name: 'Yes, mark Batch 143 done' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Not now' })).toBeInTheDocument();
    expect(markBatchDone).not.toHaveBeenCalled();
  });

  it("approving a batch's mark-done proposal: the confirm modal carries the sentence before Yes is pressed", async () => {
    render(
      <MemoryRouter>
        <ProposalsPanel targets={[{ target_kind: 'release_unit', target_id: 'u1', label: 'Batch 141' }]} />
      </MemoryRouter>,
    );
    const card = await screen.findByTestId('proposal-mark_done');
    await userEvent.click(within(card).getByTestId('approve-first'));
    const dialog = screen.getByRole('dialog', { name: 'Mark Batch 141 done?' });
    expect(within(dialog).getByTestId('mark-done-irreversible')).toHaveTextContent(SENTENCE);
    expect(within(dialog).getByText(SENTENCE)).toBeVisible();
    expect(within(dialog).getByRole('button', { name: /Yes, mark Batch 141 done/ })).toBeInTheDocument();
    expect(within(dialog).getByTestId('approve-cancel')).toHaveTextContent('Not now');
    expect(approveProposal).not.toHaveBeenCalled();
  });

  it("approving an order's mark-done proposal: the confirm modal carries the order version before Yes is pressed (Guardian 09:48)", async () => {
    const orderProposal: ActionProposal = {
      ...proposal, id: 'p3', target_kind: 'order', target_id: 'o1',
      facts: facts({ target_kind: 'order', target_id: 'o1', reference: 'W7001234' }),
    };
    listProposals.mockImplementation(() => Promise.resolve([orderProposal]));
    render(
      <MemoryRouter>
        <ProposalsPanel targets={[{ target_kind: 'order', target_id: 'o1', label: 'Order W7001234' }]} />
      </MemoryRouter>,
    );
    const card = await screen.findByTestId('proposal-mark_done');
    await userEvent.click(within(card).getByTestId('approve-first'));
    const dialog = screen.getByRole('dialog', { name: /^Mark .* done\?$/ });
    expect(within(dialog).getByTestId('mark-done-irreversible')).toHaveTextContent(ORDER_SENTENCE);
    expect(within(dialog).getByText(ORDER_SENTENCE)).toBeVisible();
    expect(within(dialog).queryByText(SENTENCE)).toBeNull();
    expect(within(dialog).getByTestId('approve-cancel')).toHaveTextContent('Not now');
    expect(approveProposal).not.toHaveBeenCalled();
  });
});
