import type { components } from "./generated/api";
import type { Path } from "./path";
import type { ReleaseState } from "./order";

/**
 * A release unit (H v3, 3 Nov 2026): one shape with a kind.
 * shipment — lines that travel together to one customer and are invoiced
 *   together (one QuickBooks Estimate each); carries the money.
 * production — lines that print together on one sheet (a gang); its own
 *   DocketManager order and outcome.
 * A line belongs to exactly one of each.
 */
export type ReleaseUnitKind = "shipment" | "production";

/** One external identifier a unit carries, as a row: (system, kind, value). */
export interface ExternalReference {
  id: string;
  system: "teaky" | "docketmanager" | "snapforce" | "quickbooks" | string;
  kind:
    | "reference"
    | "order_number"
    | "purchase_order_number"
    | "identifier"
    | "invoice_number"
    | "estimate_id"
    | string;
  value: string;
  is_identity: boolean;
  /** How it came to be known; a `person` row is an assertion, unverified. */
  source: "push_response" | "person" | "planner" | "adapter" | "backfill" | string;
  asserted_by_id: string | null;
  asserted_at: string;
}

/** The latest decision a person made on the same case (§6.2). */
export interface PriorDecision {
  answer: string | null;
  evidence_kind: string | null;
  decided_by_id: string;
  decided_at: string;
}

export interface ReleaseUnitHold {
  id: string;
  reason:
    | "awaiting_proof"
    | "lead_time_band_missing"
    | "batch_pending"
    | "person_hold"
    | string;
  line_item_id: string | null;
  case_key: string | null;
  detail: string | null;
  opened_at: string;
  opened_by: string;
  cleared_at: string | null;
  cleared_by_id: string | null;
  cleared_how: string | null;
  evidence_kind: string | null;
  evidence_note: string | null;
  answer: string | null;
  prior_decision: PriorDecision | null;
}

export interface ReleaseUnit {
  id: string;
  organization_id: string;
  portal_id: string | null;
  source_order_id: string | null;
  kind: ReleaseUnitKind;
  formation: "single" | "split" | "gang";
  channel: string;
  ordinal: number;
  partition_key: {
    strategy?: string;
    needs_proof?: boolean | null;
    lead_time_band?: string | null;
  } | null;
  release_state: ReleaseState | null;
  release_attempts: number;
  released_at: string | null;
  released_by_id: string | null;
  frozen_at: string | null;
  /** The unit's display name: teaky/reference on a shipment unit,
   * docketmanager/purchase_order_number on a production unit. */
  reference: string;
  references: ExternalReference[];
  subtotal: string;
  freight: string;
  tax: string;
  total: string;
  cancelled_at: string | null;
  cancel_reason: string | null;
  /** 15 Dec 2026 (item 9): a person closed the job's failed release — when,
   * by whom, why, and the state an undo returns it to. Absent from an older
   * backend. */
  closed_at?: string | null;
  closed_by_id?: string | null;
  close_reason?: string | null;
  closed_from_state?: ReleaseState | null;
  /** 16 Dec 2026 14:06 (ruling 3b (c)): on the buyer's read only, in place
   * of a closed state — "Not going to production — Single Source will
   * contact you." Absent on staff reads and from an older backend. */
  production_notice?: string | null;
  /** C1: the unit-level instants the table already held. */
  marked_done_at?: string | null;
  picked_at?: string | null;
  line_item_ids: string[];
  holds: ReleaseUnitHold[];
  /** C1 (step-in report, 28 Nov 2026): where the unit stands and what it waits on. */
  path?: Path | null;
  created_at: string;
  updated_at: string;
}

export interface QueueHold {
  hold_id: string;
  reason: string;
  detail: string | null;
  line_item_id: string | null;
  case_key: string | null;
  prior_decision: PriorDecision | null;
  /** When the hold opened; Held's age is the hold's, not the unit's. */
  opened_at?: string | null;
}

export interface HeldQueueEntry {
  unit_id: string;
  /** The unit's scan code (dispatch 16 Nov 2026, item 5). */
  scan_code?: string;
  kind: ReleaseUnitKind;
  source_order_id: string | null;
  order_number: string | null;
  reference: string;
  release_state: ReleaseState | null;
  age_seconds: number;
  /** The unit's business entity code, or null (13 Nov 2026 evening, C). */
  business_entity?: string | null;
  /** Walk 5 (9 Dec 2026, Fable; as the batch's): the same entity as the
   * reference every read carries — id, code and its own stored name.
   * "Bills to" prints the name. Absent from an older backend. */
  business_entity_ref?: components["schemas"]["BusinessEntityRef"] | null;
  open_holds: QueueHold[];
  /** C1 (step-in report, 28 Nov 2026): where the unit stands and what it waits on. */
  path?: Path | null;
  /** qm56 (Fable, 8 Dec 2026): a DocketManager number a person recorded on
   * this unit's order or batch, and who; null when none. */
  in_docketmanager?: DocketManagerRecorded | null;
}

export interface DocketManagerRecorded {
  docket_order_number: string;
  /** Who recorded it; null for a read-only sign-in (backend #467). */
  recorded_by?: string | null;
}

/** E.3 for every reason: who approved and how; the answer where the reason
 * has one (the band for lead_time_band_missing). */
export interface HoldResolution {
  evidence_kind: "email" | "phone" | "in_person" | "other";
  evidence_note: string;
  answer?: string | null;
}

/** A hold cleared by a person. The floor's Release sets from_floor: a floor
 * Release clears the hold only, never runs the placer and never auto-pushes a
 * batch (Guardian ruling, 5 Dec 2026, security register #29). */
export interface ClearHoldRequest extends HoldResolution {
  from_floor?: boolean;
}

export const LEAD_TIME_BANDS: { value: string; label: string }[] = [
  { value: "days_2_5", label: "2–5 days" },
  { value: "days_7_10", label: "7–10 days" },
];
