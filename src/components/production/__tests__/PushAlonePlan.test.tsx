import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProposalsPanel from '../ProposalsPanel';
import { planBatchWords } from '../../../lib/proposalsCopy';

// The server's sentence (approval_blocked_because), as the read returns it.
// Clayton's words (11 Dec 2026, 15:32), sent by the server.
const PROPOSED_BEFORE_PLANS = 'This proposal was made before Push alone showed a plan. Propose it again to see the plan. Nothing was pushed.';
import type { ActionProposal, PushAlonePlan } from '../../../types/proposals';

/** Push alone, PR 2 (Clayton, 8 Dec 2026, option 2): the plan the proposal
 * stored — one batch per shipment, its lines, packs, stock when the lines
 * agree, the number as "the next free number" — is on the card when it is
 * proposed and when a person approves it; approval re-checks it on the
 * server. */

const plan: PushAlonePlan = {
  order_id: 'o1',
  order_number: 'W7001234',
  batches: [
    { shipment_unit_id: 's1', shipment_reference: 'W7001234-1', lines: [{ line_item_id: 'l1', product_name: 'Business Cards', quantity: 1 }], packs: 1, stock: '80#' },
    {
      shipment_unit_id: 's2',
      shipment_reference: 'W7001234-2',
      lines: [
        { line_item_id: 'l2', product_name: 'Parking Passes', quantity: 1000 },
        { line_item_id: 'l3', product_name: 'Door Hangers', quantity: 500 },
      ],
      packs: 1500,
      stock: null,
    },
  ],
};

const proposal = (over: Partial<ActionProposal['facts']> = {}, blocked: string | null = null): ActionProposal => ({
  id: 'p1', organization_id: 'org', kind: 'push_alone', target_kind: 'order', target_id: 'o1', reason: 'customer needs it Friday', category: 'rush', note: '',
  facts: {
    captured_at: '2026-12-08T01:00:00Z', target_kind: 'order', target_id: 'o1', reference: 'W7001234', channel: 'hotel_portal', customer: 'Sprouts', portal_id: null, business_entity_id: null,
    order_status: 'submitted', lines: 3, cards: 1600, units: [], stock: '', slots_used: null, capacity: null, half: false, open_holds: [], push_alone_plan: plan, push_alone_refusal: null, ...over,
  },
  status: 'proposed', proposed_by: 'u-dana', proposed_at: '2026-12-08T01:00:00Z', decided_by: null, decided_at: null, decision_note: '', result: null, failure: '', decision_context_id: null, approval_blocked_because: blocked,
});

const listProposals = vi.fn(() => Promise.resolve([proposal()]));
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const approveProposal = vi.fn((_id: string, _note: string) => Promise.resolve({ ...proposal(), status: 'approved' }));
vi.mock('../../../api/proposals', () => ({
  listProposals: () => listProposals(),
  proposeAction: vi.fn(),
  approveProposal: (...a: unknown[]) => approveProposal(...(a as [string, string])),
  declineProposal: vi.fn(),
}));
vi.mock('../../../api/team', () => ({ listMembers: () => Promise.resolve([]) }));
vi.mock('../../../lib/roles', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../lib/roles')>()), currentUserId: () => 'u-me' }));

beforeEach(() => {
  listProposals.mockReset();
  approveProposal.mockReset();
});

describe("Push alone's plan on a proposal", () => {
  it('lists one row per batch, the batch number never promised', () => {
    expect(planBatchWords(plan)).toEqual([
      { label: 'Batch 1 of 2', value: 'Shipment W7001234-1 · Business Cards × 1 · 1 pack · 80# · batch number: the next free one' },
      { label: 'Batch 2 of 2', value: 'Shipment W7001234-2 · Parking Passes × 1000; Door Hangers × 500 · 1500 packs · batch number: the next free one' },
    ]);
  });

  it('is on the card before Approve, and Approve sends the decision', async () => {
    render(
      <MemoryRouter>
        <ProposalsPanel targets={[{ target_kind: 'order', target_id: 'o1', label: 'Order W7001234' }]} />
      </MemoryRouter>,
    );
    const card = await screen.findByTestId('proposal-push_alone');
    const shown = within(card).getByTestId('push-alone-plan');
    expect(within(shown).getAllByTestId('push-alone-plan-batch').map((b) => b.textContent)).toEqual([
      'Batch 1 of 2Shipment W7001234-1 · Business Cards × 1 · 1 pack · 80# · batch number: the next free one',
      'Batch 2 of 2Shipment W7001234-2 · Parking Passes × 1000; Door Hangers × 500 · 1500 packs · batch number: the next free one',
    ]);
    await userEvent.click(within(card).getByTestId('approve'));
    expect(approveProposal).toHaveBeenCalledWith('p1', '');
  });

  it("a refused plan's Plan row carries the sentence beside it, and Approve cannot be pressed", async () => {
    const refusal = 'Order W7001234 has nothing in the pool to push alone. Nothing was pushed.';
    listProposals.mockResolvedValueOnce([proposal({ push_alone_plan: null, push_alone_refusal: refusal }, refusal)]);
    render(
      <MemoryRouter>
        <ProposalsPanel targets={[{ target_kind: 'order', target_id: 'o1', label: 'Order W7001234' }]} />
      </MemoryRouter>,
    );
    const card = await screen.findByTestId('proposal-push_alone');
    expect(within(card).getByTestId('push-alone-plan')).toHaveTextContent(`Plan ${refusal}`);
    expect(within(card).getByTestId('approve')).toBeDisabled();
    await userEvent.click(within(card).getByTestId('approve'));
    expect(approveProposal).not.toHaveBeenCalled();
  });

  it('a proposal made before plans were stored says so', async () => {
    listProposals.mockResolvedValueOnce([proposal({ push_alone_plan: undefined, push_alone_refusal: undefined }, PROPOSED_BEFORE_PLANS)]);
    render(
      <MemoryRouter>
        <ProposalsPanel targets={[{ target_kind: 'order', target_id: 'o1', label: 'Order W7001234' }]} />
      </MemoryRouter>,
    );
    const card = await screen.findByTestId('proposal-push_alone');
    expect(within(card).getByTestId('push-alone-plan-refusal')).toHaveTextContent(PROPOSED_BEFORE_PLANS);
    expect(within(card).getByTestId('approve')).toBeDisabled();
  });
});
