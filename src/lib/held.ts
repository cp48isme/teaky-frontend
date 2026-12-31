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
  /** A Taylor pool line held on its art: "fetch now" fetches this line's art (fix C). */
  taylorLineId: string | null;
  /** Clayton, 11 Dec 2026 (17:07): a Taylor pool line whose art no pull can
   * bring (the server's upload_offered) and whose line is written: staff add
   * the art here, as line art on that order line. Absent otherwise. */
  poolUpload?: { orderId: string; lineItemId: string } | null;
  /** Bead 7u1s item 4 (15 Dec 2026): a Taylor pool line held because Taylor
   * sent no art link. "Fetch now" is always refused for it (the backend's
   * fetch_line_art: "This line has no art link in Taylor, so there is nothing
   * to fetch"), so it is not offered. */
  taylorNoArtUrl?: boolean;
  /** The order's portal and the product's name: the suggestion's same-customer and description evidence. */
  portalId: string | null;
  description: string;
  /** C1: where the unit stands (a Taylor pool line has no unit yet). */
  path: Path | null;
  /** qm56 (Fable, 8 Dec 2026): "In DocketManager as #N, recorded by <person>"
   * when a person recorded its order's (or batch's) DocketManager number, so
   * nobody chases it; null otherwise. Text only, for every sign-in. */
  inDocketManager: string | null;
}

/** The words for a Held row whose order or batch a person recorded as
 * already in DocketManager; null when nobody did. A read-only sign-in is
 * not told who recorded it (Clayton, 9 Dec 2026, relayed by Fable; backend
 * #467): the number alone. */
export function inDocketManagerWords(entry: Pick<HeldQueueEntry, 'in_docketmanager'>): string | null {
  const recorded = entry.in_docketmanager;
  if (!recorded) return null;
  const number = `In DocketManager as #${recorded.docket_order_number}`;
  return recorded.recorded_by ? `${number}, recorded by ${recorded.recorded_by}` : number;
}

/** A Taylor pool row whose order write was blocked for a reason other than
 * Taylor's own stop (blocked-write design note, 12 Dec 2026, sections 0 and 3):
 * the writer refused it, or the write raised. Nothing in Teaky acts on it yet,
 * so the row carries words only, never an action. */
export interface TaylorWriteBlockedRow {
  key: string;
  po: string;
  lineNo: number;
  /** Taylor's product number; '' when Taylor sent none. */
  product: string;
  /** The server's canonical_error, shown as given. */
  sentence: string | null;
  ageSeconds: number;
}

export interface HeldLists {
  waitingForFact: HeldRow[];
  needsDecision: HeldRow[];
  /** Backend #416: Taylor pool rows Taylor shows cancelled or shipped. Never written,
   * nothing to act on: counted, not listed, and not in counts.held. */
  taylorStopped: number;
  /** Taylor pool rows blocked from being written for any other reason: listed
   * (no action), oldest first, and not in counts.held (they are not holds). */
  taylorWriteBlocked: TaylorWriteBlockedRow[];
  counts: { held: number; fact: number; onYou: number; onRule: number };
}

/** The anchor All Channel Orders links to for a write-blocked Taylor row. */
export const WRITE_BLOCKED_ANCHOR = 'not-written';

/** A blocked pool row that is not a Taylor stop (path A): the writer refused
 * it or the write raised. `taylor_stop` is what tells them apart. */
export function isTaylorWriteBlocked(line: Pick<TaylorPoolLine, 'taylor_stop' | 'canonical_state'>): boolean {
  return line.canonical_state === 'blocked' && !isTaylorStopped(line);
}

/** "W799001 · line 2 · BB-STD-BC": the PO, the line, and the product when Taylor sent one. */
export function writeBlockedLabel(row: Pick<TaylorWriteBlockedRow, 'po' | 'lineNo' | 'product'>): string {
  return [row.po, `line ${row.lineNo}`, row.product].filter(Boolean).join(' · ');
}

/** The server's sentence as given; words of our own only when it sent none. */
export function writeBlockedSentence(row: Pick<TaylorWriteBlockedRow, 'sentence'>): string {
  // CANDIDATE (Clayton): shown only when canonical_error is empty.
  return row.sentence?.trim() || 'The pull did not say why this line was not written.';
}

const SPEC_CASE_PREFIX = 'product_key:';

/** The backend's ART_NO_URL (taylor_pull.py), which the pool read passes
 * through as stored: the reason a Taylor line with no art link holds. */
export const ART_NO_URL = 'no art URL on the line';

/** Backend #416 (7 Dec 2026): a pool row Taylor's own page shows cancelled or
 * shipped is blocked and never written. Not waiting, not held. */
export function isTaylorStopped(line: Pick<TaylorPoolLine, 'taylor_stop' | 'canonical_state'>): boolean {
  return Boolean(line.taylor_stop) && line.canonical_state === 'blocked';
}

/** The one line Held shows for them, or null when there are none. */
export function taylorStoppedLine(count: number): string | null {
  if (count <= 0) return null;
  return `${count} Taylor row${count === 1 ? ' is' : 's are'} not written: Taylor shows ${count === 1 ? 'it' : 'them'} cancelled or shipped.`;
}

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
  let taylorStopped = 0;
  const taylorWriteBlocked: TaylorWriteBlockedRow[] = [];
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
        inDocketManager: inDocketManagerWords(entry),
      });
    }
  }
  for (const line of taylor) {
    if (isTaylorStopped(line)) {
      // Fable on fe #193: Held lists what a person acts on; a stopped PO needs
      // nothing, so it is counted (one line on the page), never a row.
      taylorStopped += 1;
      continue;
    }
    if (isTaylorWriteBlocked(line)) {
      // Blocked-write design note (12 Dec 2026): a row the pull could not
      // write is listed with the server's sentence, ahead of the art check: a
      // row both blocked and art-held is a write block, not an art hold.
      taylorWriteBlocked.push({
        key: `taylor-blocked:${line.id}`,
        po: line.po,
        lineNo: line.line_no,
        product: line.product.trim(),
        sentence: line.canonical_error,
        ageSeconds: Math.max(0, Math.floor((now.getTime() - new Date(line.received_at).getTime()) / 1000)),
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
      poolUpload: line.upload_offered && line.order_id && line.line_item_id ? { orderId: line.order_id, lineItemId: line.line_item_id } : null,
      taylorNoArtUrl: line.art_error === ART_NO_URL,
      portalId: null,
      description: line.product,
      path: null,
      inDocketManager: null,
    });
  }
  rows.sort((a, b) => b.ageSeconds - a.ageSeconds);
  taylorWriteBlocked.sort((a, b) => b.ageSeconds - a.ageSeconds);
  const waitingForFact = rows.filter((r) => r.kind === 'fact');
  const needsDecision = rows.filter((r) => r.kind === 'decision');
  return {
    waitingForFact,
    needsDecision,
    taylorStopped,
    taylorWriteBlocked,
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
