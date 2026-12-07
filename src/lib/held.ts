import type { Path } from '../types/path';
import type { HeldQueueEntry, HoldResolution, QueueHold } from '../types/releaseUnit';
import type { Order } from '../types/order';
import type { LineHoldWarning, StockEvidence, TaylorPoolLine } from '../types/production';

/** Board 4 (Held): two lists. "Waiting for a fact" clears itself when the
 * thing arrives — nobody decides it. "Needs a decision" has the facts and
 * the shop chooses: once, or "always" as a shop rule. Pure; the page renders. */

export type HeldKind = 'fact' | 'decision';
export type WaitingOn = 'the channel' | 'the buyer' | 'you' | 'a shop rule' | 'a person';

/** The reasons as the queue carries them, each to its list and whom it waits
 * on. Demo fix D3 (5 Dec 2026): every hold reason the backend has
 * (HoldReason) has a plain title and a one-line next step — what to do and who
 * releases it; a card never shows the code. */
export const REASONS: Record<string, { kind: HeldKind; title: string; waitingOn: WaitingOn; clears: string; nextStep: string }> = {
  awaiting_proof: { kind: 'fact', title: 'Proof not approved', waitingOn: 'the buyer', clears: 'Clears on approval', nextStep: 'The buyer approves the proof in the portal; the hold clears on approval.' },
  art_missing: { kind: 'fact', title: 'No art file yet', waitingOn: 'the channel', clears: 'Clears itself', nextStep: "Add the art in the order's files; the hold clears when the file is there." },
  art_ambiguous: { kind: 'decision', title: 'More than one art file', waitingOn: 'you', clears: 'One press', nextStep: 'A printer admin agrees which art file to print, then clears the hold with a note saying which file.' },
  art_preflight: { kind: 'decision', title: 'The art failed its check', waitingOn: 'you', clears: 'A new file', nextStep: "Prepress puts a corrected file in the order's files; a file that passes clears it." },
  stock_unknown: { kind: 'decision', title: 'Stock unknown', waitingOn: 'you', clears: 'One press', nextStep: 'A printer admin picks the stock here; one press clears it.' },
  stock_mixed: { kind: 'decision', title: 'Mixed stock', waitingOn: 'a shop rule', clears: 'Split or wait', nextStep: 'A printer admin splits it by stock here, or sets the shop rule.' },
  exceeds_capacity: { kind: 'decision', title: 'Over capacity', waitingOn: 'a shop rule', clears: 'Split or wait', nextStep: 'A printer admin splits it here, or sets the shop rule.' },
  lead_time_band_missing: { kind: 'decision', title: 'Lead time unknown', waitingOn: 'you', clears: 'Answer it on the order', nextStep: "A printer admin answers the lead time on the order's page; the answer clears the product's other holds too." },
  person_hold: { kind: 'decision', title: 'Held by a person', waitingOn: 'a person', clears: 'Cleared by hand', nextStep: 'Fix what the note says; then a printer admin presses Release with a short note.' },
  batch_pending: { kind: 'fact', title: 'Waiting for its batch', waitingOn: 'the channel', clears: 'Clears when the batch forms', nextStep: 'Nothing to do; it clears when its batch forms.' },
  class_unknown: { kind: 'decision', title: 'Product type unknown', waitingOn: 'you', clears: 'One press', nextStep: 'A printer admin sorts it: a press run or stocked goods.' },
  needs_price: { kind: 'decision', title: 'No price yet', waitingOn: 'you', clears: 'One press', nextStep: 'A printer admin prices the line on Held.' },
  ship_to_incomplete: { kind: 'decision', title: 'Ship-to address incomplete', waitingOn: 'you', clears: 'Fix the address', nextStep: 'A printer admin confirms the full ship-to address, then clears the hold with a note giving the address agreed.' },
  ship_to_unparsed: { kind: 'decision', title: 'Ship-to address unreadable', waitingOn: 'you', clears: 'Fix the address', nextStep: 'A printer admin confirms the ship-to address, then clears the hold with a note giving the address agreed.' },
  // Backend #416 (7 Dec 2026): Taylor's own page shows the PO cancelled or shipped.
  channel_stopped: { kind: 'decision', title: 'Taylor shows this PO stopped', waitingOn: 'you', clears: 'Cancel or release', nextStep: 'Check the PO in Taylor; cancel the order, or release the hold with a note if it should still print.' },
  // A pool row Taylor shows stopped is never written: nothing to do unless Taylor changes it.
  taylor_stopped: { kind: 'fact', title: 'Taylor shows this PO stopped', waitingOn: 'the channel', clears: 'Written if Taylor changes it', nextStep: 'Nothing to do; it is not written or batched. A later pull that shows another status writes it.' },
  needs_config: { kind: 'decision', title: 'DocketManager setup missing', waitingOn: 'a person', clears: 'Clears on the next push-out', nextStep: "Teaky support completes the shop's DocketManager setup; the next push-out clears it." },
};

