import { useEffect, useState } from "react";
import { finishCancelOrder } from "../../api/orders";
import { ApiError } from "../../api/client";
import { hasProductionRules } from "../../lib/roles";
import { keptBatchSentence } from "../../lib/cancelCopy";
import type { FinishCancelResult, Order, VoidedBatch } from "../../types/order";

/** "Finish cancelling" on a cancelled order's page (7 Dec 2026; backend
 * S4/L11, `POST /orders/{id}/finish-cancel`, permission production:rules).
 * An order cancelled before the one cancel path kept parts of it live: a line
 * in an open batch, a live group, an open hold, a pending proof, no cancel
 * time. The plan call (confirm false) writes nothing; this shows it in words —
 * which batches the line leaves, which keep it and why, the holds closed and
 * the proofs withdrawn — takes a reason, and on Finish cancelling sends the
 * same request with confirm true, then shows what the server answered.
 *
 * Rendered only for a role holding production:rules; a read-only sign-in
 * never fetches the plan. Nothing left to finish (or a 409 on the plan call)
 * renders no control. A batch that keeps the line is still named, read-only
 * (Fable on #434): after Cancel Order or a void this is where the person
 * reads that the sheet still carries the line, and why. */

export const FINISH_REASON_MIN = 3;
export const FINISH_REASON_MAX = 1000;

function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

function linesWord(n: number): string {
  return n === 1 ? "Its line" : `${n} of its lines`;
}

/** The server's own rule for "nothing is left" (behaviours_service
 * finish_cancel): a batch that keeps the line is not something left to do. */
export function somethingLeft(result: Pick<FinishCancelResult, "plan" | "cancelled_at_set">): boolean {
  const { plan } = result;
  return (
    result.cancelled_at_set ||
    plan.left_batches.length > 0 ||
    plan.units_cancelled.length > 0 ||
    plan.holds_closed > 0 ||
    plan.proofs_withdrawn > 0
  );
}

export function leavesSentence(batch: VoidedBatch, done: boolean): string {
  const verb = batch.lines_left === 1 ? (done ? "left" : "leaves") : done ? "left" : "leave";
  return `${linesWord(batch.lines_left)} ${verb} batch ${batch.batch_number}.`;
}

/** The plan (or what was done) in words, one sentence per part. */
export function planSentences(result: Pick<FinishCancelResult, "plan" | "cancelled_at_set">, done: boolean): string[] {
  const { plan } = result;
  const out: string[] = [];
  out.push(...plan.left_batches.map((b) => leavesSentence(b, done)));
  out.push(...plan.recorded_against_pushed.map(keptBatchSentence));
  if (plan.units_cancelled.length > 0) {
    const n = plan.units_cancelled.length;
    out.push(
      `${n} ${plural(n, "group or job", "groups and jobs")} ${done ? (n === 1 ? "was" : "were") : n === 1 ? "is" : "are"} cancelled, so the pool never offers its lines again.`,
    );
  }
  if (plan.holds_closed > 0) {
    const n = plan.holds_closed;
    out.push(`${n} open ${plural(n, "hold", "holds")} ${done ? (n === 1 ? "was" : "were") : n === 1 ? "is" : "are"} closed.`);
  }
  if (plan.proofs_withdrawn > 0) {
    const n = plan.proofs_withdrawn;
    out.push(`${n} pending ${plural(n, "proof", "proofs")} ${done ? (n === 1 ? "was" : "were") : n === 1 ? "is" : "are"} withdrawn.`);
  }
  if (result.cancelled_at_set) {
    out.push(
      done
        ? "The cancel time was never recorded; it was set to now."
        : "The cancel time was never recorded; it is set to now.",
    );
  }
  return out;
}

function isNothingLeft(e: unknown): boolean {
  return e instanceof ApiError && (e.status === 409 || e.status === 403 || e.status === 404);
}

