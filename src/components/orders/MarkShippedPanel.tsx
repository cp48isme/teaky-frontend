import { useState } from "react";
import { markOrderShipped } from "../../api/orders";
import { useAction } from "../../hooks/useAction";
import { markShippedBlocked, markShippedOffered } from "../../lib/orderShipping";
import type { Order } from "../../types/order";

interface Props {
  order: Order;
  onShipped: (order: Order) => void;
}

/** Mark shipped (Clayton, 7 Dec 2026 15:55): the tracking number, or without
 * one a reason. The one place "shipped" is set by hand, for every order, and
 * the only one for a channel order. Teaky writes nothing to Taylor. */
export default function MarkShippedPanel({ order, onShipped }: Props) {
  const [open, setOpen] = useState(false);
  const [tracking, setTracking] = useState("");
  const [reason, setReason] = useState("");
  const ship = useAction(
    "Mark shipped",
    (id: string) =>
      markOrderShipped(id, {
        tracking_number: tracking.trim() || undefined,
        reason: reason.trim() || undefined,
      }),
    { success: "Order marked shipped" },
  );
  if (!markShippedOffered(order)) return null;
  const blocked = markShippedBlocked(order, tracking, reason);
  const existing = (order.tracking_number ?? "").trim();

  const submit = async () => {
    if (blocked) return;
    const updated = await ship.run(order.id);
    if (!updated) return;
    onShipped(updated);
    setOpen(false);
    setTracking("");
    setReason("");
  };

  if (!open) {
    return (
      <button
        type="button"
        data-testid="mark-shipped-open"
        onClick={() => setOpen(true)}
        className="rounded-md bg-teak-dark px-3 py-1.5 text-xs font-medium text-white hover:bg-teak"
      >
        Mark shipped…
      </button>
    );
  }
  return (
    <div data-testid="mark-shipped" className="w-full space-y-2 rounded-md border border-gray-200 p-3">
      <label className="block text-xs font-medium text-gray-500">
        Tracking number{existing ? ` (on the order: ${existing})` : ""}
        <input
          aria-label="Tracking number"
          value={tracking}
          onChange={(e) => setTracking(e.target.value)}
          maxLength={100}
          className="mt-1 block w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
        />
      </label>
      {!existing && !tracking.trim() && (
        <label className="block text-xs font-medium text-gray-500">
          No tracking? Say why
          <input
            aria-label="Reason for no tracking"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            placeholder="e.g. picked up by the hotel's driver"
            className="mt-1 block w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
          />
        </label>
      )}
      {blocked && (
        <p data-testid="mark-shipped-why" className="text-xs text-gray-600">
          {blocked}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          data-testid="mark-shipped-send"
          onClick={() => void submit()}
          disabled={Boolean(blocked) || ship.pending}
          className="rounded-md bg-teak-dark px-3 py-1.5 text-xs font-medium text-white hover:bg-teak disabled:opacity-50"
        >
          Mark shipped
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
