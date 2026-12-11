import { shopDateTime } from './shopTime';
import type { BatchSummary, OpenHold } from '../types/production';

/** A held batch reads as held, in words, wherever it shows (floor walk 4 Dec
 * 2026, F2/F5): what is wrong, who held it, when, at which step, and what to
 * do next — never a code or a bare state. Pure; the screens render it. */

/** The hold reasons in a shop's words. The codes are forbidden on screen
 * (plainWords). */
export const HOLD_REASON_WORDS: Record<string, string> = {
  person_hold: 'Held by a person',
  awaiting_proof: 'Proof not approved yet',
  art_missing: 'No art file yet',
  art_ambiguous: 'More than one art file: pick one',
  art_preflight: 'The art failed its check',
  stock_unknown: 'Stock unknown',
  stock_mixed: 'Mixed stock',
  exceeds_capacity: 'Over capacity',
  lead_time_band_missing: 'Lead time unknown',
  batch_pending: 'Waiting for its batch',
  class_unknown: 'Product type unknown',
  needs_price: 'No price yet',
  ship_to_incomplete: 'Ship-to address incomplete',
  ship_to_unparsed: 'Ship-to address unreadable',
  needs_config: 'DocketManager setup missing',
  // Backend #416 (7 Dec 2026): Taylor's own page shows the PO cancelled or shipped.
  channel_stopped: 'Taylor shows this PO stopped',
  // Backend F7 (7 Dec 2026): the order was placed but its tax could not be calculated.
  tax_not_calculated: 'Tax could not be calculated',
};

export function holdReasonWords(reason: string): string {
  return HOLD_REASON_WORDS[reason] ?? reason.replace(/_/g, ' ');
}

export const RELEASE_NEXT_STEP = 'Fix the problem, then Release with a short note.';
export const ASK_ADMIN_NEXT_STEP = 'Ask a shop admin to release it.';

/** What is wrong, in words: the person's own words for a person hold, else
 * the detail, else the reason's words; a bare code never shows. */
export function holdWhat(hold: Pick<OpenHold, 'reason' | 'why'>): string {
  const why = (hold.why ?? '').trim();
  if (!why || why === hold.reason) return holdReasonWords(hold.reason);
  return why;
}

/** "4 Dec 14:02" on the shop's clock; '' with no zone known. */
export function holdWhen(iso: string, tz: string | null): string {
  return shopDateTime(iso, tz);
}

/** "held by D. · 4 Dec 14:02 · at step 1 Prepress" */
export function holdWhoWhenWhere(hold: { opened_by: string | null; opened_at: string; step?: string | null }, tz: string | null): string {
  // With no zone known the time is left out, never said in the browser's zone.
  const when = holdWhen(hold.opened_at, tz);
  const parts = [`held${hold.opened_by ? ` by ${hold.opened_by}` : ''}`, ...(when ? [when] : [])];
  if (hold.step) parts.push(`at ${hold.step}`);
  return parts.join(' · ');
}

export interface HoldFix {
  text: string;
  href: string | null;
}

/** Where a hold that waits on something specific is fixed. A batch's own
 * hold (a person's) has no fix elsewhere: it is fixed, then released. */
export function holdFix(hold: Pick<OpenHold, 'reason' | 'order_id'>): HoldFix | null {
  const order = hold.order_id ? `/production/orders/${hold.order_id}` : null;
  switch (hold.reason) {
    case 'person_hold':
      return null;
    case 'art_missing':
    case 'art_ambiguous':
    case 'art_preflight':
      return { text: "Add or pick the art in the order's files.", href: order ? `${order}#order-files` : null };
    case 'ship_to_incomplete':
    case 'ship_to_unparsed':
      return { text: 'Complete the ship-to address on the order.', href: order };
    case 'awaiting_proof':
      return { text: 'The buyer approves the proof; open the order to see it.', href: order };
    case 'needs_price':
      return { text: 'Price the line on Held.', href: '/production/held' };
    case 'tax_not_calculated':
      // Backend F7: placed, never refused; a person checks the tax and releases the hold with a note.
      // Clayton 16:05: settled only by recalculating, entering the tax, or marking it tax-exempt.
      return { text: 'Settle the tax on the order: recalculate, enter it, or mark it tax-exempt.', href: order ? `${order}#order-tax` : null };
    case 'channel_stopped':
      // Backend #416: never voided automatically; a person cancels the order or releases the hold with a reason.
      return { text: 'Check Taylor; cancel the order, or release the hold with a note if it should still print.', href: order };
    default:
      return { text: 'Decide it on Held.', href: '/production/held' };
  }
}

export function openHolds(b: Pick<BatchSummary, 'holds'>): OpenHold[] {
  return b.holds ?? [];
}

/** The batch's own holds (they stop its scans); a line's hold is separate. */
export function batchLevelHolds(b: Pick<BatchSummary, 'holds'>): OpenHold[] {
  return openHolds(b).filter((h) => !h.line_item_id);
}

/** y9p5 (Deploy 4, 7 Dec 2026): the server's rule for every push path
 * (hold_words.blocks_a_push, Guardian ruling 5 Dec 2026): a batch is held for
 * a push when it carries an open hold of its own (any reason) or a person's
 * hold on one of its lines. Push out is not offered while this is true. */
export function holdBlocksPushOut(b: Pick<BatchSummary, 'holds'>): boolean {
  // The Docket setup hold is the push-out's own: the next push-out clears it,
  // so the server never refuses on it (docket_send_service.push_out).
  // channel_stopped (backend #416) blocks a push like a person's hold.
  return openHolds(b).some((h) => h.reason !== 'needs_config' && (!h.line_item_id || h.reason === 'person_hold' || h.reason === 'channel_stopped'));
}

export function isHeld(b: Pick<BatchSummary, 'holds'>): boolean {
  return openHolds(b).length > 0;
}

/** A station hold's detail as `FloorService.hold` writes it:
 * "held at step N 'Name' by X[ at Station]: note". */
export function parseStationDetail(detail: string | null | undefined): { step: string; by: string; why: string } | null {
  const match = /^held at step (\d+) (['"])(.*?)\2 by (.*?): ([\s\S]*)$/.exec(detail ?? '');
  if (!match) return null;
  return { step: `step ${match[1]} ${match[3]}`, by: match[4]!, why: match[5]! };
}

/** The settings Audit Trail's words for a hold and its release (floor walk
 * 4 Dec 2026, F4): who, the step, the reason or the note. Null for any
 * other action (the page shows its details as they are). */
export function holdAuditWords(action: string, details: Record<string, unknown> | null | undefined): { action: string; details: string } | null {
  const d = details ?? {};
  const text = (v: unknown) => (v == null ? '' : String(v));
  if (action === 'release_unit_held_from_station') {
    const at = d.position != null ? ` at step ${text(d.position)}${d.step ? ` ${text(d.step)}` : ''}` : '';
    const by = d.scanned_by ? ` by ${text(d.scanned_by)}` : '';
    const where = d.station ? ` (${text(d.station)})` : '';
    return { action: 'Batch held', details: `Held${at}${by}${where}: “${text(d.note)}”` };
  }
  if (action === 'release_unit_hold_cleared') {
    const step = /^station:[^:]+:(\d+)$/.exec(text(d.case_key));
    const at = step ? ` at step ${step[1]}` : '';
    const what = d.reason ? ` (${holdReasonWords(text(d.reason))})` : '';
    return { action: 'Hold released', details: `Released${at}${what}: “${text(d.evidence_note)}”` };
  }
  return null;
}
