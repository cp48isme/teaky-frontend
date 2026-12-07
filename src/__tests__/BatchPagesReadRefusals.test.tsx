import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BatchPage, { batchRefusals } from '../pages/production/BatchPage';
import { halfBatchOffered } from '../pages/production/BatchesPage';
import CancelledOrderLeftovers, { pushedLeftoverSentences, unsettledUnits } from '../components/orders/CancelledOrderLeftovers';
import { proofStatusWords } from '../lib/proofStatusCopy';
import type { BatchPage as BatchPageFacts } from '../types/batchPage';
import type { BatchSummary } from '../types/production';
import type { Order } from '../types/order';
import type { ReleaseUnit } from '../types/releaseUnit';

/** 7 Dec 2026, the frontend pair of backend #411 (the one cancel path): the
 * batch page shows no change the server refuses, in the server's sentence; a
 * push left unsettled on a cancelled order is settled with a reason (L11);
 * the cancelled order says which line stayed in a pushed batch; a withdrawn
 * proof reads in words; Half batch is not offered on a needs-a-person batch. */

const summary: BatchSummary = {
  unit_id: 'u-113', batch_number: 113, scan_code: 'TK-113', business_entities: [], tags: [], stock: 'BC 120#', channel: 'press_run', used: 2, capacity: 24, blanks: 22, half: false, full: false, orders: 1, lines: 1,
  channels: ['taylor'], oldest_line_ref: 'W7001', oldest_line_age_seconds: 3600, release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, marked_done_at: null, marked_done_by_id: null,
  fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1'],
} as unknown as BatchSummary;

