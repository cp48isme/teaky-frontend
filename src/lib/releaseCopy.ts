/**
 * Plain language for the hold-and-release block on the order page (ruling
 * 2026-10-20). The state machine lives in the backend; this names each state
 * for the order desk and says which actions make sense in it.
 */
import type { Order, ReleaseState } from '../types/order';
import type { ReleaseUnit } from '../types/releaseUnit';
import { holdReasonWords } from './holds';
import type { SyncDescription } from './misSyncCopy';

export type ReleaseTone = 'hold' | 'ready' | 'busy' | 'ok' | 'retry' | 'human';

export interface ReleaseDescription {
  state: ReleaseState;
  tone: ReleaseTone;
  /** Short pill text, e.g. in the orders list. */
  label: string;
  headline: string;
  next: string | null;
  canRelease: boolean;
  needsHuman: boolean;
}

export const RELEASE_LABELS: Record<ReleaseState, string> = {
  held_for_proof: 'Held for proof',
  releasing: 'Releasing…',
  released: 'Released',
  retryable: 'Release failed — retry',
  needs_human: 'Check DocketManager',
};

/** Clayton (16 Dec 2026): `held_for_proof` is the stored state of every held
 * group, whatever holds it — a Taylor line held because its product type is
 * unknown is not held for a proof. The open holds' reasons in words when any
 * is not a proof's ("product type unknown; stock unknown"); '' when every open
 * hold is a proof's, or none is open. */
export function nonProofHoldWords(openReasons: readonly string[]): string {
  if (openReasons.every((r) => r === 'awaiting_proof')) return '';
  const words: string[] = [];
  for (const reason of openReasons) {
    const raw = holdReasonWords(reason);
    // "Product type unknown" → "product type unknown"; "DocketManager …" stays.
    const each = /^[A-Z][a-z]/.test(raw) ? raw[0]!.toLowerCase() + raw.slice(1) : raw;
    if (!words.includes(each)) words.push(each);
  }
  return words.join('; ');
}

/** A held state's label from the open holds' reasons: "Held for proof" only
 * when every open hold is a proof's; "Held — product type unknown" otherwise.
 * null: the reasons are not known here, so it says "Held" and never "for
 * proof". */
export function heldLabel(openReasons: readonly string[] | null): string {
  if (openReasons === null) return 'Held';
  const words = nonProofHoldWords(openReasons);
  return words ? `Held — ${words}` : RELEASE_LABELS.held_for_proof;
}

/** A release state in words; a held one from its open holds (heldLabel). */
export function releaseLabel(state: ReleaseState, openReasons: readonly string[] | null): string {
  return state === 'held_for_proof' ? heldLabel(openReasons) : RELEASE_LABELS[state];
}

/** The open holds' reasons on an order's live shipment groups, or null when
 * the order carries no groups (an order read without them, or one placed
 * before groups, whose only hold is its proof). */
export function openHoldReasonsOf(units: readonly ReleaseUnit[] | undefined): string[] | null {
  if (!units || units.length === 0) return null;
  return units
    .filter((u) => u.kind === 'shipment' && !u.cancelled_at)
    .flatMap((u) => u.holds.filter((h) => !h.cleared_at).map((h) => h.reason));
}

export function isHeld(order: Pick<Order, 'release_state'>): boolean {
  const s = order.release_state;
  return s === 'held_for_proof' || s === 'retryable' || s === 'needs_human' || s === 'releasing';
}

/**
 * `sync` is the DocketManager block's reading of the latest sync-log entry
 * (describeSync). For a retryable release it is the actual failure and the
 * actual next action — Cause 7 (30 Oct 2026): the banner used to say "the
 * block below says why; fix the cause", which pointed three panels down and
 * named nothing.
 */
export function describeRelease(
  order: Pick<Order, 'release_state' | 'status' | 'dm_order_id' | 'release_attempts' | 'line_items' | 'release_units'>,
  sync?: SyncDescription | null,
  openReasons?: readonly string[],
): ReleaseDescription | null {
  const state = order.release_state;
  if (!state) return null;
  // A cancelled order is never released (ruling 2026-10-21); say nothing rather than offer it.
  if (order.status === 'cancelled') return null;
  const proofApproved =
    order.status === 'approved' ||
    (order.line_items.length > 0 &&
      order.line_items.filter((li) => li.needs_proof).every((li) => li.proof_status === 'approved'));
  switch (state) {
    case 'held_for_proof': {
      // Clayton (16 Dec 2026): held for something other than a proof says
      // what holds it, never "held for proof".
      const otherHolds = nonProofHoldWords(openReasons ?? openHoldReasonsOf(order.release_units) ?? []);
      if (otherHolds)
        return {
          state,
          tone: 'hold',
          label: `Held — ${otherHolds}`,
          headline: `Held: ${otherHolds}. Nothing has been sent to DocketManager.`,
          next: 'Clear each hold in the groups below, or on Held; then release the order from here.',
          canRelease: false,
          needsHuman: false,
        };
      return proofApproved
        ? {
            state,
            tone: 'ready',
            label: RELEASE_LABELS[state],
            headline: 'Proof approved. Nothing has been sent to DocketManager yet.',
            next: 'Release the order to production: Teaky creates the DocketManager order and records its number.',
            canRelease: true,
            needsHuman: false,
          }
        : {
            state,
            tone: 'hold',
            label: RELEASE_LABELS[state],
            headline: 'Held for a proof. Nothing has been sent to DocketManager.',
            next: 'Make the proof and submit it below. Once the buyer approves it, release the order from here.',
            canRelease: false,
            needsHuman: false,
          };
    }
    case 'releasing':
      return {
        state,
        tone: 'busy',
        label: RELEASE_LABELS[state],
        headline: 'Releasing to DocketManager…',
        next: 'Reload in a moment.',
        canRelease: false,
        needsHuman: false,
      };
    case 'released':
      return {
        state,
        tone: 'ok',
        label: RELEASE_LABELS[state],
        headline: order.dm_order_id
          ? `Released: in DocketManager as order #${order.dm_order_id}.`
          : 'Released to DocketManager.',
        next: null,
        canRelease: false,
        needsHuman: false,
      };
    case 'retryable': {
      const attempt = order.release_attempts ?? 1;
      const known = sync && (sync.tone === 'failed' || sync.tone === 'hold') ? sync : null;
      return {
        state,
        tone: 'retry',
        label: RELEASE_LABELS[state],
        headline: known
          ? `Release attempt ${attempt} did not make the job. ${known.headline}`
          : `Release attempt ${attempt} did not make the job in DocketManager; nothing was created there.`,
        next: known?.next
          ? `${known.next.replace(/push again/i, 'release again')} Nothing was created in DocketManager.`
          : 'Release again; nothing was created there. If it fails again, enter the job from the emailed order form and tell Teaky.',
        canRelease: true,
        needsHuman: false,
      };
    }
    case 'needs_human':
      return {
        state,
        tone: 'human',
        label: RELEASE_LABELS[state],
        headline: 'The release outcome is unknown: the order was sent and DocketManager’s answer could not be read.',
        next: 'Check DocketManager first. If the job is there, enter its order number here. If it is not, mark it not found and release again. Teaky will not resend on its own.',
        canRelease: false,
        needsHuman: true,
      };
  }
}
