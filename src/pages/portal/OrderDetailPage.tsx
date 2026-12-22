import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { getMyOrder } from '../../api/orders';
import { getTrackingInfo } from '../../api/shipping';
import { useReorder, canReorder } from '../../hooks/useReorder';
import type { ReorderResult } from '../../hooks/useReorder';
import type { Order } from '../../types/order';
import type { TrackingInfo } from '../../types/shipping';
import Spinner from '../../components/ui/Spinner';
import { useAction } from '../../hooks/useAction';
import { humanize, countryName } from '../../lib/labels';
import { packQuantityLabel } from '../../lib/pricing';
import { isInvoiceOrder, FREIGHT_NOTE } from '../../lib/paymentTerms';
import { buyerGroupStatus, buyerGroupTitle, buyerGroups } from '../../lib/proofStatusCopy';
import type { LineItem } from '../../types/order';

const STATUS_STEPS = [
  'submitted',
  'pending_approval',
  'approved',
  'in_production',
  'shipped',
  'delivered',
  'completed',
];

const STATUS_COLORS: Record<string, string> = {
  submitted: 'bg-blue-100 text-blue-800',
  pending_approval: 'bg-yellow-100 text-yellow-800',
  approved: 'bg-green-100 text-green-800',
  in_production: 'bg-purple-100 text-purple-800',
  shipped: 'bg-teal-100 text-teal-800',
  delivered: 'bg-teal-100 text-teal-800',
  completed: 'bg-gray-100 text-gray-800',
  cancelled: 'bg-red-100 text-red-800',
};

/** Deploy 5 (Clayton's yes, 8 Dec 2026 (morning list, item 3), tier 4): a cancelled order shows the buyer no
 * live proof state. A line that needed a proof reads "not needed — the order
 * was cancelled"; an approved proof stays approved. */
export const BUYER_PROOF_ORDER_CANCELLED = 'not needed — the order was cancelled';

export function buyerProof(orderStatus: string, proofStatus: string | null | undefined): { words: string; className: string } {
  if (proofStatus === 'approved') return { words: 'approved', className: 'text-green-600' };
  if (orderStatus === 'cancelled') return { words: BUYER_PROOF_ORDER_CANCELLED, className: 'text-gray-500' };
  return { words: proofStatus ?? '', className: proofStatus === 'rejected' ? 'text-red-600' : 'text-yellow-600' };
}

/** Clayton, 22 Dec 2026 (item 5): "'Proof: pending' is hidden while the
 * notice shows" (the order-level notice: every job on the order closed). */
function LineRow({ item, orderStatus, notGoingToProduction }: { item: LineItem; orderStatus: string; notGoingToProduction: boolean }) {
  const proof = buyerProof(orderStatus, item.proof_status);
  const showProof = item.needs_proof && !(notGoingToProduction && item.proof_status === 'pending');
  return (
            <div key={item.id} className="flex items-center justify-between rounded-lg border bg-white p-4">
              <div>
                <p className="font-medium text-gray-900">{item.product_name}</p>
                <div className="mt-1 flex gap-3 text-xs text-gray-500">
                  <span>{packQuantityLabel(item.quantity, item.pack_size ?? 1)}</span>
                  {item.price_option && <span>{item.price_option}</span>}
                {item.size && <span>Size: {item.size}</span>}
                  {item.color && <span>Color: {item.color}</span>}
                  {showProof && (
                    <span className={proof.className} data-testid="line-proof">
                      Proof: {proof.words}
                    </span>
                  )}
                </div>
                {item.artwork_disposition === 'reuse_unchanged' && (
                  <p className="mt-1 text-xs text-gray-600">Artwork: reprint unchanged — no proof</p>
                )}
                {item.artwork_disposition === 'changes_new_proof' && (
                  <p className="mt-1 text-xs text-gray-600">
                    Artwork: changes — new proof required
                    {item.artwork_change_note ? `: ${item.artwork_change_note}` : ''}
                  </p>
                )}
              </div>
              <p className="font-medium text-gray-900">
                {item.line_total == null || item.unpriced ? 'unpriced' : `$${Number(item.line_total).toFixed(2)}`}
              </p>
            </div>
  );
}

