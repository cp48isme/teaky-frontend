import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import NotePlacedLines, { goesWithItText, returnedText } from '../NotePlacedLines';
import type { NotePlacedLine, ReturnToPoolResult } from '../../../types/production';

/** Fable on backend #430 / fe #200:
 * (a) the confirm says, before the click, what goes back with the line (an
 *     order is placed whole) and when the return empties the batch, from the
 *     server's row;
 * (d) the result names the hold that actually reopened, from holds_opened. */

vi.mock('../../../api/production', () => ({ returnLineToPool: vi.fn() }));
vi.mock('../../../lib/roles', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../lib/roles')>()), isShadowReader: () => false }));

const row = (extra: Partial<NotePlacedLine>): NotePlacedLine => ({
  line_item_id: 'l1', order_number: 'W7001', reason: 'art_missing', what: 'no art file yet', note: null, cleared_by: 'CP',
  cleared_at: '2026-12-07T18:00:00Z', no_art_file: true, sentence: 'Placed on a note: no art file yet (W7001) — cleared by CP.',
  return_to_pool_offered: true, ...extra,
});

const result = (extra: Partial<ReturnToPoolResult>): ReturnToPoolResult => ({
  batch_closed: false,
  unit_id: 'u-7', batch_number: 7, line_item_id: 'l1', order_number: 'W7001', reason: 'r', returned_at: '2026-12-08T15:00:00Z',
  holds_opened: ['art_missing'], lines_returned: ['l1'], lines_placed: 0, ...extra,
}) as ReturnToPoolResult;

describe('what goes back with the line, said before the click', () => {
  it('names the order-mates and the emptied batch in the confirm', async () => {
    render(<NotePlacedLines rows={[row({ other_order_lines_on_batch: 2, return_empties_batch: true })]} unitId="u-7" batchNumber={7} onReturned={vi.fn()} />);
    expect(screen.queryByTestId('return-to-pool-goes-with-it')).toBeNull();
    await userEvent.click(screen.getByTestId('return-to-pool-open'));
    expect(screen.getByTestId('return-to-pool-goes-with-it')).toHaveTextContent('2 more lines of this order go back with it. This empties batch 7; it is closed unless a line waiting in the pool is placed on it.');
  });

  it('says nothing more when the line goes back alone and the batch keeps other lines', async () => {
    render(<NotePlacedLines rows={[row({ other_order_lines_on_batch: 0, return_empties_batch: false })]} unitId="u-7" batchNumber={7} onReturned={vi.fn()} />);
    await userEvent.click(screen.getByTestId('return-to-pool-open'));
    expect(screen.getByTestId('return-to-pool-form')).toBeInTheDocument();
    expect(screen.queryByTestId('return-to-pool-goes-with-it')).toBeNull();
  });

  it('reads each fact on its own, and says nothing for an older backend', () => {
    expect(goesWithItText(row({ other_order_lines_on_batch: 1, return_empties_batch: false }), 7)).toBe('1 more line of this order goes back with it.');
    expect(goesWithItText(row({ other_order_lines_on_batch: 0, return_empties_batch: true }), 12)).toBe('This empties batch 12; it is closed unless a line waiting in the pool is placed on it.');
    expect(goesWithItText(row({}), 7)).toBe('');
  });

  it('says when lines of other orders are waiting to be placed and may move', async () => {
    expect(goesWithItText(row({ other_orders_waiting_in_pool: 1 }), 7)).toBe(
      'Lines of 1 other order are waiting to be placed and may move when the placer runs.',
    );
    expect(goesWithItText(row({ other_orders_waiting_in_pool: 0 }), 7)).toBe('');
    render(
      <NotePlacedLines
        rows={[row({ other_order_lines_on_batch: 1, return_empties_batch: false, other_orders_waiting_in_pool: 2 })]}
        unitId="u-7"
        batchNumber={7}
        onReturned={vi.fn()}
      />,
    );
    await userEvent.click(screen.getByTestId('return-to-pool-open'));
    expect(screen.getByTestId('return-to-pool-goes-with-it')).toHaveTextContent(
      '1 more line of this order goes back with it. Lines of 2 other orders are waiting to be placed and may move when the placer runs.',
    );
  });
});

describe('the result names the hold that reopened', () => {
  it('art', () => {
    expect(returnedText(result({ holds_opened: ['art_missing'] }))).toBe("W7001's line is back in the pool from batch 7, held again: no art file yet.");
  });

  it('ship-to, with the order-mates that went back', () => {
    expect(returnedText(result({ holds_opened: ['ship_to_incomplete'], lines_returned: ['l1', 'l2'] }))).toBe(
      "W7001's line is back in the pool from batch 7, held again: ship-to address incomplete. 1 more line of its order went back with it.",
    );
  });

  it('both, when both reopened', () => {
    expect(returnedText(result({ holds_opened: ['art_missing', 'ship_to_incomplete'] }))).toBe(
      "W7001's line is back in the pool from batch 7, held again: no art file yet; ship-to address incomplete.",
    );
  });
});
