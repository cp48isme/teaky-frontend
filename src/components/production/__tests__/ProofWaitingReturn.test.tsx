import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProofWaitingReturn, { proofReturnedText } from '../ProofWaitingReturn';
import { ApiError } from '../../../api/client';
import type { BatchPageLine } from '../../../types/batchPage';

/** Backend #472 (Phase 1 of the proof fix; Fable): a proof-waiting line's way
 * through is "Return the line to the pool". The batch page offers it where
 * the server says so, takes a reason, calls the server, and reloads. */

const returnLineToPool = vi.fn((..._a: unknown[]) =>
  Promise.resolve({
    unit_id: 'u-7', batch_number: 7, line_item_id: 'l1', order_number: 'ORD-1', reason: 'waiting on the buyer',
    returned_at: '2026-12-11T15:00:00Z', holds_opened: [], lines_returned: ['l1'], lines_placed: 0, batch_closed: false,
  }),
);
vi.mock('../../../api/production', () => ({ returnLineToPool: (...a: unknown[]) => returnLineToPool(...a) }));

const line = (extra: Partial<BatchPageLine>): BatchPageLine => ({
  line_item_id: 'l1', order_id: 'o1', order_ref: 'W700001', customer: '', product: 'Business card', quantity: 1, pack_size: 500, cards: 500,
  lane: 'press_run', art_files: 1, ...extra,
});

beforeEach(() => {
  returnLineToPool.mockClear();
});

describe('Return to the pool for a line waiting for its proof', () => {
  it('is offered where the server says so, takes a reason, calls the server, then reloads', async () => {
    const onReturned = vi.fn();
    render(<ProofWaitingReturn line={line({ proof_waiting: 'pending', return_to_pool_offered: true })} unitId="u-7" readOnly={false} onReturned={onReturned} />);
    expect(screen.getByTestId('proof-waiting-note')).toHaveTextContent('Waiting for the buyer to approve its proof.');
    await userEvent.click(screen.getByTestId('proof-return-open'));
    await userEvent.type(screen.getByTestId('proof-return-reason'), 'no');
    expect(screen.getByTestId('proof-return-confirm')).toBeDisabled();
    await userEvent.type(screen.getByTestId('proof-return-reason'), 't yet');
    await userEvent.click(screen.getByTestId('proof-return-confirm'));
    expect(returnLineToPool).toHaveBeenCalledWith('u-7', 'l1', 'not yet');
    expect(await screen.findByTestId('proof-return-result')).toHaveTextContent(
      "ORD-1's line is back in the pool from batch 7, held until its proof is approved.",
    );
    await waitFor(() => expect(onReturned).toHaveBeenCalledTimes(1));
  });

  it('is not offered when the server says no, to a read-only sign-in, or for a line not waiting', () => {
    const { rerender } = render(<ProofWaitingReturn line={line({ proof_waiting: 'pending', return_to_pool_offered: false })} unitId="u-7" readOnly={false} onReturned={vi.fn()} />);
    expect(screen.getByTestId('proof-waiting-note')).toBeInTheDocument();
    expect(screen.queryByTestId('proof-return-open')).toBeNull();
    rerender(<ProofWaitingReturn line={line({ proof_waiting: 'pending', return_to_pool_offered: true })} unitId="u-7" readOnly onReturned={vi.fn()} />);
    expect(screen.queryByTestId('proof-return-open')).toBeNull();
    rerender(<ProofWaitingReturn line={line({})} unitId="u-7" readOnly={false} onReturned={vi.fn()} />);
    expect(screen.queryByTestId('proof-waiting')).toBeNull();
  });

  it("shows the server's refusal in its own words", async () => {
    returnLineToPool.mockImplementationOnce(() => Promise.reject(new ApiError(409, 'Batch 7 takes no changes to its lines now.')));
    const onReturned = vi.fn();
    render(<ProofWaitingReturn line={line({ proof_waiting: 'pending', return_to_pool_offered: true })} unitId="u-7" readOnly={false} onReturned={onReturned} />);
    await userEvent.click(screen.getByTestId('proof-return-open'));
    await userEvent.type(screen.getByTestId('proof-return-reason'), 'waiting on the buyer');
    await userEvent.click(screen.getByTestId('proof-return-confirm'));
    expect(await screen.findByTestId('proof-return-result')).toHaveTextContent('Batch 7 takes no changes to its lines now.');
    expect(onReturned).not.toHaveBeenCalled();
  });

  it("names the state the server sends: waiting for the buyer, or a rejected proof", () => {
    const { rerender } = render(<ProofWaitingReturn line={line({ proof_waiting: 'pending', return_to_pool_offered: true })} unitId="u-7" readOnly={false} onReturned={vi.fn()} />);
    expect(screen.getByTestId('proof-waiting-note')).toHaveTextContent('Waiting for the buyer to approve its proof.');
    rerender(<ProofWaitingReturn line={line({ proof_waiting: 'rejected', return_to_pool_offered: true })} unitId="u-7" readOnly={false} onReturned={vi.fn()} />);
    // CANDIDATE wording, waiting for Clayton's word.
    expect(screen.getByTestId('proof-waiting-note')).toHaveTextContent('The buyer rejected its proof. Send a new one.');
  });
});

describe('proofReturnedText', () => {
  it('names the order-mates that went back with it', () => {
    expect(
      proofReturnedText({
        unit_id: 'u-7', batch_number: 7, line_item_id: 'l1', order_number: 'ORD-1', reason: 'r', returned_at: '2026-12-11T15:00:00Z',
        holds_opened: [], lines_returned: ['l1', 'l2'], lines_placed: 0, batch_closed: false,
      }),
    ).toBe("ORD-1's line is back in the pool from batch 7, held until its proof is approved. 1 more line of its order went back with it.");
  });
});
