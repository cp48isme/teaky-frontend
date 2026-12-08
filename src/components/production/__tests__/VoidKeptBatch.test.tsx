import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import ProposalsPanel from '../ProposalsPanel';
import { factsText } from '../../../lib/proposalsCopy';
import type { ActionProposal } from '../../../types/proposals';

/** Fable on #434: a void approved from a proposal that left the line on a
 * closed batch says so in the answer, in the same sentence as the cancelled
 * order's page: "Batch N keeps this line: <why>. Reopen the batch with a
 * reason to take it out." */

const voidProposal: ActionProposal = {
  id: 'p9', organization_id: 'org', kind: 'void_order', target_kind: 'order', target_id: 'o1', reason: 'customer cancelled by phone', category: null, note: '',
  facts: {
    captured_at: '2026-12-07T01:00:00Z', target_kind: 'order', target_id: 'o1', reference: 'W7001234', channel: 'taylor', customer: 'Sprouts', portal_id: null, business_entity_id: null,
    order_status: 'submitted', lines: 1, cards: 250, units: [], stock: '80#', slots_used: 12, capacity: 24, half: false, open_holds: [],
  },
  status: 'proposed', proposed_by: 'u-dana', proposed_at: '2026-12-07T01:00:00Z', decided_by: null, decided_at: null, decision_note: '', result: null, failure: '', decision_context_id: null,
};

const approveProposal = vi.fn();
vi.mock('../../../api/proposals', () => ({
  listProposals: () => Promise.resolve([voidProposal]),
  proposeAction: vi.fn(),
  approveProposal: (...a: unknown[]) => approveProposal(...a),
  declineProposal: vi.fn(),
}));
vi.mock('../../../api/team', () => ({ listMembers: () => Promise.resolve([]) }));
vi.mock('../../../lib/roles', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../lib/roles')>()), currentUserId: () => 'u-me' }));

function mount() {
  return render(
    <MemoryRouter>
      <ProposalsPanel targets={[{ target_kind: 'order', target_id: 'o1', label: 'Order W7001234' }]} />
    </MemoryRouter>,
  );
}

describe('a void approved from a proposal', () => {
  it('names each closed batch that kept the line, and why', async () => {
    approveProposal.mockResolvedValueOnce({
      ...voidProposal,
      status: 'approved',
      result: {
        order_id: 'o1', reason: 'customer cancelled by phone', voided_at: '2026-12-07T02:00:00Z', lines: 1,
        left_batches: [],
        recorded_against_pushed: [{ unit_id: 'u14', batch_number: 14, lines_left: 1, pushed_out: true, why: 'started at Press' }],
        holds_closed: 0, proofs_withdrawn: 0, units_cancelled: [],
      },
    });
    mount();
    const card = await screen.findByTestId('proposal-void_order');
    await userEvent.click(within(card).getByTestId('approve'));
    expect(await screen.findByTestId('void-kept-batch')).toHaveTextContent(
      'Batch 14 keeps this line: started at Press. Reopen the batch with a reason to take it out.',
    );
  });

  it("a void proposal's facts say why a unit is past push-out (backend #434, A)", () => {
    const rows = factsText({
      ...voidProposal,
      facts: {
        ...voidProposal.facts,
        units: [{ unit_id: 'u14', reference: 'Batch 14', kind: 'production', formation: 'gang', release_state: null, pushed_out: true, why: 'recorded 26 Nov, not sent', docket_number: null, cancelled: false }],
      },
    });
    const units = rows.find((r) => r.label === 'Units');
    expect(units?.value).toContain('(past push-out: recorded 26 Nov, not sent)');
  });

  it('says nothing more when no batch kept the line', async () => {
    approveProposal.mockResolvedValueOnce({
      ...voidProposal,
      status: 'approved',
      result: { order_id: 'o1', left_batches: [{ unit_id: 'u12', batch_number: 12, lines_left: 1, pushed_out: false }], recorded_against_pushed: [] },
    });
    mount();
    const card = await screen.findByTestId('proposal-void_order');
    await userEvent.click(within(card).getByTestId('approve'));
    expect(await screen.findByText(/approved and applied/)).toBeInTheDocument();
    expect(screen.queryByTestId('void-kept-batch')).toBeNull();
  });
});
