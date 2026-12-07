import type { Order } from "../../types/order";
import type { OrderDetailsForm } from "../../hooks/orders/useOrderDetailsForm";
import OrderTagsSection from "../production/OrderTagsSection";
import { shippedWithoutTracking } from "../../lib/orderShipping";

interface Props {
  order: Order;
  form: OrderDetailsForm;
}

/** The Details card (the design note's notes concern, the split, review
 * 19 Nov 2026, item 12): RGI order number, tracking number, tags, notes,
 * Save and the order summary download (Clayton, 7 Dec 2026: "Rename the
 * in-app invoice PDF to 'Order summary'"). The tracking number can be copied
 * (a Taylor order's shipment is reported in Taylor by a person) and cleared;
 * shipped without one, the order says "No tracking". */
export default function OrderDetailsPanel({ order, form }: Props) {
  const {
    trackingNumber,
    setTrackingNumber,
    rgiOrderNumber,
    setRgiOrderNumber,
    staffNote,
    setStaffNote,
    handleSaveDetails,
    handleSaveTags,
    downloadingInvoice,
    handleDownloadInvoice,
  } = form;
  return (
    <div className="rounded-lg border bg-white p-4 space-y-3">
      <h3 className="font-medium text-gray-900">Details</h3>
      <div>
        <label
          className="block text-xs font-medium text-gray-500"
          title="RGI's own order number for this job. Orders without one are listed under “Missing RGI order #”."
        >
          RGI order #
        </label>
        <input
          type="text"
          value={rgiOrderNumber}
          onChange={(e) => setRgiOrderNumber(e.target.value)}
          maxLength={100}
          placeholder="not yet assigned"
          className="mt-1 block w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-500" htmlFor="order-tracking">
          Tracking Number
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id="order-tracking"
            type="text"
            value={trackingNumber}
            onChange={(e) => setTrackingNumber(e.target.value)}
            className="block w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
          />
          {(order.tracking_number ?? "").trim() && (
            <button
              type="button"
              data-testid="copy-tracking"
              onClick={() => void navigator.clipboard?.writeText((order.tracking_number ?? "").trim())}
              className="rounded border border-gray-300 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              Copy
            </button>
          )}
        </div>
        {shippedWithoutTracking(order) && (
          <p data-testid="no-tracking" className="mt-1 text-xs font-medium text-amber-700">
            No tracking
          </p>
        )}
        {order.channel === "taylor" && (order.tracking_number ?? "").trim() && (
          <p data-testid="report-in-taylor" className="mt-1 text-xs text-gray-600">
            Report the shipment in Taylor: copy this number into the Taylor order.
            Teaky never changes anything in Taylor.
          </p>
        )}
      </div>
      <OrderTagsSection tags={order.tags ?? []} onSave={handleSaveTags} />
      {/* Clayton, 7 Dec 2026 ("1 (b)"): the customer's own note is theirs and
          shown as they wrote it; staff write in the internal note, which the
          customer never sees. */}
      <div data-testid="customer-note">
        <div className="block text-xs font-medium text-gray-500">Customer's note</div>
        <p className="mt-1 text-sm text-gray-700 whitespace-pre-wrap">
          {order.notes?.trim() ? order.notes : "None"}
        </p>
      </div>
      <div>
        <label htmlFor="staff-note" className="block text-xs font-medium text-gray-500">
          Internal note (staff only)
        </label>
        <textarea
          id="staff-note"
          value={staffNote}
          onChange={(e) => setStaffNote(e.target.value)}
          rows={2}
          maxLength={2000}
          className="mt-1 block w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
        />
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={handleSaveDetails}
          className="rounded bg-teak-dark px-3 py-1.5 text-xs font-medium text-white hover:bg-teak"
        >
          Save
        </button>
        <button
          onClick={handleDownloadInvoice}
          disabled={downloadingInvoice}
          className="rounded border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          {downloadingInvoice ? "Downloading..." : "Download order summary"}
        </button>
      </div>
    </div>
  );
}