let facts: BatchPageFacts;
const getBatchPage = vi.fn(() => Promise.resolve(facts));
vi.mock('../api/production', () => ({
  getBatchPage: () => getBatchPage(),
  openJobTicket: vi.fn(),
  markBatchDone: vi.fn(),
}));
vi.mock('../api/orders', () => ({ listShopTags: vi.fn(() => Promise.resolve({ tags: [] })), listPrinterOrders: vi.fn(() => Promise.resolve([])), updateOrder: vi.fn() }));
vi.mock('../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
const linkUnit = vi.fn((..._a: unknown[]) => Promise.resolve({}));
const unitNotFound = vi.fn((..._a: unknown[]) => Promise.resolve({}));
vi.mock('../api/releaseUnits', () => ({
  linkUnit: (...a: unknown[]) => linkUnit(...a),
  unitNotFound: (...a: unknown[]) => unitNotFound(...a),
  clearUnitHold: vi.fn(), releaseUnit: vi.fn(), cancelHeldUnits: vi.fn(), listHeldQueue: vi.fn(() => Promise.resolve([])), splitHoldOnce: vi.fn(),
}));
vi.mock('../lib/roles', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/roles')>()), isShadowReader: () => false, currentUserId: () => 'u-me' }));

function base(over: Partial<BatchPageFacts> = {}, s: Partial<BatchSummary> = {}): BatchPageFacts {
  return { summary: { ...summary, ...s }, lines: [], job_ticket: null, sheet: null, lines_with_art: 0, docket_send_enabled: false, docket_host: null, audit: [], ...over };
}

function mount() {
  return render(
    <MemoryRouter initialEntries={['/production/batches/u-113']}>
      <Routes>
        <Route path="/production/batches/:unitId" element={<BatchPage readOnly={false} />} />
      </Routes>
    </MemoryRouter>,
  );
}

const ALL_CANCELLED = 'Every order on batch 113 is cancelled; nothing on it can change.';
const ONE_CANCELLED = 'Batch 113 still carries the cancelled order W7001; it cannot be pushed out.';

beforeEach(() => {
  getBatchPage.mockClear();
  linkUnit.mockClear();
  unitNotFound.mockClear();
});

describe('the batch page reads what the server refuses', () => {
  it('every order cancelled: the sentence, and no Push out, Mark done, hold or short run', async () => {
    facts = base({ changes_refused: ALL_CANCELLED, push_refused: ONE_CANCELLED });
    mount();
    expect(await screen.findByTestId('changes-refused')).toHaveTextContent(ALL_CANCELLED);
    expect(screen.queryByTestId('push-out')).toBeNull();
    expect(screen.queryByTestId('mark-done')).toBeNull();
    expect(screen.queryByTestId('desk-hold-leads')).toBeNull();
    expect(screen.queryByTestId('propose-short-run')).toBeNull();
    expect(screen.queryByTestId('settle-on-cancelled')).toBeNull();
  });

  it('one order cancelled: Push out is replaced by the sentence; Mark done stays', async () => {
    facts = base({ changes_refused: null, push_refused: ONE_CANCELLED });
    mount();
    expect(await screen.findByTestId('push-refused')).toHaveTextContent(ONE_CANCELLED);
    expect(screen.queryByTestId('push-out')).toBeNull();
    expect(screen.queryByTestId('propose-short-run')).toBeNull();
    expect(screen.getByTestId('mark-done')).toBeInTheDocument();
  });

  it('nothing refused: Push out is offered as before', async () => {
    facts = base();
    mount();
    expect(await screen.findByTestId('push-out')).toBeInTheDocument();
    expect(screen.queryByTestId('push-refused')).toBeNull();
    expect(screen.queryByTestId('changes-refused')).toBeNull();
  });

  it('a needs-a-person batch whose orders are all cancelled is settled with a reason (L11)', async () => {
    facts = base({ changes_refused: ALL_CANCELLED }, { release_state: 'needs_human' } as Partial<BatchSummary>);
    mount();
    expect(await screen.findByTestId('settle-on-cancelled')).toHaveTextContent('The push of Batch 113 to DocketManager was not settled');
    const notThere = screen.getByTestId('settle-not-found');
    expect(notThere).toBeDisabled();
    expect(screen.getByTestId('settle-reason-hint')).toHaveTextContent('Add a reason (3 characters or more).');
    await userEvent.type(screen.getByTestId('settle-reason'), 'Checked Docket, no job');
    expect(notThere).toBeEnabled();
    await userEvent.click(notThere);
    await waitFor(() => expect(unitNotFound).toHaveBeenCalledWith('u-113', 'Checked Docket, no job'));
    expect(await screen.findByTestId('settle-result')).toHaveTextContent('Recorded: Batch 113 is not in DocketManager.');
  });

  it('batchRefusals: every change refused also refuses the push', () => {
    expect(batchRefusals({ changes_refused: ALL_CANCELLED, push_refused: null })).toEqual({ changes: ALL_CANCELLED, push: ALL_CANCELLED });
    expect(batchRefusals({ changes_refused: null, push_refused: ONE_CANCELLED })).toEqual({ changes: null, push: ONE_CANCELLED });
    expect(batchRefusals({})).toEqual({ changes: null, push: null });
  });
});

describe('Half batch (D4)', () => {
  it('is not offered on a batch that needs a person (the server takes it on a retryable one)', () => {
    expect(halfBatchOffered({ ...summary, release_state: null } as BatchSummary)).toBe(true);
    expect(halfBatchOffered({ ...summary, release_state: 'needs_human' } as BatchSummary)).toBe(false);
    expect(halfBatchOffered({ ...summary, release_state: 'retryable' } as BatchSummary)).toBe(true);
  });
});

function unit(over: Partial<ReleaseUnit>): ReleaseUnit {
  return {
    id: 'pu-1', organization_id: 'org', portal_id: null, source_order_id: null, kind: 'production', formation: 'gang', channel: 'press_run', ordinal: 113,
    partition_key: null, release_state: null, release_attempts: 0, released_at: null, released_by_id: null, frozen_at: null, reference: 'SS-113', references: [],
    subtotal: '0', freight: '0', tax: '0', total: '0', cancelled_at: null, cancel_reason: null, line_item_ids: ['l1'], holds: [], created_at: '', updated_at: '', ...over,
  } as ReleaseUnit;
}

function order(units: ReleaseUnit[]): Order {
  return { id: 'o1', status: 'cancelled', line_items: [{ id: 'l1' }, { id: 'l2' }], release_units: units } as unknown as Order;
}

describe('the cancelled order page', () => {
  it('says which line stayed in a batch already pushed out, with its Docket number', () => {
    const pushed = unit({ references: [{ system: 'docketmanager', kind: 'order_number', value: '87401' } as never] });
    expect(pushedLeftoverSentences(order([pushed]))).toEqual(['Its line is still in batch 113, already pushed out (Docket 87401).']);
    expect(pushedLeftoverSentences(order([unit({ line_item_ids: ['l1', 'l2'], release_state: 'released' })]))).toEqual(['2 of its lines are still in batch 113, already pushed out.']);
  });

  it('says nothing for a batch not pushed out, a cancelled job, or a job without its lines', () => {
    expect(pushedLeftoverSentences(order([unit({})]))).toEqual([]);
    expect(pushedLeftoverSentences(order([unit({ release_state: 'released', cancelled_at: '2026-12-07T10:00:00Z' })]))).toEqual([]);
    expect(pushedLeftoverSentences(order([unit({ release_state: 'released', line_item_ids: ['other'] })]))).toEqual([]);
  });

  it('offers the settle step for its job left needing a person, and links the number with the reason', async () => {
    const stuck = unit({ id: 'pu-9', formation: 'single', reference: 'J-9', release_state: 'needs_human' });
    expect(unsettledUnits(order([stuck])).map((u) => u.id)).toEqual(['pu-9']);
    const onChanged = vi.fn();
    render(
      <MemoryRouter>
        <CancelledOrderLeftovers order={order([stuck])} onChanged={onChanged} />
      </MemoryRouter>,
    );
    const link = screen.getByTestId('settle-link');
    await userEvent.type(screen.getByTestId('settle-number'), '87402');
    expect(link).toBeDisabled();
    await userEvent.type(screen.getByTestId('settle-reason'), 'Found it in Docket');
    await userEvent.click(link);
    await waitFor(() => expect(linkUnit).toHaveBeenCalledWith('pu-9', '87402', 'Found it in Docket'));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(screen.getByTestId('settle-result')).toHaveTextContent('Recorded: job J-9 is in DocketManager as 87402.');
  });
});

describe('a withdrawn proof', () => {
  it('reads in words', () => {
    expect(proofStatusWords('withdrawn')).toBe('Withdrawn — the order was cancelled');
    expect(proofStatusWords('pending')).toBe('pending');
  });
});

describe('a line placed on a note (W12, backend #430)', () => {
  it('the batch page names it in the server\'s sentence', async () => {
    facts = base({
      note_placed: [
        { line_item_id: 'l1', order_number: 'W7001', reason: 'ship_to_incomplete', what: 'ship-to address incomplete', note: 'Confirmed by phone', cleared_by: 'CP', cleared_at: '2026-12-07T18:00:00Z', no_art_file: false, sentence: 'Placed on a note: ship-to address incomplete (W7001) — cleared by CP: Confirmed by phone' },
      ],
    });
    mount();
    expect(await screen.findByTestId('note-placed')).toHaveTextContent('Placed on a note: ship-to address incomplete (W7001) — cleared by CP: Confirmed by phone');
  });
});
