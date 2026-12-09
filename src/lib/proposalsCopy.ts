import type { ActionProposal, ActionProposalFacts, ActionProposalKind, ActionProposalTarget, PushAlonePlan } from '../types/proposals';
import { channelWords } from './plainWords';

/** The words the proposals panel uses: the action's name and the facts a proposal carries, as label/value pairs. */

export const KIND_LABEL: Record<ActionProposalKind, string> = {
  push_short_run: 'Push a short run (half batch)',
  push_alone: 'Push this order alone',
  void_order: 'Void this order',
  mark_done: 'Mark done (skip the remaining steps)',
};


/** The short name of an action, for a sentence ("A short-run proposal is already open…"). */
export const KIND_SHORT: Record<ActionProposalKind, string> = {
  push_short_run: 'short-run',
  push_alone: 'push-alone',
  void_order: 'void',
  mark_done: 'mark-done',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UUID_ANYWHERE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** True when a "reference" is really an id — the backend falls back to the row's id when nothing better is recorded. */
export function isId(text: string | null | undefined): boolean {
  return Boolean(text && UUID.test(text));
}

/** What a proposal's target is called in front of a person (dispatch 27 Nov
 * 2026 evening, A): an order by its number ("W7001234"), a batch as "Batch
 * 101", a unit with no batch number yet as "Unit 5CBHE336", and — when the
 * only reference the backend had was an id — "this order" / "this batch". A
 * reference that already names itself ("Batch 141") is left as it is. No UUID
 * is ever shown. */
export function targetWords(f: Pick<ActionProposalFacts, 'target_kind' | 'reference'>): string {
  if (!f.reference || isId(f.reference)) return f.target_kind === 'order' ? 'this order' : 'this batch';
  if (f.target_kind === 'order' || /^(Batch|Unit|Order) /i.test(f.reference)) return f.reference;
  return /^\d+$/.test(f.reference) ? `Batch ${f.reference}` : `Unit ${f.reference}`;
}

/** The Target fact: the order's number carries its noun ("Order W7001234"). */
export function targetFact(f: Pick<ActionProposalFacts, 'target_kind' | 'reference'>): string {
  const words = targetWords(f);
  return f.target_kind === 'order' && words !== 'this order' && !/^Order /i.test(words) ? `Order ${words}` : words;
}

/** A unit inside the facts, named without its id or its internal kind. */
export function unitWords(u: { reference: string; kind: string }): string {
  if (u.reference && !isId(u.reference)) return u.reference;
  return u.kind === 'production' ? 'a batch' : 'a shipment unit';
}

/** The server's refusal, in words beside the button that was pressed: no
 * internal kind (push_short_run) and no id. The sentence the panel meets most
 * — "a <kind> proposal is already open on this target (<id>)" — becomes
 * "A short-run proposal is already open for Batch 101 — it's below." Any
 * other sentence keeps its words with ids and kinds replaced; a refusal that
 * already reads as words ("the action refused: …") is unchanged. */
export function refusalWords(message: string, target?: { target_kind: ActionProposalTarget; label: string }): string {
  const open = /^a (push_short_run|push_alone|void_order|mark_done) proposal is already open on this target/.exec(message);
  if (open) {
    const kind = open[1] as ActionProposalKind;
    const where = target ? target.label : 'this target';
    return `A ${KIND_SHORT[kind]} proposal is already open for ${where} — it's below.`;
  }
  if (/second approver is required/.test(message)) return 'A second approver is required: the person who proposed an action cannot approve it.';
  let words = message.replace(/\s*\((?:[0-9a-f-]{36})\)/gi, '').replace(UUID_ANYWHERE, 'it');
  for (const kind of Object.keys(KIND_SHORT) as ActionProposalKind[]) words = words.split(kind).join(KIND_SHORT[kind]);
  return words;
}

/** The name the screen already has for a target (the batch page's title, a
 * Batches row, a held order) — used when the facts' own reference is only an
 * id, so the card still says "Unit RHTF48RG" and not "this batch". */
export type TargetNames = ReadonlyMap<string, string>;

export function nameOf(f: Pick<ActionProposalFacts, 'target_kind' | 'target_id' | 'reference'>, names?: TargetNames): string {
  const known = names?.get(f.target_id);
  return known && (!f.reference || isId(f.reference)) ? known : targetWords(f);
}

export function factsText(p: ActionProposal, names?: TargetNames): { label: string; value: string }[] {
  const f = p.facts;
  const known = names?.get(f.target_id);
  const out: { label: string; value: string }[] = [
    { label: 'Target', value: known && (!f.reference || isId(f.reference)) ? known : targetFact(f) },
    { label: 'Channel', value: channelWords(f.channel) },
    { label: 'Customer', value: f.customer },
    { label: 'Lines · cards', value: `${f.lines} · ${f.cards}` },
  ];
  if (f.order_status) out.push({ label: 'Order status', value: f.order_status });
  if (f.slots_used != null && f.capacity != null) out.push({ label: 'Positions', value: `${f.slots_used} / ${f.capacity}${f.half ? ' · half' : ''}${f.stock ? ` · ${f.stock}` : ''}` });
  else if (f.stock) out.push({ label: 'Stock', value: f.stock });
  if (f.open_holds.length) out.push({ label: 'Open holds', value: f.open_holds.join(', ') });
  if (f.units.length) out.push({ label: 'Units', value: f.units.map((u) => `${(isId(u.reference) || !u.reference) && names?.get(u.unit_id) ? names.get(u.unit_id) : unitWords(u)}${u.pushed_out ? (u.why ? ` (past push-out: ${u.why})` : ` (pushed out${u.docket_number ? `, Docket ${u.docket_number}` : ''})`) : ''}${u.cancelled ? ' (cancelled)' : ''}`).join('; ') });
  // a27 item 2 (ruling 20 Nov 2026): a short run on a full batch — the oldest orders that fit stay; these lines go back to the pool on approval.
  if (p.kind === 'push_short_run' && f.lines_moving && f.lines_moving.length) {
    const slots = f.lines_moving.reduce((n, l) => n + l.slots, 0);
    out.push({ label: `Stays (oldest that fit)`, value: `${f.slots_kept ?? 0} position${f.slots_kept === 1 ? '' : 's'}` });
    out.push({ label: `Back to the pool on approval (${f.lines_moving.length} line${f.lines_moving.length === 1 ? '' : 's'}, ${slots} position${slots === 1 ? '' : 's'})`, value: f.lines_moving.map((l) => `${l.order_ref || 'an order'} · ${l.product || 'line'} · ${l.slots}`).join('; ') });
  }
  return out;
}


const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The backend's sentence for a push-alone proposal made before proposals
 * stored a plan (PUSH_ALONE_PROPOSED_BEFORE_PLANS; candidate wording awaiting
 * Clayton's word). */
export const PROPOSED_BEFORE_PLANS = 'This proposal was made before plans were shown; propose again. Nothing was pushed.';

/** One line per batch Push alone would make: the shipment, its lines, the
 * pack count, the stock when the lines agree, and the batch number as "the
 * next free one" — never promised. */
export function planBatchWords(plan: PushAlonePlan): { label: string; value: string }[] {
  const n = plan.batches.length;
  return plan.batches.map((b, i) => ({
    label: n === 1 ? 'One batch' : `Batch ${i + 1} of ${n}`,
    value: [
      `Shipment ${b.shipment_reference}`,
      b.lines.map((l) => `${l.product_name} × ${l.quantity}`).join('; '),
      plural(b.packs, 'pack'),
      ...(b.stock ? [b.stock] : []),
      'batch number: the next free one',
    ].join(' · '),
  }));
}

/** Why a push-alone proposal cannot be approved as it stands: the refusal
 * its plan gave, or the sentence for one made before plans were stored;
 * null when it holds a plan. */
export function planBlocker(f: Pick<ActionProposalFacts, 'push_alone_plan' | 'push_alone_refusal'>): string | null {
  if (f.push_alone_plan) return null;
  return f.push_alone_refusal || PROPOSED_BEFORE_PLANS;
}
