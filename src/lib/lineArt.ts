import { outcomeSentence } from './heldFacts';
import type { components } from '../types/generated/api';

/** Art on every line (Clayton, 7 Dec 2026): what an add or replace answered,
 * as the backend's generated types say it (#436). */
export type LineArtOutcome = components['schemas']['LineArtOutcome'];
export type LineArtResult = components['schemas']['LineArtResult'];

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
  const held = {
    holds_closed: outcome.holds_closed,
    lines_placed: outcome.lines_placed,
    replaced: outcome.replaced,
    lines_still_waiting: outcome.lines_still_waiting ?? [],
    holds_opened: outcome.holds_opened ?? [],
  };
  const withdrawn = outcome.withdrawn_files ?? [];
  const parts = [outcomeSentence(held, outcome.added ? 'Art added.' : 'Art replaced.')];
  if (outcome.proof_note) parts.push(outcome.proof_note);
  if (withdrawn.length) {
    const names = withdrawn.map((f) => KIND_WORDS[f.kind] ?? f.kind);
    parts.push(`Withdrawn, to be rebuilt: the batch's ${names.join(', ')}.`);
    if (withdrawn.some((f) => f.written_to_share_at)) {
      parts.push('One was already written to the plant share with the earlier file; rebuild and send it again.');
    }
  }
  return parts.join(' ');
}