export default function OrderDetailPage() {
  const { slug, orderId } = useParams<{ slug: string; orderId: string }>();
  const { reorder, reordering } = useReorder();
  // The page shows what was added and what was skipped; the region speaks only on failure.
  const reorderAction = useAction('Reorder', (o: Order) => reorder(o), { success: false });
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [reordered, setReordered] = useState<ReorderResult | null>(null);
  const [trackingData, setTrackingData] = useState<TrackingInfo | null>(null);

  useEffect(() => {
    if (!slug || !orderId) return;
    getMyOrder(slug, orderId)
      .then((o) => {
        setOrder(o);
        if (o.tracking_number) {
          getTrackingInfo(o.tracking_number).then(setTrackingData).catch(() => {});
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [slug, orderId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner className="h-8 w-8 text-teak-dark" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-20 text-center">
        <p className="text-gray-500">Order not found.</p>
      </div>
    );
  }

  // Clayton, 22 Dec 2026 (item 5): every job on the order closed (the API
  // sends the order-level production_notice only then): the page shows the
  // notice and drops the status reading and the step tracker; Reorder stays.
  // Only some jobs closed: no order-level notice, so the status and tracker
  // stay and only the closed group reads its notice (Q5, Clayton, 22 Dec
  // 2026: a fully closed order drops the pill and tracker; a partly closed one
  // keeps them). On a partly closed order the page can therefore read
  // "In production" beside one group's "Not going to production"; both are
  // true, the first of the order and the second of that group.
  const notGoingToProduction = Boolean(order.production_notice);

  const currentStepIndex = order.status === 'cancelled'
    ? -1
    : STATUS_STEPS.indexOf(order.status);

  return (
    <div className="mx-auto max-w-4xl px-6 py-8">
      <Link to={`/p/${slug}/orders`} className="text-sm text-teak-dark hover:text-teak">
        &larr; Back to orders
      </Link>

      <div className="mt-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">{order.order_number}</h1>
        {!notGoingToProduction && (
        <div className="flex items-center gap-2" data-testid="order-status-reading">
          {order.production_status && (
            <span className="rounded-full bg-purple-50 px-3 py-1 text-xs font-medium text-purple-700">
              {humanize(order.production_status)}
            </span>
          )}
          <span
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              STATUS_COLORS[order.status] || 'bg-gray-100 text-gray-800'
            }`}
          >
            {humanize(order.status)}
          </span>
        </div>
        )}
      </div>

      {/* 16 Dec 2026 14:06 (ruling 3b (c)): a person closed the order's
          failed release; the hotel reads the server's sentence, never
          "closed". Guardian 22 Dec 2026 08:40 item 7: the text is the API's
          production_notice as sent, not a frontend copy. */}
      {order.production_notice && (
        <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900" data-testid="buyer-production-notice">
          {order.production_notice}
        </p>
      )}

      {/* Your reference */}
      <div className="mt-4 rounded-lg border bg-white p-4 text-sm">
        <div className="flex justify-between">
          <span className="text-gray-500">PO number or reference</span>
          <span className={order.po_number ? 'font-medium text-gray-900' : 'text-gray-400'}>
            {order.po_number || 'none given'}
          </span>
        </div>
        {order.proof_email && (
          <div className="mt-2 flex justify-between border-t pt-2">
            <span className="text-gray-500">Proofs go to</span>
            <span className="font-medium text-gray-900">
              {order.proof_email}
              {order.proof_cc_email && (
                <span className="font-normal text-gray-500"> (copy to {order.proof_cc_email})</span>
              )}
            </span>
          </div>
        )}
        {order.notes && (
          <div className="mt-2 border-t pt-2">
            <p className="text-gray-500">Your notes</p>
            <p className="mt-1 whitespace-pre-line text-gray-900">{order.notes}</p>
          </div>
        )}
      </div>

      {/* Reorder: any order that was not cancelled, at today's price */}
      {canReorder(order) && (
        <div className="mt-4">
          {reordered ? (
            <div className="rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm">
              <div className="flex items-center gap-3">
                <span className="text-green-700">
                  {reordered.added} item{reordered.added !== 1 && 's'} added to your cart at today's prices.
                </span>
                <Link
                  to={`/p/${slug}/cart`}
                  className="font-medium text-teak-dark hover:text-teak"
                >
                  View Cart
                </Link>
              </div>
              {reordered.skipped.length > 0 && (
                <p className="mt-1 text-yellow-700">
                  Not added (no longer in the catalog): {reordered.skipped.join(', ')}
                </p>
              )}
            </div>
          ) : (
            <button
              onClick={async () => {
                if (!order) return;
                const result = await reorderAction.run(order);
                if (result) setReordered(result);
              }}
              disabled={reordering}
              className="rounded-md bg-teak-dark px-4 py-2 text-sm font-medium text-white hover:bg-teak disabled:opacity-50"
            >
              {reordering ? 'Adding to Cart...' : 'Reorder'}
            </button>
          )}
        </div>
      )}

      {/* Status Timeline */}
      {order.status !== 'cancelled' && !notGoingToProduction && (
        <div className="mt-6 flex gap-1" data-testid="order-step-tracker">
          {STATUS_STEPS.map((step, i) => (
            <div
              key={step}
              className={`h-2 flex-1 rounded-full ${
                i <= currentStepIndex ? 'bg-teak-dark' : 'bg-gray-200'
              }`}
            />
          ))}
        </div>
      )}

      {/* Items — one section per shipment group (RGI build plan group B: the
          group's proof status, in the buyer's words), or the flat list when
          the order has no groups yet. */}
      <div className="mt-8">
        {buyerGroups(order.release_units, order.line_items).length > 0 ? (
          buyerGroups(order.release_units, order.line_items).map(({ unit, lines }, _i, all) => (
            <section key={unit.id} className="mt-6 first:mt-0" data-testid="buyer-group">
              <h2 className="text-lg font-semibold text-gray-900">
                {buyerGroupTitle(unit, all.length)}
                {all.length > 1 && (
                  <span className="ml-2 text-sm font-normal text-gray-500">ships and is invoiced separately</span>
                )}
              </h2>
              <p className="mt-1 text-sm text-gray-700" data-testid="buyer-group-status">
                {buyerGroupStatus(unit, lines, order.status === 'cancelled')}
              </p>
              <div className="mt-3 space-y-3">
                {lines.map((item) => (
                  <LineRow key={item.id} item={item} orderStatus={order.status} notGoingToProduction={notGoingToProduction} />
                ))}
              </div>
            </section>
          ))
        ) : (
          <>
            <h2 className="text-lg font-semibold text-gray-900">Items</h2>
            <div className="mt-3 space-y-3">
              {order.line_items.map((item) => (
                <LineRow key={item.id} item={item} orderStatus={order.status} notGoingToProduction={notGoingToProduction} />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Order Details */}
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border bg-white p-4">
          <h3 className="font-medium text-gray-900">Shipping Address</h3>
          <div className="mt-2 text-sm text-gray-600 space-y-1">
            <p>{order.shipping_address.name}</p>
            {order.shipping_address.attention && <p>Attn: {order.shipping_address.attention}</p>}
            <p>{order.shipping_address.line1}</p>
            {order.shipping_address.line2 && <p>{order.shipping_address.line2}</p>}
            <p>
              {order.shipping_address.city}, {order.shipping_address.state}{' '}
              {order.shipping_address.postal_code}
            </p>
            <p>{countryName(order.shipping_address.country)}</p>
            {order.shipping_address.phone && <p>Phone: {order.shipping_address.phone}</p>}
          </div>
        </div>

        <div className="rounded-lg border bg-white p-4">
          <h3 className="font-medium text-gray-900">Order Summary</h3>
          <div className="mt-2 space-y-1 text-sm">
            <div className="flex justify-between text-gray-600">
              <span>
                Subtotal
                {(order.unpriced_lines ?? 0) > 0 && (
                  <span className="ml-2 text-xs text-amber-700">
                    excludes {order.unpriced_lines} unpriced line{order.unpriced_lines === 1 ? '' : 's'}
                  </span>
                )}
              </span>
              <span>${Number(order.subtotal).toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-gray-600">
              <span>{isInvoiceOrder(order.payment_method) ? 'Freight' : 'Shipping'}</span>
              <span>
                {isInvoiceOrder(order.payment_method)
                  ? FREIGHT_NOTE
                  : `$${Number(order.shipping_cost).toFixed(2)}`}
              </span>
            </div>
            {Number(order.tax_amount) > 0 && (
              <div className="flex justify-between text-gray-600">
                <span>Tax</span>
                <span>${Number(order.tax_amount).toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between font-medium text-gray-900 border-t pt-1">
              <span>Total</span>
              <span>${Number(order.total).toFixed(2)}</span>
            </div>
          </div>
          {order.tracking_number && (
            <div className="mt-3 border-t pt-3">
              <h4 className="text-sm font-medium text-gray-900">Tracking</h4>
              <p className="mt-1 text-xs text-gray-500">
                {order.tracking_number}
              </p>
              {trackingData && (
                <div className="mt-1 text-xs text-gray-600 space-y-1">
                  <p>Status: <span className="font-medium">{trackingData.status}</span></p>
                  {trackingData.carrier && <p>Carrier: {trackingData.carrier}</p>}
                  {trackingData.estimated_delivery && (
                    <p>Est. Delivery: {new Date(trackingData.estimated_delivery).toLocaleDateString()}</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