/** A reason the table does not know yet still reads in words. */
export const UNKNOWN_REASON = { kind: 'decision' as HeldKind, title: 'On hold', waitingOn: 'a person' as WaitingOn, clears: '', nextStep: 'A printer admin opens the order to see why, then releases it.' };

export function reasonMeta(reason: string) {
  return REASONS[reason] ?? UNKNOWN_REASON;
}

export interface HeldRow {
  key: string;
  kind: HeldKind;
  reason: string;
  title: string;
  waitingOn: WaitingOn;
  clears: string;
  /** Demo fix D3: what to do and who releases it, in one line. */
  nextStep: string;
  /** The order as a person names it: PO or order number. */
  order: string;
  /** The order's id, for a proposal pre-filled for it on Batches (27 Nov 2026); a Taylor pool line is not an order yet. */
  orderId: string | null;
  /** channel · product · qty × pack · stock */
  summary: string;
  detail: string | null;
  ageSeconds: number;
  /** For a queue hold: what the one press needs. Absent for a Taylor pool line. */
  unitId: string | null;
  holdId: string | null;
  productKey: string | null;
  lineItemId: string | null;
  /** A Taylor pool line held on its art: "fetch now" is the pull. */
  taylorLineId: string | null;
  /** The order's portal and the product's name: the suggestion's same-customer and description evidence. */
  portalId: string | null;
  description: string;
  /** C1: where the unit stands (a Taylor pool line has no unit yet). */
  path: Path | null;
}

export interface HeldLists {
  waitingForFact: HeldRow[];
  needsDecision: HeldRow[];
  counts: { held: number; fact: number; onYou: number; onRule: number };
}

const SPEC_CASE_PREFIX = 'product_key:';

export function productKeyOf(hold: QueueHold): string | null {
  if (hold.case_key && hold.case_key.startsWith(SPEC_CASE_PREFIX)) return hold.case_key.slice(SPEC_CASE_PREFIX.length);
  return null;
}

/** #11 (5 Dec 2026): the order's own channel, never assumed. */
const CHANNEL_WORDS: Record<string, string> = { taylor: 'Taylor ProCure', pagedna: 'PageDNA', inspire: 'Inspire', email: 'Email' };
function channelWords(order: Order): string {
  return CHANNEL_WORDS[order.channel ?? ''] ?? 'RGI portal';
}

function lineSummary(order: Order | undefined, lineItemId: string | null): string {
  if (!order) return '';
  const channel = channelWords(order);
  const line = lineItemId ? order.line_items.find((l) => l.id === lineItemId) : order.line_items[0];
  if (!line) return `${channel} · ${order.line_items.length} lines`;
  const product = line.product_sku ? `${line.product_sku} · ${line.product_name}` : line.product_name;
  return `${channel} · ${product} · ${line.quantity} × ${line.pack_size ?? 1}`;
}

/** Split the held queue and the Taylor pool's art holds into the two lists,
 * oldest first within each. */
