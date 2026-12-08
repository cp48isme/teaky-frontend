import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import NotePlacedLines, { goesWithItText, returnedText } from '../NotePlacedLines';
import type { NotePlacedLine, ReturnToPoolResult } from '../../../types/production';

/** Fable, 8 Dec 2026 (tier 2; backend #430): a return that empties its batch
 * closes (retires) it. The confirm says so before the click, and the result
 * says so when the server answers batch_closed. */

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
  holds_opened: ['art_missing'], lines_returned: ['l1', 'l2'], lines_placed: 0, ...extra,
}) as ReturnToPoolResult;

describe('a return that empties its batch closes it', () => {
  it('a refilled batch: the result says nothing of closing', () => {
    // Fable, 8 Dec 2026: the placer put a waiting line on the batch, so the
    // server answers batch_closed false and the batch stays open.
    const text = returnedText(result({ batch_closed: false, lines_placed: 1 }));
    expect(text).not.toContain('was closed');
    expect(text).not.toContain('is now empty');
  });

  it('says it without a batch number too', () => {
    expect(goesWithItText(row({ return_empties_batch: true }), null)).toBe(
      'This empties the batch; it is closed unless a line waiting in the pool is placed on it.',
    );
  });

  it('says before the click that the batch is closed unless a line waiting in the pool is placed on it', async () => {
    render(<NotePlacedLines rows={[row({ other_order_lines_on_batch: 1, return_empties_batch: true })]} unitId="u-7" batchNumber={7} onReturned={vi.fn()} />);
    await userEvent.click(screen.getByTestId('return-to-pool-open'));
    expect(screen.getByTestId('return-to-pool-goes-with-it')).toHaveTextContent(
      '1 more line of this order goes back with it. This empties batch 7; it is closed unless a line waiting in the pool is placed on it.',
    );
  });

  it('says nothing of closing when the batch keeps other lines', () => {
    expect(goesWithItText(row({ other_order_lines_on_batch: 1, return_empties_batch: false }), 7)).toBe('1 more line of this order goes back with it.');
  });

  it('the result says the batch is now empty and was closed, only when the server closed it', () => {
    expect(returnedText(result({ batch_closed: true }))).toBe(
      "W7001's line is back in the pool from batch 7, held again: no art file yet. 1 more line of its order went back with it. Batch 7 is now empty and was closed.",
    );
    expect(returnedText(result({ batch_closed: false }))).toBe(
      "W7001's line is back in the pool from batch 7, held again: no art file yet. 1 more line of its order went back with it.",
    );
  });
});
