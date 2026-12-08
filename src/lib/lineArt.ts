import { outcomeSentence, type HeldFactOutcome } from './heldFacts';

/** Art on every line (Clayton, 7 Dec 2026): what an add or replace answered. */
export interface LineArtOutcome extends HeldFactOutcome {
  added: boolean;
  proof_note: string | null;
  withdrawn_files: { kind: string; filename: string; written_to_share_at: string | null }[];
}

export interface LineArtResult {
  unit: unknown;
  outcome: LineArtOutcome;
}

const KIND_WORDS: Record<string, string> = {
  bundle: 'bundle',
  sheet: 'press sheet',
  ticket_sheet: 'ticket sheet',
  ticket_manifest: 'ticket manifest',
};

/** The sentence after an add or replace: what was done, what the server said
 * about holds and placement, the proof made from the earlier file, and the
 * batch files withdrawn (with a word when one was already on the share). */
export function lineArtSentence(outcome: LineArtOutcome): string {
  const parts = [outcomeSentence(outcome, outcome.added ? 'Art added.' : 'Art replaced.')];
  if (outcome.proof_note) parts.push(outcome.proof_note);
  if (outcome.withdrawn_files.length) {
    const names = outcome.withdrawn_files.map((f) => KIND_WORDS[f.kind] ?? f.kind);
    parts.push(`Withdrawn, to be rebuilt: the batch's ${names.join(', ')}.`);
    if (outcome.withdrawn_files.some((f) => f.written_to_share_at)) {
      parts.push('One was already written to the plant share with the earlier file; rebuild and send it again.');
    }
  }
  return parts.join(' ');
}