export function splitHeld(entries: HeldQueueEntry[], orders: Order[], taylor: TaylorPoolLine[], now: Date = new Date()): HeldLists {
  const byOrder = new Map(orders.map((o) => [o.id, o]));
  const rows: HeldRow[] = [];
  for (const entry of entries) {
    for (const hold of entry.open_holds) {
      const meta = reasonMeta(hold.reason);
      const order = entry.source_order_id ? byOrder.get(entry.source_order_id) : undefined;
      const line = order && hold.line_item_id ? order.line_items.find((l) => l.id === hold.line_item_id) : order?.line_items[0];
      const ageSeconds = hold.opened_at ? Math.max(0, Math.floor((now.getTime() - new Date(hold.opened_at).getTime()) / 1000)) : entry.age_seconds;
      rows.push({
        key: hold.hold_id,
        kind: meta.kind,
        reason: hold.reason,
        title: meta.title,
        waitingOn: meta.waitingOn,
        clears: meta.clears,
        nextStep: meta.nextStep,
        order: order?.po_number || order?.order_number || entry.order_number || entry.reference,
        orderId: entry.source_order_id ?? null,
        summary: lineSummary(order, hold.line_item_id),
        detail: hold.detail,
        ageSeconds,
        unitId: entry.unit_id,
        holdId: hold.hold_id,
        productKey: productKeyOf(hold),
        lineItemId: hold.line_item_id,
        taylorLineId: null,
        portalId: order?.portal_id ?? null,
        description: line?.product_name ?? '',
        path: entry.path ?? null,
      });
    }
  }
  for (const line of taylor) {
    if (line.taylor_stop && line.canonical_state === 'blocked') {
      // Backend #416: the row stays in the pool with Taylor's reason.
      const stopped = REASONS.taylor_stopped;
      rows.push({
        key: `taylor-stop:${line.id}`,
        kind: stopped.kind,
        reason: 'taylor_stopped',
        title: stopped.title,
        waitingOn: stopped.waitingOn,
        clears: stopped.clears,
        nextStep: stopped.nextStep,
        order: line.po,
        orderId: null,
        summary: `Taylor · ${line.product} · ${line.quantity} × ${line.pack}${line.stock ? ` · ${line.stock}` : ''}`,
        detail: line.canonical_error || `Taylor shows this PO ${line.taylor_stop}; it is not written or batched.`,
        ageSeconds: Math.max(0, Math.floor((now.getTime() - new Date(line.received_at).getTime()) / 1000)),
        unitId: null,
        holdId: null,
        productKey: null,
        lineItemId: null,
        taylorLineId: null,
        portalId: null,
        description: line.product,
        path: null,
      });
      continue;
    }
    if (line.art_state !== 'hold') continue;
    const meta = REASONS.art_missing;
    rows.push({
      key: `taylor:${line.id}`,
      kind: meta.kind,
      reason: 'art_missing',
      title: meta.title,
      waitingOn: meta.waitingOn,
      clears: meta.clears,
      nextStep: meta.nextStep,
      order: line.po,
      orderId: null,
      summary: `Taylor · ${line.product} · ${line.quantity} × ${line.pack}${line.stock ? ` · ${line.stock}` : ''}`,
      detail: line.art_error ? `Artwork: ${line.art_error}` : 'Artwork not fetched yet',
      ageSeconds: Math.max(0, Math.floor((now.getTime() - new Date(line.received_at).getTime()) / 1000)),
      unitId: null,
      holdId: null,
      productKey: null,
      lineItemId: null,
      taylorLineId: line.id,
      portalId: null,
      description: line.product,
      path: null,
    });
  }
  rows.sort((a, b) => b.ageSeconds - a.ageSeconds);
  const waitingForFact = rows.filter((r) => r.kind === 'fact');
  const needsDecision = rows.filter((r) => r.kind === 'decision');
  return {
    waitingForFact,
    needsDecision,
    counts: {
      held: rows.length,
      fact: waitingForFact.length,
      onYou: needsDecision.filter((r) => r.waitingOn === 'you').length,
      onRule: needsDecision.filter((r) => r.waitingOn === 'a shop rule').length,
    },
  };
}

/** The one press: the stock as the answer, the evidence rows on screen as
 * the note. The server writes the spec row with source=person in the same
 * action and closes the hold. */
export function onePressResolution(stock: string, evidence: StockEvidence[]): HoldResolution {
  const shown = evidence.length ? evidence.map((e) => `${e.kind}: ${e.stock} — ${e.detail}`).join('; ') : 'no evidence rows';
  return { evidence_kind: 'other', evidence_note: `Held, one press — evidence shown: ${shown}`.slice(0, 1000), answer: stock };
}

/** The stocks a shop runs, the suggestion's first. */
export function stockChoices(leading: string | null, known: string[] = ['80#', '100#', '120#', '16 C2S']): string[] {
  const rest = known.filter((s) => s !== leading);
  return leading ? [leading, ...rest] : rest;
}

/** Holds on the batch's lines, in one sentence for the card: a warning that
 * never stops a scan (backend #363). Before #363 any open hold showed as
 * "HELD" and refused the scan; now HELD is the batch's own hold only, so the
 * card says the line holds out loud instead of dropping them. */
export function lineHoldSentence(holds: LineHoldWarning[]): string {
  const titles = [...new Set(holds.map((h) => REASONS[h.reason]?.title ?? h.reason.replace(/_/g, ' ')))];
  const lines = holds.length === 1 ? '1 line of this batch is' : `${holds.length} lines of this batch are`;
  return `Heads up: ${lines} on hold (${titles.join(', ')}). The scan still counts; Held has the detail.`;
}
