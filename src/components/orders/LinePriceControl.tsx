import { useState } from 'react';
import { overrideLinePrice } from '../../api/orders';
import { canAnswerMoney, currentRoles } from '../../lib/roles';
import type { LineItem, LinePriceOverrideResult } from '../../types/order';

/** Price override on a placed order (Guardian 09:33 B, Clayton 09:34,
 * Guardian 09:46; 16 Dec 2026). A priced line's price per pack is changed by
 * the roles that hold pricing:answer (printer_admin, the desk), with a
 * reason, in two steps: Preview (the server answers old → new and writes
 * nothing) and Save. Every refusal (shipped, invoice month set, already in
 * DocketManager, unpriced, the same price) is the server's sentence, shown
 * as it is. The tax is not recalculated, and the preview says so. No charge
 * or refund is made; a paid order gets a "payment to settle" task.
 *
 * Clayton 10:08 (Q3): on a shipped or invoiced order the button shows
 * disabled with the reason (``blocked``). A shop that turned "Allow price
 * override" off (``enabled`` false) is offered no control. */

export const PRICE_REASON_MIN = 3;

/** "12.50" for a typed price, or null when it is not money 0 or more. */
export function priceAmount(typed: string): string | null {
  const text = typed.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  return Number(text).toFixed(2);
}

const dollars = (value: number) => `$${Number(value).toFixed(2)}`;

export default function LinePriceControl({
  orderId,
  item,
  cancelled = false,
  enabled = true,
  blocked = null,
  roles = currentRoles(),
  onChanged,
}: {
  orderId: string;
  item: LineItem;
  cancelled?: boolean;
  /** The shop's "Allow price override" (default on). */
  enabled?: boolean;
  /** Why this order's prices can't change (shipped, invoiced), or null. */
  blocked?: string | null;
  roles?: string[];
  onChanged: () => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [preview, setPreview] = useState<LinePriceOverrideResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  // A line with no price yet is priced from its hold, never here.
  if (!enabled || !canAnswerMoney(roles) || cancelled || item.unpriced || item.line_total == null) return null;
  if (blocked) {
    return (
      <div className="mt-2 space-y-1 text-xs" data-testid={`line-price-${item.id}`}>
        <button type="button" disabled className="font-medium text-gray-400" data-testid="line-price-open">
          Change price
        </button>
        <p className="text-gray-600" data-testid="line-price-blocked">
          {blocked}
        </p>
      </div>
    );
  }

  const money = priceAmount(amount);
  const ready = money !== null && reason.trim().length >= PRICE_REASON_MIN && !busy;

  function close() {
    setOpen(false);
    setPreview(null);
    setAmount('');
    setReason('');
  }

  async function send(confirm: boolean) {
    if (money === null) return;
    setBusy(true);
    setSaid(null);
    try {
      const result = await overrideLinePrice(orderId, item.id, { unit_price: money, reason: reason.trim(), confirm });
      if (confirm) {
        setSaid(`Saved. ${result.sentence}`);
        close();
        await onChanged();
      } else {
        setPreview(result);
      }
    } catch (e: unknown) {
      setPreview(null);
      setSaid(e instanceof TypeError ? 'No connection. Nothing was saved; try again.' : `Not saved: ${e instanceof Error ? e.message : 'refused'}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2 space-y-1 text-xs" data-testid={`line-price-${item.id}`}>
      {open ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1">
              New price a pack ($)
              <input
                inputMode="decimal"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setPreview(null);
                }}
                className="w-28 rounded border px-2 py-1"
                data-testid="line-price-amount"
              />
            </label>
            <label className="flex min-w-[200px] flex-1 flex-col gap-1">
              Why
              <input
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setPreview(null);
                }}
                placeholder="e.g. agreed discount with the hotel"
                className="rounded border px-2 py-1"
                data-testid="line-price-reason"
              />
            </label>
            <button type="button" disabled={!ready} onClick={() => void send(false)} className="rounded border px-3 py-1 font-medium disabled:opacity-50" data-testid="line-price-preview">
              {busy && !preview ? 'Checking…' : 'Preview'}
            </button>
            <button type="button" onClick={close} className="px-2 py-1 underline">
              Cancel
            </button>
          </div>
          {amount.trim() !== '' && money === null ? (
            <p className="text-gray-700">Enter the price in dollars, 0 or more (e.g. 12.50).</p>
          ) : null}
          {reason.trim().length < PRICE_REASON_MIN ? <p className="text-gray-700">Say why (3 characters or more).</p> : null}
          {preview ? (
            <div className="rounded border border-amber-200 bg-amber-50 p-2" data-testid="line-price-preview-result">
              <ul className="space-y-0.5">
                <li>
                  Price a pack: {dollars(preview.unit_price.before)} → {dollars(preview.unit_price.after)}
                </li>
                <li>
                  Line total: {dollars(preview.line_total.before)} → {dollars(preview.line_total.after)}
                </li>
                <li>
                  Subtotal: {dollars(preview.subtotal.before)} → {dollars(preview.subtotal.after)}
                </li>
                <li data-testid="line-price-tax">
                  Tax: {dollars(preview.tax_amount)}, unchanged{preview.tax_note ? ` (${preview.tax_note})` : ''}
                </li>
                <li>
                  Total: {dollars(preview.total.before)} → {dollars(preview.total.after)}
                </li>
              </ul>
              {preview.settle_sentence ? (
                <p className="mt-1 font-medium text-amber-800" data-testid="line-price-settle">
                  {preview.settle_sentence}
                </p>
              ) : null}
              <p className="mt-1">No charge or refund is made, and the buyer is not emailed; their order page shows the new price.</p>
              <button type="button" disabled={busy} onClick={() => void send(true)} className="mt-2 rounded bg-teak-dark px-3 py-1 font-medium text-white disabled:opacity-50" data-testid="line-price-save">
                {busy ? 'Saving…' : 'Save the price'}
              </button>
            </div>
          ) : null}
        </div>
      ) : (
        <button type="button" onClick={() => { setOpen(true); setSaid(null); }} className="font-medium text-teak-dark underline underline-offset-4" data-testid="line-price-open">
          Change price
        </button>
      )}
      {said ? (
        <p role="status" data-testid="line-price-result">
          {said}
        </p>
      ) : null}
    </div>
  );
}
