import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import NotePlacedLines, { returnedText } from '../NotePlacedLines';
import { ApiError } from '../../../api/client';
import type { NotePlacedLine } from '../../../types/production';

/** Clayton, 8 Dec 2026 (list item 4 (a)): "refuse, with an undo that returns
 * the line to the pool with a reason". The control is offered only where the
 * server says so (`return_to_pool_offered`), only on a screen that can act on
 * it, never to a read-only sign-in; it takes a reason, calls the server, says
 * what happened in the server's facts, and the screen reads itself again. */

const returnLineToPool = vi.fn((..._a: unknown[]) =>
  Promise.resolve({
    unit_id: 'u-7', batch_number: 7, line_item_id: 'l1', order_number: 'W7001', reason: 'no art this week',
    returned_at: '2026-12-08T15:00:00Z', holds_opened: ['art_missing'], lines_returned: ['l1', 'l2'], lines_placed: 0,
  }),
);
vi.mock('../../../api/production', () => ({ returnLineToPool: (...a: unknown[]) => returnLineToPool(...a) }));
vi.mock('../../../lib/roles', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../lib/roles')>()), isShadowReader: () => false }));

const row = (offered: boolean | undefined): NotePlacedLine => ({
  line_item_id: 'l1', order_number: 'W7001', reason: 'art_missing', what: 'no art file yet', note: 'Art is on the shared drive', cleared_by: 'CP',
  cleared_at: '2026-12-07T18:00:00Z', no_art_file: true, sentence: 'Placed on a note: no art file yet (W7001) — cleared by CP: Art is on the shared drive',
  ...(offered === undefined ? {} : { return_to_pool_offered: offered }),
});

beforeEach(() => {
  returnLineToPool.mockClear();
});

describe('Return to the pool', () => {
  it('is offered where the server says so, takes a reason of three characters or more, calls the server, then reloads', async () => {
    const onReturned = vi.fn();
    render(<NotePlacedLines rows={[row(true)]} unitId="u-7" onReturned={onReturned} />);
    await userEvent.click(screen.getByTestId('return-to-pool-open'));
    await userEvent.type(screen.getByTestId('return-to-pool-reason'), 'no');
    expect(screen.getByTestId('return-to-pool-confirm')).toBeDisabled();
    expect(screen.getByTestId('return-to-pool-reason-hint')).toHaveTextContent('Add a reason (3 characters or more).');
    await userEvent.type(screen.getByTestId('return-to-pool-reason'), ' art this week');
    await userEvent.click(screen.getByTestId('return-to-pool-confirm'));
    expect(returnLineToPool).toHaveBeenCalledWith('u-7', 'l1', 'no art this week');
    expect(await screen.findByTestId('return-to-pool-result')).toHaveTextContent(
      "W7001's line is back in the pool from batch 7, held again until its art or ship-to is supplied. 1 more line of its order went back with it.",
    );
    await waitFor(() => expect(onReturned).toHaveBeenCalledTimes(1));
  });

  it('is not offered when the server says no, or sends nothing (an older backend)', () => {
    const { rerender } = render(<NotePlacedLines rows={[row(false)]} unitId="u-7" onReturned={vi.fn()} />);
    expect(screen.getByTestId('note-placed')).toBeInTheDocument();
    expect(screen.queryByTestId('return-to-pool-open')).toBeNull();
    rerender(<NotePlacedLines rows={[row(undefined)]} unitId="u-7" onReturned={vi.fn()} />);
    expect(screen.queryByTestId('return-to-pool-open')).toBeNull();
  });

  it('is never shown to a read-only sign-in, nor on a screen that cannot act (the station card)', () => {
    const { rerender } = render(<NotePlacedLines rows={[row(true)]} unitId="u-7" readOnly onReturned={vi.fn()} />);
    expect(screen.queryByTestId('return-to-pool-open')).toBeNull();
    rerender(<NotePlacedLines rows={[row(true)]} tone="dark" />);
    expect(screen.getByTestId('note-placed')).toBeInTheDocument();
    expect(screen.queryByTestId('return-to-pool-open')).toBeNull();
  });

  it("shows the server's refusal in its own words", async () => {
    returnLineToPool.mockImplementationOnce(() =>
      Promise.reject(new ApiError(409, 'Batch 7 takes no changes to its lines now (Recorded on 8 Dec, not sent.) Reopen it to placement first, with a reason, then return the line.')),
    );
    const onReturned = vi.fn();
    render(<NotePlacedLines rows={[row(true)]} unitId="u-7" onReturned={onReturned} />);
    await userEvent.click(screen.getByTestId('return-to-pool-open'));
    await userEvent.type(screen.getByTestId('return-to-pool-reason'), 'no art this week');
    await userEvent.click(screen.getByTestId('return-to-pool-confirm'));
    expect(await screen.findByTestId('return-to-pool-result')).toHaveTextContent('Reopen it to placement first, with a reason, then return the line.');
    expect(onReturned).not.toHaveBeenCalled();
  });
});

describe('returnedText', () => {
  it('names no order-mates when the line went back alone', () => {
    expect(
      returnedText({
        unit_id: 'u-7', batch_number: 7, line_item_id: 'l1', order_number: 'W7001', reason: 'r', returned_at: '2026-12-08T15:00:00Z',
        holds_opened: ['art_missing'], lines_returned: ['l1'], lines_placed: 0,
      }),
    ).toBe("W7001's line is back in the pool from batch 7, held again until its art or ship-to is supplied.");
  });
});
