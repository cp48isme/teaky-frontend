import { useCallback, useEffect, useRef, useState } from "react";
import { finishCancelOrder } from "../../api/orders";
import { ApiError } from "../../api/client";
import { hasProductionRules } from "../../lib/roles";
import { keptBatchSentence } from "../../lib/cancelCopy";
import type { FinishCancelResult, Order, VoidedBatch } from "../../types/order";

/** "Finish cancelling" on a cancelled order's page (7 Dec 2026; backend
 * S4/L11, `POST /orders/{id}/finish-cancel`, permission production:rules).
 * An order cancelled before the one cancel path kept parts of it live: a line
 * in an open batch, a live group, an open hold, a pending proof, no cancel
 * time. The plan call (confirm false, no reason) writes nothing; this shows
 * it in words — which batches the line leaves, which keep it and why, the
 * holds closed and the proofs withdrawn — takes a reason, and on Finish
 * cancelling sends confirm true, then shows what the server answered.
 *
 * Fable on fe #204: the plan takes the shop's batching lock (and can wait up
 * to 5 s behind a Taylor placement), so it is never read on page load: the
 * person asks ("What is left of this cancel?"), or it is read once straight
 * after a cancel made on this page. Only the server's `nothing_left` means
 * nothing is left; a busy lock and a refusal are said in words. A batch that
 * kept the line is named with why (Fable on #434). Rendered only for a role
 * holding production:rules; a read-only sign-in never calls the route. */

export const FINISH_REASON_MIN = 3;
export const FINISH_REASON_MAX = 1000;

function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

function linesWord(n: number): string {
  return n === 1 ? "Its line" : `${n} of its lines`;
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

export const BUSY_TEXT = "Batching is busy; try again.";

/** The plan call's failure in words: a busy batching lock (409, the
 * server's "Batching is busy …") asks for a retry; anything else is the
 * server's own refusal. */
export function planFailureText(e: unknown): string {
  if (e instanceof ApiError && e.status === 409 && /^Batching is busy/.test(e.message)) return BUSY_TEXT;
  return e instanceof Error && e.message ? e.message : "What is left of this cancel could not be read.";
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
  const [reading, setReading] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<FinishCancelResult | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  // A cancel made on this page: the order was live when this mounted (or
  // since) and is cancelled now. The plan is read once then, never on load.
  const wasLive = useRef(!cancelled);

  const readPlan = useCallback(async () => {
    setReading(true);
    setLoadError(null);
    try {
      setPlan(await finishCancelOrder(order.id, { confirm: false }));
    } catch (e) {
      setLoadError(planFailureText(e));
    } finally {
      setReading(false);
    }
  }, [order.id]);

  useEffect(() => {
    if (!cancelled) {
      wasLive.current = true;
      return;
    }
    if (wasLive.current && canAct) {
      wasLive.current = false;
      void readPlan();
    }
  }, [cancelled, canAct, readPlan]);

  if (!cancelled || !canAct) return null;

  if (answer) {
    return (
      <section
        className="space-y-2 rounded-md border border-[color:var(--sg-shared-ok-panel-line,var(--color-green-300))] bg-[color:var(--sg-shared-ok-panel,var(--color-green-50))] p-3 text-sm"
        aria-label="Finish cancelling"
        data-testid="finish-cancel-answer"
      >
        <p role="status" className="font-medium text-[color:var(--sg-shared-ok-ink,var(--color-green-800))]">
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

  const ask = (
    <button
      type="button"
      disabled={reading}
      onClick={() => void readPlan()}
      className="rounded border border-[color:var(--sg-shared-button-line,var(--color-gray-400))] bg-[color:var(--sg-shared-button,var(--color-white))] px-3 py-1 text-sm disabled:opacity-50"
      data-testid="finish-cancel-ask"
    >
      What is left of this cancel?
    </button>
  );

  if (!plan || loadError) {
    return (
      <section className="space-y-2 text-sm" aria-label="Finish cancelling" data-testid="finish-cancel-ask-section">
        {ask}
        {loadError ? (
          <p role="status" className="text-[color:var(--sg-shared-danger,var(--color-red-700))]" data-testid="finish-cancel-load-error">
            {loadError}
          </p>
        ) : null}
      </section>
    );
  }

  if (plan.nothing_left) {
    return (
      <section className="space-y-1 text-sm text-[color:var(--sg-shared-muted-2,var(--color-gray-700))]" aria-label="Kept on a closed batch" data-testid="finish-cancel-kept">
        <p data-testid="finish-cancel-nothing-left">Nothing is left to cancel on this order.</p>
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
      className="space-y-2 rounded-md border border-[color:var(--sg-shared-warn-panel-line,var(--color-amber-300))] bg-[color:var(--sg-shared-warn-panel,var(--color-amber-50))] p-3 text-sm"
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
        <span className="text-[color:var(--sg-shared-muted,var(--color-gray-600))]">Reason (shows with your name)</span>
        <input
          aria-label="Reason"
          value={reason}
          maxLength={FINISH_REASON_MAX}
          onChange={(e) => setReason(e.target.value)}
          className="mt-1 block w-full rounded border border-[color:var(--sg-shared-input-line,var(--color-gray-300))] px-2 py-1"
          data-testid="finish-cancel-reason"
        />
      </label>
      {!reasonOk ? (
        <p className="text-[color:var(--sg-shared-muted,var(--color-gray-600))]">Add a reason ({FINISH_REASON_MIN} characters or more).</p>
      ) : null}
      <button
        type="button"
        disabled={busy || !reasonOk}
        onClick={() => void finish()}
        className="rounded border border-[color:var(--sg-shared-button-line,var(--color-gray-400))] bg-[color:var(--sg-shared-button,var(--color-white))] px-3 py-1 disabled:opacity-50"
        data-testid="finish-cancel-confirm"
      >
        Finish cancelling
      </button>
      {refused ? (
        <p role="status" className="text-[color:var(--sg-shared-danger,var(--color-red-700))]" data-testid="finish-cancel-refused">
          {refused}
        </p>
      ) : null}
    </section>
  );
}
