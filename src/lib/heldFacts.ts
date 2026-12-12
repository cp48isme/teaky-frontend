/** Held facts (dispatch 7 Dec 2026, item 5): the reasons a fact answers, the
 * shapes the routes take, and the ship-to check the form uses. */

export const FACT_REASONS = ['ship_to_incomplete', 'ship_to_unparsed', 'art_ambiguous', 'art_missing', 'art_preflight'] as const;
export type FactReason = (typeof FACT_REASONS)[number];

export function isFactReason(reason: string): reason is FactReason {
  return (FACT_REASONS as readonly string[]).includes(reason);
}

export interface ShipTo {
  name: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
}

export interface ZipListing {
  line_item_id: string;
  kept: boolean;
  files: { name: string; size_bytes: number }[];
  detail: string;
}

export const ART_ACCEPT = 'application/pdf,image/png,image/jpeg';

export function shipToIsComplete(address: ShipTo): boolean {
  return Boolean(address.name.trim() && address.line1.trim() && address.city.trim() && /^[A-Za-z]{2}$/.test(address.state.trim()) && /^\d{5}(-\d{4})?$/.test(address.postal_code.trim()));
}

/** What the server said the answer did (Fable on backend #432). */
export interface HeldFactOutcome {
  holds_closed: number;
  lines_still_waiting: number[];
  lines_placed: number;
  holds_opened: { reason: string; words: string; detail: string }[];
  replaced: boolean;
}

export interface HeldFactResult {
  unit: unknown;
  outcome: HeldFactOutcome;
}

function lineList(ns: number[]): string {
  const named = ns.map((n) => `line ${n}`);
  return named.length > 1 ? `${named.slice(0, -1).join(', ')} and ${named[named.length - 1]}` : named[0] ?? '';
}

/** The sentence after an answer: no more than the server says happened. A
 * new hold (a file that failed its check) comes first; then lines still
 * waiting; then closed and placed, or closed and waiting for its next step.
 * The detail is said once: hold words that already carry it (the server's
 * "the art failed its check (line 1: …)") get nothing appended. */
export function outcomeSentence(outcome: HeldFactOutcome, saved = 'Saved.'): string {
  const lead = outcome.replaced ? `${saved} The earlier file is kept.` : saved;
  if (outcome.holds_opened.length) {
    const [first] = outcome.holds_opened;
    const detail = first.detail && !first.words.includes(first.detail) ? ` (${first.detail})` : '';
    return `${lead} A new hold opened: ${first.words}${detail}.`;
  }
  if (outcome.lines_still_waiting.length) {
    return `${lead} The hold stays open: ${lineList(outcome.lines_still_waiting)} still ${outcome.lines_still_waiting.length > 1 ? 'need' : 'needs'} it.`;
  }
  if (outcome.holds_closed > 0 && outcome.lines_placed > 0) return `${lead} The hold is closed and the line placed.`;
  if (outcome.holds_closed > 0) return `${lead} The hold is closed; the line waits for its next step.`;
  return lead;
}
