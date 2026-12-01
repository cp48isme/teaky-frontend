import { useState } from "react";
import type { Order, ShippingAddress } from "../../types/order";
import type { TrackingInfo } from "../../types/shipping";
import { updateOrder } from "../../api/orders";
import { isShadowReader } from "../../lib/roles";
import InPlaceEdit from "./InPlaceEdit";

interface Props {
  order: Order;
  trackingInfo: TrackingInfo | null;
  /** C3 (1 Dec 2026): the ship-to edited in place; the refreshed order comes back. */
  onOrderChanged?: (order: Order) => void;
  readOnly?: boolean;
}

const FIELDS: Array<[keyof ShippingAddress, string]> = [
  ["name", "Name"],
  ["attention", "Attention"],
  ["line1", "Address line 1"],
  ["line2", "Address line 2"],
  ["city", "City"],
  ["state", "State"],
  ["postal_code", "ZIP"],
  ["phone", "Phone"],
];

/** Shipping address and, when there is a tracking number, the carrier's
 * status (the split, review 19 Nov 2026, item 12). The ship-to is edited
 * where it is shown (C3, 1 Dec 2026): one audit row, before and after. */
export default function OrderShippingPanel({ order, trackingInfo, onOrderChanged, readOnly = isShadowReader() }: Props) {
  const [draft, setDraft] = useState<ShippingAddress>({ ...order.shipping_address });
  const save = async (why: string) => {
    const updated = await updateOrder(order.id, { shipping_address: draft, why });
    onOrderChanged?.(updated);
    setDraft({ ...updated.shipping_address });
  };
  return (
    <div className="rounded-lg border bg-white p-4" data-testid="order-shipping">
      <h3 className="font-medium text-gray-900">Shipping Address</h3>
      <div className="mt-2 text-sm text-gray-600 space-y-1" data-testid="ship-to-value">
        <p>{order.shipping_address.name}</p>
        <p>{order.shipping_address.line1}</p>
        {order.shipping_address.line2 && <p>{order.shipping_address.line2}</p>}
        <p>
          {order.shipping_address.city}, {order.shipping_address.state}{" "}
          {order.shipping_address.postal_code}
        </p>
        {order.shipping_address.attention && (
          <p>Attention: {order.shipping_address.attention}</p>
        )}
        {order.shipping_address.phone && (
          <p>Phone: {order.shipping_address.phone}</p>
        )}
      </div>
      {onOrderChanged ? (
        <InPlaceEdit
          what="Ship-to"
          testId="ship-to"
          readOnly={readOnly}
          fields={
            <div className="grid gap-2 sm:grid-cols-2">
              {FIELDS.map(([key, label]) => (
                <label key={key} className="block text-xs font-medium text-gray-500">
                  {label}
                  <input
                    type="text"
                    value={(draft[key] as string | null | undefined) ?? ""}
                    onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                    className="mt-1 block w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
                    data-testid={`ship-to-${key}`}
                  />
                </label>
              ))}
            </div>
          }
          save={save}
        />
      ) : null}
      {/* Tracking Info */}
      {trackingInfo && (
        <div className="mt-4 border-t pt-3">
          <h4 className="text-sm font-medium text-gray-900">Tracking</h4>
          <div className="mt-1 text-xs text-gray-600 space-y-1">
            <p>
              Status: <span className="font-medium">{trackingInfo.status}</span>
            </p>
            {trackingInfo.carrier && <p>Carrier: {trackingInfo.carrier}</p>}
            {trackingInfo.estimated_delivery && (
              <p>
                Est. Delivery:{" "}
                {new Date(trackingInfo.estimated_delivery).toLocaleDateString()}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
