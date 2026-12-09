import type { BatchSummary } from '../types/production';
import { pastPushOut } from './batchesList';
import { holdBlocksPushOut } from './holds';

/** What a batch offers, one rule for the batch page and the Batches list
 * (Deploy 5, 7 Dec 2026: batch 113, holding only a line of a cancelled
 * order, offered Push out, Half batch and Mark done on its list card while
 * its own page said nothing on it can change). Both screens read the two
 * sentences the server answers with — ``changes_refused`` and
 * ``push_refused``, on the batch page and on every row of the list — and
 * offer no action the server refuses. */

export const PUSH_OUT_BLOCKED_STATES = new Set(['releasing', 'released']);
export const HALF_CAPACITY = 12;
export const HALF_SHEETS = 125;

/** Fable, Deploy 5: what an empty open batch waits on, in place of
 * "a push-out" by a person (the server's EMPTY_BATCH_WAIT, empty_batch.py). */
export const EMPTY_BATCH_WAIT = 'empty: it will take the next matching line';

export interface BatchRefusalFacts {
  changes_refused?: string | null;
  push_refused?: string | null;
}

export interface BatchRefusals {
  changes: string | null;
  push: string | null;
}

/** 7 Dec 2026 (backend #411): what the server refuses on this batch, in its
 * own sentence. Every change when all its orders are cancelled; push-out when
 * any order on it is cancelled. Every change refused also refuses the push. */
export function batchRefusals(facts: BatchRefusalFacts): BatchRefusals {
  const changes = facts.changes_refused?.trim() || null;
  return { changes, push: changes ?? (facts.push_refused?.trim() || null) };
}

export function pushable(b: BatchSummary): boolean {
  return !b.cancelled && !b.marked_done_at && !pastPushOut(b) && !holdBlocksPushOut(b) && !PUSH_OUT_BLOCKED_STATES.has(b.release_state ?? '') && b.used > 0;
}

/** Fable (9 Dec 2026, "40 of 24"): a batch Push alone made is its order's
 * alone and runs as many sheets as it needs, so it is never offered as a half
 * batch or a short run. */
export function halfBatchOffered(batch: BatchSummary): boolean {
  return !batch.pushed_alone && !batch.half && !batch.full && !batch.cancelled && !batch.marked_done_at && !batch.docket_number && batch.release_state !== 'releasing' && batch.release_state !== 'released' && batch.release_state !== 'needs_human' && batch.used > 0 && batch.used <= HALF_CAPACITY;
}

export interface OfferedBatchActions {
  refused: BatchRefusals;
  /** The server's ``empty``: an open batch with no line on it. It takes the
   * next matching line; nothing is pushed out or marked done until then. */
  empty: boolean;
  pushOut: boolean;
  /** The list's Half batch: it leads to a push, so a refused push hides it. */
  halfBatch: boolean;
  /** The page's "Propose a short run": the same. */
  proposeShortRun: boolean;
  markDone: boolean;
  deskHold: boolean;
}

/** Fable on fe #202 (7 Dec 2026): a batch whose push-out the server would
 * take — no refusal sentence for a push, and not empty. Only such a batch is
 * labelled "Next to push". */
export function serverTakesPush(b: BatchSummary): boolean {
  return !batchRefusals(b).push && !b.empty && !b.cancelled && !b.marked_done_at;
}

/** The batch the Batches page labels "Next to push": the first (oldest, in
 * the oldest-first order) in the server's state ``open`` whose push the
 * server would take (Fable's note, batch-state-one-answer); none when no
 * batch qualifies, so the label is never on a batch it would refuse. */
export function nextToPush(shown: BatchSummary[]): BatchSummary | undefined {
  return shown.find((b) => b.batch_state === 'open' && serverTakesPush(b));
}

/** What the path strip says the batch waits on, when the batch's own
 * state says it better than its path (an empty open batch); else undefined. */
export function batchWaitingOverride(b: Pick<BatchSummary, 'empty' | 'cancelled' | 'marked_done_at'>): string | undefined {
  return b.empty && !b.cancelled && !b.marked_done_at ? EMPTY_BATCH_WAIT : undefined;
}

/** The actions a batch offers a person who can act on it. */
export function offeredBatchActions(b: BatchSummary, facts: BatchRefusalFacts): OfferedBatchActions {
  const refused = batchRefusals(facts);
  const empty = Boolean(b.empty) && !b.cancelled && !b.marked_done_at;
  const open = !refused.changes && !b.cancelled && !b.marked_done_at && !empty;
  const push = open && !refused.push && pushable(b);
  return {
    refused,
    empty,
    pushOut: push,
    halfBatch: open && !refused.push && halfBatchOffered(b),
    proposeShortRun: push && !b.half && !b.pushed_alone,
    markDone: open,
    deskHold: open && !b.holds?.length,
  };
}
