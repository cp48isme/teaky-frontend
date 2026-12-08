import type { KeptBatch } from '../types/order';

/** A batch past push-out that keeps a cancelled order's line (backend #434,
 * Clayton's rule 1(b)): the sheet still carries it, the server says why, and
 * a reopen with a reason is the way to take it out. One sentence, the same on
 * every screen that shows the result of a cancel (Fable on #434). */
export function keptBatchSentence(batch: Pick<KeptBatch, 'batch_number' | 'lines_left' | 'why'>): string {
  if (batch.lines_left > 1) {
    return `Batch ${batch.batch_number} keeps ${batch.lines_left} of this order's lines: ${batch.why}. Reopen the batch with a reason to take them out.`;
  }
  return `Batch ${batch.batch_number} keeps this line: ${batch.why}. Reopen the batch with a reason to take it out.`;
}

/** The kept batches a void answer carries (`recorded_against_pushed`), read
 * from an answer whose shape the caller does not type (a proposal's result). */
export function keptBatchesOf(answer: unknown): KeptBatch[] {
  if (!answer || typeof answer !== 'object') return [];
  const kept = (answer as { recorded_against_pushed?: unknown }).recorded_against_pushed;
  if (!Array.isArray(kept)) return [];
  return kept.filter(
    (b): b is KeptBatch =>
      !!b && typeof b === 'object' && typeof (b as KeptBatch).batch_number === 'number' && typeof (b as KeptBatch).why === 'string',
  );
}
