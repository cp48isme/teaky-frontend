/**
 * Proof status, said two ways (RGI build plan group B, "Proof status visible
 * inside Teaky", 3 Nov 2026). Built on the model as deployed in rev 24:
 * awaiting_proof is a typed hold on a shipment unit, and each line carries
 * needs_proof / proof_status. Nothing new is stored; this reads what exists.
 *
 * Printer side: counts and names ("Proofs: 2 approved, 1 waiting (Menu)").
 * Buyer side: no "held"/"released" vocabulary (today's rule) — what the group
 * is waiting for, and whether it has gone to the printer.
 */
import type { LineItem } from "../types/order";
import type { ReleaseUnit } from "../types/releaseUnit";

export interface ProofSummary {
  needed: LineItem[];
  approved: LineItem[];
  waiting: LineItem[];
  declined: LineItem[];
}

const WAITING = new Set(["pending", "changes_requested", null, undefined, ""]);

export function proofSummary(lines: LineItem[]): ProofSummary {
  const needed = lines.filter((li) => li.needs_proof);
  return {
    needed,
    approved: needed.filter((li) => li.proof_status === "approved"),
    waiting: needed.filter((li) => WAITING.has(li.proof_status as string)),
    declined: needed.filter((li) => li.proof_status === "rejected"),
  };
}

function names(lines: LineItem[]): string {
  return lines.map((li) => li.product_name).join(", ");
}

/** Printer side, one line per shipment group. Null when no line needs a
 * proof, and on a cancelled order (no live proof state, Deploy 5). */
export function proofSummarySentence(
  lines: LineItem[],
  orderCancelled = false,
): string | null {
  const s = proofSummary(lines);
  if (s.needed.length === 0 || orderCancelled) return null;
  if (s.approved.length === s.needed.length) {
    return s.needed.length === 1
      ? "Proof approved."
      : `All ${s.needed.length} proofs approved.`;
  }
  const parts: string[] = [];
  if (s.approved.length) parts.push(`${s.approved.length} approved`);
  if (s.waiting.length)
    parts.push(`${s.waiting.length} waiting (${names(s.waiting)})`);
  if (s.declined.length)
    parts.push(`${s.declined.length} declined (${names(s.declined)})`);
  return `Proofs: ${parts.join(", ")}.`;
}

/** A proof's status in words on the staff side (7 Dec 2026, backend #411: the
 * void withdraws an open proof; 8 Dec 2026: a newer version supersedes a
 * pending one). Unknown values read as themselves. */
export function proofStatusWords(status: string): string {
  if (status === "withdrawn") return "Withdrawn — the order was cancelled";
  if (status === "superseded") return "Superseded: a newer version replaced it";
  return status;
}

/** A proof nobody reviews any more (withdrawn or superseded): shown grey,
 * never in the yellow of a proof waiting for review. */
export function proofStatusClosed(status: string): boolean {
  return status === "withdrawn" || status === "superseded";
}

/** Deploy 5 (7 Dec 2026): a cancelled order shows no live proof state. Its
 * lines keep their stored ``proof_status`` (``pending`` when no proof was
 * out at the void, or the order was cancelled before proofs were withdrawn),
 * so the screen says what the order's state means instead: the proof is not
 * needed, in the words the proofs list already uses ("the order was
 * cancelled"). An approved proof stays approved: that is a fact, not a wait. */
export const PROOF_NOT_NEEDED_CANCELLED = "not needed — the order was cancelled";

export type LineProofTone = "approved" | "rejected" | "waiting" | "closed";

export const PROOF_TONE_CLASS: Record<LineProofTone, string> = {
  approved: "text-green-600",
  rejected: "text-red-600",
  waiting: "text-yellow-600",
  closed: "text-gray-500",
};

/** A line's proof words and tone. ``unset`` is what the screen says when the
 * line has no status yet ("needed" on the staff side). */
export function lineProof(
  orderStatus: string,
  proofStatus: string | null | undefined,
  unset: string,
): { words: string; tone: LineProofTone } {
  if (proofStatus === "approved") return { words: "approved", tone: "approved" };
  if (orderStatus === "cancelled") {
    return { words: PROOF_NOT_NEEDED_CANCELLED, tone: "closed" };
  }
  if (proofStatus === "rejected") return { words: "rejected", tone: "rejected" };
  return { words: proofStatus || unset, tone: "waiting" };
}

/** True when the group's own awaiting_proof hold is still open. */
export function awaitingProofHoldOpen(unit: Pick<ReleaseUnit, "holds">): boolean {
  return unit.holds.some((h) => h.reason === "awaiting_proof" && !h.cleared_at);
}

export function buyerGroupTitle(
  unit: Pick<ReleaseUnit, "ordinal">,
  count: number,
): string {
  return count <= 1 ? "Items" : `Group ${unit.ordinal} of ${count}`;
}

/**
 * Buyer side: what this group is waiting for, in the buyer's words. The hold
 * is the authority for "waiting"; the lines say which proof. "Sent to the
 * printer" is the unit's frozen_at (it left Teaky); nothing says held/released.
 */
/** Clayton, 16 Dec 2026 14:06 (ruling 3b (c)): what a hotel reads when a
 * person closed a failed release. Never "closed", no reason, no person.
 * Not rendered: the pages print the API's production_notice (Guardian 22 Dec
 * 2026 08:40 item 7). Kept only because an existing test asserts it;
 * removing it waits for that test's change to be authorized. */
export const CLOSED_RELEASE_BUYER_NOTICE =
  "Not going to production — Single Source will contact you.";

export function buyerGroupStatus(
  unit: Pick<ReleaseUnit, "holds" | "frozen_at" | "cancelled_at" | "production_notice">,
  lines: LineItem[],
  orderCancelled = false,
): string {
  // Deploy 5: an order cancelled before its groups were closed still reads
  // "Cancelled.", never "Waiting for your proof".
  if (unit.cancelled_at || orderCancelled) return "Cancelled.";
  // 16 Dec 2026 14:06: the group's job was closed by a person (the backend
  // sends the notice, never the state, the reason or the person). Guardian
  // 22 Dec 2026 08:40 item 7: the group reads the API's text as sent.
  if (unit.production_notice) return unit.production_notice;
  const s = proofSummary(lines);
  if (s.declined.length) {
    return `Proof declined for ${names(s.declined)} — a new proof will come to you.`;
  }
  if (awaitingProofHoldOpen(unit) || s.waiting.length) {
    const which = s.waiting.length ? names(s.waiting) : "this group";
    return `Waiting for your proof: ${which}. Nothing in this group prints until you approve it.`;
  }
  if (s.needed.length) {
    return unit.frozen_at
      ? "Proofs approved — in production."
      : "Proofs approved — going to the printer.";
  }
  return unit.frozen_at
    ? "No proof needed — sent to the printer."
    : "No proof needed — going to the printer.";
}

/** The order's shipment groups in order, with each group's lines. */
export function buyerGroups(
  units: ReleaseUnit[] | undefined,
  lines: LineItem[],
): { unit: ReleaseUnit; lines: LineItem[] }[] {
  const shipments = (units ?? [])
    .filter((u) => u.kind === "shipment")
    .sort((a, b) => a.ordinal - b.ordinal);
  if (shipments.length === 0) return [];
  const byId = new Map(lines.map((li) => [li.id, li]));
  return shipments.map((unit) => ({
    unit,
    lines: unit.line_item_ids
      .map((id) => byId.get(id))
      .filter((li): li is LineItem => !!li),
  }));
}
