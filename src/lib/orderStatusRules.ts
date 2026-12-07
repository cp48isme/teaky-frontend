import type { Order } from "../types/order";
import type { PathStep } from "../types/path";
import { PATH_STEPS } from "../types/path";

/** W4 and W5 (Clayton, 7 Dec 2026 15:40, items 9 and 10), mirroring the
 * server's `order_status_rules.py`: a button the server would refuse is not
 * shown.
 *
 * - A channel order's status follows its batches: no status buttons, and no
 *   production-status buttons; the page says where it stands instead.
 * - "approved" waits for the proof: hidden while a line needs one that is
 *   not approved (approving the proof moves the order by itself).
 * - A move forward waits for the order's own lines: hidden while one is
 *   held, or a press-run line still waits for a batch. */

const HAND_STATUS_CHANNELS = new Set(["standard", "managed"]);

const FORWARD = new Set([
  "in_production",
  "quality_check",
  "shipped",
  "delivered",
  "completed",
]);

export function statusFollowsUnits(order: Pick<Order, "channel">): boolean {
  return !HAND_STATUS_CHANNELS.has(order.channel ?? "standard");
}

function proofWaiting(order: Order): boolean {
  return order.line_items.some(
    (line) => line.needs_proof && line.proof_status !== "approved",
  );
}

function linesNotReady(order: Order): boolean {
  const ownLines = new Set(order.line_items.map((line) => line.id));
  const shipmentUnits = (order.release_units ?? []).filter(
    (unit) => unit.kind === "shipment" && unit.cancelled_at === null,
  );
  for (const unit of shipmentUnits) {
    for (const hold of unit.holds) {
      if (hold.cleared_at !== null) continue;
      if (hold.line_item_id === null || ownLines.has(hold.line_item_id)) {
        return true;
      }
    }
  }
  const pressRun = new Set(
    shipmentUnits.filter((unit) => unit.channel === "press_run").map((unit) => unit.id),
  );
  return order.line_items.some(
    (line) =>
      line.shipment_unit_id != null &&
      pressRun.has(line.shipment_unit_id) &&
      line.production_unit_id == null,
  );
}

/** The next statuses a person may set by hand, from the screen's table. */
export function statusesOffered(order: Order, next: string[]): string[] {
  if (statusFollowsUnits(order)) return [];
  const notReady = linesNotReady(order);
  return next.filter((status) => {
    if (status === "approved") return !proofWaiting(order);
    if (FORWARD.has(status)) return !notReady;
    return true;
  });
}

const STEP_LABEL: Record<PathStep, string> = {
  ...Object.fromEntries(PATH_STEPS.map((s) => [s.step, s.label])),
  cancelled: "Cancelled",
} as Record<PathStep, string>;

const STEP_RANK: Record<PathStep, number> = {
  received: 0,
  pooled: 1,
  batched: 2,
  pushed_out: 3,
  in_production: 4,
  shipped: 5,
  cancelled: 6,
};

/** Where a channel order stands: the least advanced of its live units, as
 * the server's `order_path` composes it; null when no unit carries a path. */
export function followsUnitsSentence(order: Order): string | null {
  if (!statusFollowsUnits(order)) return null;
  const steps = (order.release_units ?? [])
    .filter((unit) => unit.cancelled_at === null && unit.path)
    .map((unit) => unit.path!.step)
    .filter((step) => step !== "cancelled");
  const where =
    steps.length > 0
      ? STEP_LABEL[steps.reduce((a, b) => (STEP_RANK[a] <= STEP_RANK[b] ? a : b))]
      : null;
  return where
    ? `Its status follows its batches; it stands at: ${where}.`
    : "Its status follows its batches.";
}