export default function FinishCancelControl({
  order,
  onChanged,
  canAct = hasProductionRules(),
}: {
  order: Pick<Order, "id" | "status">;
  onChanged: () => Promise<void> | void;
  /** Holds production:rules; defaults to the signed-in roles. */
  canAct?: boolean;
}) {
  const cancelled = order.status === "cancelled";
  const [plan, setPlan] = useState<FinishCancelResult | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<FinishCancelResult | null>(null);
  const [refused, setRefused] = useState<string | null>(null);

  useEffect(() => {
    if (!cancelled || !canAct) return;
    let live = true;
    finishCancelOrder(order.id, { reason: "showing the plan", confirm: false })
      .then((r) => {
        if (live) setPlan(r);
      })
      .catch((e: unknown) => {
        if (!live || isNothingLeft(e)) return;
        setLoadError(e instanceof Error ? e.message : "The plan could not be read.");
      });
    return () => {
      live = false;
    };
  }, [order.id, cancelled, canAct]);

  if (!cancelled || !canAct) return null;

  if (answer) {
    return (
      <section
        className="space-y-2 rounded-md border border-green-300 bg-green-50 p-3 text-sm"
        aria-label="Finish cancelling"
        data-testid="finish-cancel-answer"
      >
        <p role="status" className="font-medium text-green-800">
          {answer.applied ? "Cancelling finished." : "Nothing was applied."}
        </p>
        <ul className="list-disc space-y-1 pl-5">
          {planSentences(answer, true).map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </section>
    );
  }

  if (loadError) {
    return (
      <p className="text-sm text-red-700" data-testid="finish-cancel-load-error">
        What is left of this cancel could not be read: {loadError}
      </p>
    );
  }

  if (!plan) return null;
  if (!somethingLeft(plan)) {
    if (!plan.plan.recorded_against_pushed.length) return null;
    return (
      <section className="space-y-1 text-sm text-gray-700" aria-label="Kept on a closed batch" data-testid="finish-cancel-kept">
        {plan.plan.recorded_against_pushed.map((b) => (
          <p key={b.unit_id}>{keptBatchSentence(b)}</p>
        ))}
      </section>
    );
  }

  const trimmed = reason.trim();
  const reasonOk = trimmed.length >= FINISH_REASON_MIN && trimmed.length <= FINISH_REASON_MAX;

  async function finish() {
    setBusy(true);
    setRefused(null);
    try {
      const result = await finishCancelOrder(order.id, { reason: trimmed, confirm: true });
      setAnswer(result);
      await onChanged();
    } catch (e) {
      setRefused(e instanceof Error ? e.message : "Refused.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm"
      aria-label="Finish cancelling"
      data-testid="finish-cancel"
    >
      <p className="font-medium">
        This order was cancelled, but parts of it are still live. Finishing the cancel will:
      </p>
      <ul className="list-disc space-y-1 pl-5" data-testid="finish-cancel-plan">
        {planSentences(plan, false).map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      <label className="block">
        <span className="text-gray-600">Reason (shows with your name)</span>
        <input
          aria-label="Reason"
          value={reason}
          maxLength={FINISH_REASON_MAX}
          onChange={(e) => setReason(e.target.value)}
          className="mt-1 block w-full rounded border border-gray-300 px-2 py-1"
          data-testid="finish-cancel-reason"
        />
      </label>
      {!reasonOk ? (
        <p className="text-gray-600">Add a reason ({FINISH_REASON_MIN} characters or more).</p>
      ) : null}
      <button
        type="button"
        disabled={busy || !reasonOk}
        onClick={() => void finish()}
        className="rounded border border-gray-400 bg-white px-3 py-1 disabled:opacity-50"
        data-testid="finish-cancel-confirm"
      >
        Finish cancelling
      </button>
      {refused ? (
        <p role="status" className="text-red-700" data-testid="finish-cancel-refused">
          {refused}
        </p>
      ) : null}
    </section>
  );
}
