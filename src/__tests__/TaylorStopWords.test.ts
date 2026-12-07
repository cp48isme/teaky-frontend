import { describe, expect, it } from 'vitest';
import { holdBlocksPushOut, holdFix, holdReasonWords } from '../lib/holds';
import { isTaylorStopped, splitHeld, taylorStoppedLine } from '../lib/held';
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
  });
  it('is neither waiting nor held on All Channel Orders', () => {
    const [row] = rowsFromTaylor([stoppedRow], NOW);
    expect(row.statusKind).toBe('stopped');
    expect(['unbatched', 'waiting', 'held']).not.toContain(row.statusKind);
  });
  it('a blocked row without a stop still reads as before', () => {
    const [row] = rowsFromTaylor([{ ...stoppedRow, taylor_stop: null }], NOW);
    expect(row.status).toBe('Held · needs a person on Held');
    expect(row.statusKind).toBe('held');
  });
  it('a stop only counts while the row is blocked', () => {
    expect(isTaylorStopped(stoppedRow)).toBe(true);
    expect(isTaylorStopped({ ...stoppedRow, canonical_state: 'written' })).toBe(false);
    expect(isTaylorStopped({ ...stoppedRow, taylor_stop: undefined })).toBe(false);
  });
});

describe('Held lists what a person acts on', () => {
  it('a stopped row is counted, never listed, and not in held', () => {
    const artHeld: TaylorPoolLine = { ...stoppedRow, id: 't10', po: 'W799002', canonical_state: 'pending', taylor_stop: null, taylor_status: 'New', art_state: 'hold', art_error: '404 on the artwork link' };
    const lists = splitHeld([], [], [stoppedRow, { ...stoppedRow, id: 't11', taylor_stop: 'shipped' }, artHeld], NOW);
    expect(lists.taylorStopped).toBe(2);
    expect([...lists.waitingForFact, ...lists.needsDecision].map((r) => r.order)).toEqual(['W799002']);
    expect(lists.counts.held).toBe(1);
  });
  it('the one line says how many, in words', () => {
    expect(taylorStoppedLine(0)).toBeNull();
    expect(taylorStoppedLine(1)).toBe('1 Taylor row is not written: Taylor shows it cancelled or shipped.');
    expect(taylorStoppedLine(312)).toBe('312 Taylor rows are not written: Taylor shows them cancelled or shipped.');
  });
});
