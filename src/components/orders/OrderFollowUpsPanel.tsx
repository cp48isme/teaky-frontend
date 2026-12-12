import { useState } from "react";
import { markFollowUpDone } from "../../api/orders";
import type { Order, OrderFollowUp } from "../../types/order";
import { useShopTimezone } from "../../contexts/ShopTimezoneContext";
import { shopLocale } from "../../lib/shopTime";

/** Clayton, 7 Dec 2026 15:40 (backend W6): "never move money automatically:
 * cancelling a paid order flags 'payment to settle' for staff and reminds them
 * to cancel in DocketManager by hand." Each task shows here until a person
 * closes it with a reason (3+ characters); nothing on the order moves money or
 * sends anything. Staff page only. */

export const FOLLOW_UP_REASON_MIN = 3;

const TITLES: Record<string, string> = {
  settle_payment: "Payment to settle",
  cancel_in_docketmanager: "Cancel in DocketManager",
  submit_shipment_information: "Submit shipment information",
};

export function followUpTitle(key: string): string {
  return TITLES[key] ?? "Task";
}

/** "Done 7 Dec: refunded by hand in Stripe", the day in the shop's zone; with
 * no zone the day is left out ("Done: refunded by hand in Stripe"). */
export function doneLine(task: Pick<OrderFollowUp, "done_at" | "done_reason">, tz: string | null = null): string {
  const day = task.done_at
    ? shopLocale(task.done_at, tz, "date", "en-GB", { day: "numeric", month: "short" })
    : null;
  const why = (task.done_reason ?? "").trim();
  return ["Done", day].filter(Boolean).join(" ") + (why ? `: ${why}` : "");
}

export default function OrderFollowUpsPanel({
  order,
  onChanged,
  canClose,
}: {
  order: Pick<Order, "id" | "follow_ups">;
  onChanged: () => void;
  /** Whether the viewer holds order:cancel (S2, Fable's read 7 Dec 2026):
   * the server refuses Mark done to anyone else, so it is not offered.
   * Required, no default (fails closed): the order page passes
   * canCancelOrders(). */
  canClose: boolean;
}) {
  const tasks = order.follow_ups ?? [];
  const [closing, setClosing] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shopTimezone = useShopTimezone();
  if (tasks.length === 0) return null;
  const short = reason.trim().length < FOLLOW_UP_REASON_MIN;

  async function close(key: string) {
    setBusy(true);
    setError(null);
    try {
      await markFollowUpDone(order.id, key, reason.trim());
      setClosing(null);
      setReason("");
      onChanged();
    } catch (exc) {
      setError(exc instanceof Error ? exc.message : "The task could not be closed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section data-testid="order-follow-ups" className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm">
      <h2 className="font-semibold">To do on this order</h2>
      <ul className="mt-2 space-y-2">
        {tasks.map((task) => (
          <li key={task.key} data-testid={`follow-up-${task.key}`} className="space-y-1">
            <div>
              <span className="font-medium">{followUpTitle(task.key)}.</span> {task.text}
            </div>
            {task.done ? (
              <div data-testid={`follow-up-done-${task.key}`} className="text-gray-700">
                {doneLine(task, shopTimezone)}
              </div>
            ) : !canClose ? null : closing === task.key ? (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  aria-label="Why it is done"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="What was done (e.g. refunded by hand in Stripe)"
                  className="min-w-[16rem] flex-1 rounded border px-2 py-1"
                />
                <button
                  type="button"
                  data-testid={`follow-up-close-${task.key}`}
                  disabled={busy || short}
                  onClick={() => close(task.key).catch(() => undefined)}
                  className="rounded border px-3 py-1"
                >
                  Mark done
                </button>
                <button type="button" onClick={() => setClosing(null)} className="underline">
                  Cancel
                </button>
                {short ? (
                  <span className="text-gray-700">Say what was done (3 characters or more).</span>
                ) : null}
              </div>
            ) : (
              <button
                type="button"
                data-testid={`follow-up-open-${task.key}`}
                onClick={() => {
                  setClosing(task.key);
                  setReason("");
                  setError(null);
                }}
                className="underline"
              >
                Mark done…
              </button>
            )}
          </li>
        ))}
      </ul>
      {error ? (
        <p role="alert" className="mt-2 text-red-700">
          {error}
        </p>
      ) : null}
    </section>
  );
}
