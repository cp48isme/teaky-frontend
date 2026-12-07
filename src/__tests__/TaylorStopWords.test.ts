import { describe, expect, it } from 'vitest';
import { holdBlocksPushOut, holdFix, holdReasonWords } from '../lib/holds';
import { splitHeld } from '../lib/held';
import { rowsFromTaylor } from '../pages/production/AllChannelOrdersPage';
import type { BatchSummary, OpenHold, TaylorPoolLine } from '../types/production';

/** Backend #416 (7 Dec 2026): a PO Taylor's own page shows cancelled or
 * shipped is never written; a written line whose re-pull shows it is held
 * (channel_stopped) and that hold blocks a push. The screens say so in words. */

const NOW = new Date('2026-12-07T18:00:00Z');
const SENTENCE = 'Taylor shows this PO cancelled (status "Cancelled") (Taylor\'s page updated 12/07/2026); it is not written or batched.';

const stoppedRow: TaylorPoolLine = {
  id: 't9', po: 'W799001', line_no: 1, product: 'BB-STD-BC', quantity: 1, pack: 250, cards: 250,
  source_created_at: '2026-12-07T09:00:00Z', received_at: '2026-12-07T09:12:00Z', art_state: 'missing', art_error: null,
  held_by: [], stock: '120#', line_item_id: null, order_number: null, canonical_state: 'blocked', canonical_error: SENTENCE,
  taylor_status: 'Cancelled', taylor_stop: 'cancelled',
};

const stoppedHold = { hold_id: 'h1', reason: 'channel_stopped', why: 'channel_stopped', detail: SENTENCE, line_item_id: 'l1', order_id: 'o1', opened_by: 'taylor_pull', opened_at: '2026-12-07T10:00:00Z' } as unknown as OpenHold;

describe('channel_stopped in words', () => {
  it('has its own label, never the code', () => {
    expect(holdReasonWords('channel_stopped')).toBe('Taylor shows this PO stopped');
  });
  it('blocks Push out like a person hold, as the server does', () => {
    expect(holdBlocksPushOut({ holds: [stoppedHold] } as Pick<BatchSummary, 'holds'>)).toBe(true);
  });
  it('names the way through: cancel, or release with a note', () => {
    expect(holdFix(stoppedHold)?.text).toBe('Check Taylor; cancel the order, or release the hold with a note if it should still print.');
  });
});

describe('a Taylor row Taylor shows stopped', () => {
  it('reads "Not written" on All Channel Orders, not "needs a person"', () => {
    const [row] = rowsFromTaylor([stoppedRow], NOW);
    expect(row.status).toBe('Not written · Taylor shows it cancelled');
    expect(row.statusKind).toBe('held');
  });
  it('a blocked row without a stop still reads as before', () => {
    const [row] = rowsFromTaylor([{ ...stoppedRow, taylor_stop: null }], NOW);
    expect(row.status).toBe('Held · needs a person on Held');
  });
  it('shows on Held with the server sentence, waiting on the channel', () => {
    const lists = splitHeld([], [], [stoppedRow], NOW);
    expect(lists.waitingForFact).toHaveLength(1);
    const [row] = lists.waitingForFact;
    expect(row.title).toBe('Taylor shows this PO stopped');
    expect(row.waitingOn).toBe('the channel');
    expect(row.detail).toBe(SENTENCE);
    expect(row.order).toBe('W799001');
  });
  it('a shipped stop with no sentence still says what it is', () => {
    const [row] = splitHeld([], [], [{ ...stoppedRow, taylor_stop: 'shipped', canonical_error: null }], NOW).waitingForFact;
    expect(row.detail).toBe('Taylor shows this PO shipped; it is not written or batched.');
  });
});
