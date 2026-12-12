import { useState } from "react";
import { settleOrderTax } from "../../api/orders";
import { canSettleTax } from "../../lib/roles";
import type { Order, TaxSettlementWay } from "../../types/order";

/** Clayton, 7 Dec 2026 16:05: "a 'tax could not be calculated' hold clears
 * only when tax is settled: (a) a recalculation succeeds, or (b) a person
 * enters the tax amount, or (c) a person marks the order tax-exempt with a
 * reason. Each is audited. Never $0.00 silently." Shown on the staff order
 * page while any of the order's lines carries that hold. */

export const TAX_REASON_MIN = 3;

/** The open tax holds' detail, once ("tax could not be calculated: …"). */
export function openTaxHoldDetail(order: Pick<Order, "release_units">): string | null {
  for (const unit of order.release_units ?? []) {
    for (const hold of unit.holds ?? []) {
      if (hold.reason === "tax_not_calculated" && !hold.cleared_at) {
        return hold.detail ?? "tax could not be calculated";
      }
    }
  }
  return null;
}

/** "12.50" for a typed amount, or null when it is not money 0 or more. */
export function taxAmount(typed: string): string | null {
  const text = typed.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  return Number(text).toFixed(2);
}

export default function OrderTaxPanel({
  order,
  onChanged,
  canSettle = canSettleTax(),
}: {
  order: Pick<Order, "id" | "release_units">;
  onChanged: () => void;
  /** The server takes tax:settle (S2, Clayton's word 8 Dec 2026: the
   * admin's, never the desk's); others read only. */
  canSettle?: boolean;
}) {
  const [way, setWay] = useState<TaxSettlementWay | null>(null);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const detail = openTaxHoldDetail(order);
  if (detail === null) return null;

  const shortReason = reason.trim().length < TAX_REASON_MIN;
  const money = taxAmount(amount);
  const ready =
    way === "recalculate" ||
    (way === "enter" && money !== null && !shortReason) ||
    (way === "exempt" && !shortReason);

  async function settle() {
    if (!way) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await settleOrderTax(order.id, {
        way,
        ...(way === "enter" ? { amount: money ?? undefined } : {}),
        ...(way === "recalculate" ? {} : { reason: reason.trim() }),
      });
      setMessage(
        way === "exempt"
          ? "Marked tax-exempt; the hold is cleared."
          : `Tax is $${result.tax_amount}; the hold is cleared.`,
      );
      setWay(null);
      onChanged();
    } catch (exc) {
      setMessage(exc instanceof Error ? exc.message : "The tax could not be settled.");
    } finally {
      setBusy(false);
    }
  }

  const choice = (value: TaxSettlementWay, label: string) => (
    <button
      type="button"
      data-testid={`tax-way-${value}`}
      aria-pressed={way === value}
      onClick={() => {
        setWay(value);
        setMessage(null);
      }}
      className="rounded border px-3 py-1"
    >
      {label}
    </button>
  );

  return (
    <section id="order-tax" data-testid="order-tax" className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm">
      <h2 className="font-semibold">Tax to settle</h2>
      <p className="mt-1">
        This order was placed, but {detail}. It goes no further until the tax is settled one of these ways.
      </p>
      {canSettle ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {choice("recalculate", "Recalculate the tax")}
          {choice("enter", "Enter the tax")}
          {choice("exempt", "Tax-exempt")}
        </div>
      ) : (
        <p className="mt-2" data-testid="tax-ask-admin">
          Ask a shop admin to settle the tax.
        </p>
      )}
      {way === "enter" ? (
        <label className="mt-2 block">
          Tax amount ($)
          <input
            aria-label="Tax amount"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="ml-2 w-28 rounded border px-2 py-1"
          />
        </label>
      ) : null}
      {way === "enter" || way === "exempt" ? (
        <label className="mt-2 block">
          Why
          <input
            aria-label="Why"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={way === "exempt" ? "e.g. exemption certificate on file" : "e.g. from the state's rate table"}
            className="ml-2 min-w-[16rem] rounded border px-2 py-1"
          />
        </label>
      ) : null}
      {way ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="tax-settle"
            disabled={busy || !ready}
            onClick={() => settle().catch(() => undefined)}
            className="rounded border px-3 py-1 font-medium"
          >
            {way === "recalculate" ? "Recalculate now" : way === "enter" ? "Save the tax" : "Mark tax-exempt"}
          </button>
          {way === "enter" && amount.trim() !== "" && money === null ? (
            <span className="text-gray-700">Enter the tax in dollars, 0 or more (e.g. 12.50).</span>
          ) : null}
          {way !== "recalculate" && shortReason ? (
            <span className="text-gray-700">Say why (3 characters or more).</span>
          ) : null}
        </div>
      ) : null}
      {message ? (
        <p role="status" data-testid="tax-message" className="mt-2">
          {message}
        </p>
      ) : null}
    </section>
  );
}
