import { useState } from "react";
import { linkUnit, unitNotFound } from "../../api/releaseUnits";
import { dmOrderNumber, unitNeedsHuman } from "../../lib/releaseUnitCopy";
import type { Order } from "../../types/order";
import type { ReleaseUnit } from "../../types/releaseUnit";

/** Clayton, 7 Dec 2026 (backend #411, the one cancel path). A cancelled order
 * takes no change. What a person still needs on its page:
 *  - which of its lines stayed in a batch already pushed out (the void records
 *    the cancel against such a batch and the line stays), read-only;
 *  - a push to DocketManager left unsettled (needs a person / releasing) when
 *    the order was cancelled: the server takes "It is there: record the
 *    number" or "It is not there" with a reason, audited (L11: never strand a
 *    real task). */

export const SETTLE_REASON_MIN = 3;

/** A production unit's name as the floor says it: a gang batch by its number. */
export function productionName(unit: Pick<ReleaseUnit, "formation" | "ordinal" | "reference">): string {
  return unit.formation === "gang" ? `batch ${unit.ordinal}` : `job ${unit.reference}`;
}

function orderLineIds(order: Pick<Order, "line_items">): Set<string> {
  return new Set(order.line_items.map((li) => li.id));
}

function carriesOrder(unit: ReleaseUnit, lines: Set<string>): number {
  return unit.line_item_ids.filter((id) => lines.has(id)).length;
}

/** Past push-out: a Docket number is recorded, or the unit was released. */
function pushedOut(unit: ReleaseUnit): boolean {
  return !!dmOrderNumber(unit) || unit.release_state === "released";
}

/** One read-only sentence per pushed batch still carrying this order's lines. */
export function pushedLeftoverSentences(order: Pick<Order, "line_items" | "release_units">): string[] {
  const lines = orderLineIds(order);
  return (order.release_units ?? [])
    .filter((u) => u.kind === "production" && !u.cancelled_at && pushedOut(u))
    .map((u) => ({ u, n: carriesOrder(u, lines) }))
    .filter(({ n }) => n > 0)
    .map(({ u, n }) => {
      const docket = dmOrderNumber(u)?.value;
      const what = n === 1 ? "Its line is" : `${n} of its lines are`;
      return `${what} still in ${productionName(u)}, already pushed out${docket ? ` (Docket ${docket})` : ""}.`;
    });
}

/** The production units of this order whose push was left unsettled. */
export function unsettledUnits(order: Pick<Order, "line_items" | "release_units">): ReleaseUnit[] {
  const lines = orderLineIds(order);
  return (order.release_units ?? []).filter((u) => unitNeedsHuman(u) && carriesOrder(u, lines) > 0);
}

export function SettlePushOnCancelled({
  unitId,
  name,
  onSettled,
}: {
  unitId: string;
  name: string;
  onSettled: () => Promise<void> | void;
}) {
  const [reason, setReason] = useState("");
  const [number, setNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ kind: "done" | "refused"; text: string } | null>(null);
  const reasonOk = reason.trim().length >= SETTLE_REASON_MIN;

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    setResult(null);
    try {
      await action();
      setResult({ kind: "done", text: done });
      await onSettled();
    } catch (e) {
      setResult({ kind: "refused", text: e instanceof Error ? e.message : "Refused." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 rounded-md border border-purple-300 bg-purple-50 p-3 text-sm" data-testid="settle-on-cancelled">
      <p>
        The push of {name} to DocketManager was not settled when the order was cancelled. Check
        DocketManager, then say what you found and why.
      </p>
      <label className="block">
        <span className="text-gray-600">Reason (shows with your name)</span>
        <input
          aria-label="Reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="mt-1 block w-full rounded border border-gray-300 px-2 py-1"
          data-testid="settle-reason"
        />
      </label>
      {!reasonOk ? (
        <p className="text-gray-600" data-testid="settle-reason-hint">
          Add a reason ({SETTLE_REASON_MIN} characters or more).
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <input
          aria-label="DocketManager number"
          value={number}
          onChange={(e) => setNumber(e.target.value)}
          placeholder="DocketManager number"
          className="rounded border border-gray-300 px-2 py-1"
          data-testid="settle-number"
        />
        <button
          type="button"
          disabled={busy || !reasonOk || !number.trim()}
          onClick={() => void run(() => linkUnit(unitId, number.trim(), reason.trim()), `Recorded: ${name} is in DocketManager as ${number.trim()}.`)}
          className="rounded border border-gray-400 bg-white px-3 py-1 disabled:opacity-50"
          data-testid="settle-link"
        >
          It is there: record the number
        </button>
        <button
          type="button"
          disabled={busy || !reasonOk}
          onClick={() => void run(() => unitNotFound(unitId, reason.trim()), `Recorded: ${name} is not in DocketManager.`)}
          className="rounded border border-gray-400 bg-white px-3 py-1 disabled:opacity-50"
          data-testid="settle-not-found"
        >
          It is not there
        </button>
      </div>
      {result ? (
        <p role="status" className={result.kind === "done" ? "text-green-800" : "text-red-700"} data-testid="settle-result">
          {result.text}
        </p>
      ) : null}
    </div>
  );
}

/** The cancelled order's page: what stayed behind, and what still needs settling. */
export default function CancelledOrderLeftovers({ order, onChanged }: { order: Order; onChanged: () => Promise<void> | void }) {
  const leftovers = pushedLeftoverSentences(order);
  const unsettled = unsettledUnits(order);
  if (!leftovers.length && !unsettled.length) return null;
  return (
    <section className="space-y-2" aria-label="Left after the cancel" data-testid="cancelled-leftovers">
      {leftovers.map((s) => (
        <p key={s} className="text-sm text-gray-700" data-testid="pushed-leftover">
          {s}
        </p>
      ))}
      {unsettled.map((u) => (
        <SettlePushOnCancelled key={u.id} unitId={u.id} name={productionName(u)} onSettled={onChanged} />
      ))}
    </section>
  );
}
