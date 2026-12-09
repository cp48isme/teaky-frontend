import { Link, useParams, useSearchParams } from "react-router-dom";
import { describeRelease } from "../lib/releaseCopy";
import Spinner from "../components/ui/Spinner";
import OrderFilesSection from "../components/orders/OrderFilesSection";
import OrderTrailPanel from "../components/orders/OrderTrailPanel";
import OrderCostsPanel from "../components/orders/OrderCostsPanel";
import RecordDocketNumber from "../components/production/RecordDocketNumber";
import WithdrawDocketNumber from "../components/production/WithdrawDocketNumber";
import { withdrawShownOnOrder } from "../lib/docketNumber";
import { hasProductionRules } from "../lib/roles";
import OrderHeader, { OrderStatusActions } from "../components/orders/OrderHeader";
import OrderReleasePanel from "../components/orders/OrderReleasePanel";
import OrderDocketPanel from "../components/orders/OrderDocketPanel";
import OrderProductionStatusPanel from "../components/orders/OrderProductionStatusPanel";
import OrderSummaryPanel from "../components/orders/OrderSummaryPanel";
import OrderLinesPanel from "../components/orders/OrderLinesPanel";
import OrderShippingPanel from "../components/orders/OrderShippingPanel";
import OrderDetailsPanel from "../components/orders/OrderDetailsPanel";
import OrderProofsPanel from "../components/orders/OrderProofsPanel";
import CancelledOrderLeftovers from "../components/orders/CancelledOrderLeftovers";
import FinishCancelControl from "../components/orders/FinishCancelControl";
import OrderFollowUpsPanel from "../components/orders/OrderFollowUpsPanel";
import { canCancelOrders } from "../lib/roles";
import OrderTaxPanel from "../components/orders/OrderTaxPanel";
import { useOrderDetail } from "../hooks/orders/useOrderDetail";
import { useOrderStatus } from "../hooks/orders/useOrderStatus";
import { useOrderRelease } from "../hooks/orders/useOrderRelease";
import { useOrderDetailsForm } from "../hooks/orders/useOrderDetailsForm";
import { useOrderProofs } from "../hooks/orders/useOrderProofs";
import type { Order } from "../types/order";
import { statusFollowsUnits } from "../lib/orderShipping";

/** The printer's order page (the split, review 19 Nov 2026, item 12): the
 * route param, five hooks that own the state and the calls, and the panels
 * in the order they always had. No state lives here. */
/** Rev 48.1 walk (30 Nov 2026), item 3: when the order was opened from a
 * floor page the URL carries where it came from (`from=/production/batches/<id>`
 * and the batch's number), and the page shows the way back; the shell is the
 * floor's (the route under /production renders it inside ProductionLayout). */
export function floorOrigin(params: URLSearchParams): { to: string; label: string } | null {
  const from = params.get("from");
  if (!from || !from.startsWith("/production/")) return null;
  const batch = params.get("batch");
  return { to: from, label: batch ? `Back to batch ${batch}` : "Back to the floor" };
}

/** Clayton's walk on Deploy 3 (7 Dec 2026), item 1: a cancelled (voided)
 * order takes no change — the server refuses push to Docket, release, proof
 * approval and hold-clear with a sentence. The page shows the cancellation
 * and its reason, and what the order was (summary, lines, shipping, trail),
 * and none of the panels that act: release and its units, status actions,
 * production status, costs, details and invoice, files, Docket push, proofs. */
export function isCancelledOrder(order: Pick<Order, "status">): boolean {
  return order.status === "cancelled";
}

/** The page's secondary button (as "Download order summary"), for the
 * DocketManager number controls (fe #188 rendered them bare). Contrast part
 * B's class map reads these classes in the floor's dark view. */
const SECONDARY_BUTTON =
  "self-start rounded border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50";
/** The page's input (as the Details panel's), for their number and reason. */
const FIELD = "block w-full rounded border border-gray-300 px-2 py-1.5 text-sm";

export default function PrinterOrderDetailPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const [params] = useSearchParams();
  const origin = floorOrigin(params);
  const detail = useOrderDetail(orderId);
  const {
    order,
    proofs,
    loading,
    syncStatus,
    trackingInfo,
    portalName,
    placedBy,
    setOrder,
    setSyncStatus,
    reload,
    refreshSync,
    loadCount,
  } = detail;
  const status = useOrderStatus(orderId, setOrder);
  const releaseActions = useOrderRelease(orderId, {
    order,
    syncStatus,
    setOrder,
    setSyncStatus,
    reload,
    refreshSync,
  });
  const form = useOrderDetailsForm(orderId, order, loadCount, setOrder);
  const proofActions = useOrderProofs(orderId, reload);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner className="h-8 w-8 text-teak-dark" />
      </div>
    );
  }

  if (!order) {
    return <p className="py-8 text-center text-gray-500">Order not found.</p>;
  }

  const cancelled = isCancelledOrder(order);
  // W5 (7 Dec 2026): a channel order's production follows its batches.
  const showProductionStatus =
    !cancelled &&
    !statusFollowsUnits(order) &&
    ["approved", "in_production"].includes(order.status);
  const release = cancelled ? null : describeRelease(order, releaseActions.sync);

  return (
    <div className="space-y-6">
      {origin ? (
        <div className="text-sm" data-testid="floor-origin">
          <Link to={origin.to} className="underline underline-offset-4">
            ← {origin.label}
          </Link>
        </div>
      ) : null}
      <OrderHeader order={order} release={release} />
      {cancelled ? <CancelledOrderLeftovers order={order} onChanged={reload} /> : null}
      {/* Always mounted, so a cancel made on this page reads the plan once;
          it renders nothing for a live order. */}
      <FinishCancelControl order={order} onChanged={reload} />
      <OrderFollowUpsPanel order={order} onChanged={reload} canClose={canCancelOrders()} />
      {cancelled ? null : <OrderTaxPanel order={order} onChanged={reload} />}
      {cancelled ? null : (
        <OrderReleasePanel
          order={order}
          release={release}
          actions={releaseActions}
          reload={reload}
        />
      )}
      <OrderStatusActions order={order} status={status} onShipped={setOrder} />
      {hasProductionRules() && !cancelled ? (
        <section className="rounded-md border p-4" aria-labelledby="docket-number-heading" data-testid="order-docket-number">
          <h2 id="docket-number-heading" className="text-base font-medium">DocketManager number</h2>
          <RecordDocketNumber target="order" id={order.id} current={order.dm_order_id} onRecorded={() => void reload()} buttonClassName={SECONDARY_BUTTON} fieldClassName={FIELD} />
          {/* #406 (8 Dec 2026): a portal job not yet in a batch gets its own
              when its number is recorded on it; the mixed-order refusal
              names this control. */}
          {(order.release_units ?? [])
            .filter(
              (u) =>
                u.kind === "shipment" &&
                u.channel === "hotel_portal" &&
                !u.frozen_at &&
                !u.cancelled_at,
            )
            .map((u) => (
              <RecordDocketNumber key={u.id} target="portal_job" id={u.id} onRecorded={() => void reload()} buttonClassName={SECONDARY_BUTTON} fieldClassName={FIELD} />
            ))}
          {withdrawShownOnOrder(order) && order.dm_order_id ? (
            <WithdrawDocketNumber target="order" id={order.id} current={order.dm_order_id} onWithdrawn={() => void reload()} buttonClassName={SECONDARY_BUTTON} fieldClassName={FIELD} />
          ) : null}
        </section>
      ) : null}

      {/* Costs and gross profit (plan §5.3): printer-side only */}
      {cancelled ? null : (
        <div className="mt-6">
          <OrderCostsPanel orderId={order.id} subtotal={Number(order.subtotal)} />
        </div>
      )}

      {showProductionStatus && (
        <OrderProductionStatusPanel
          order={order}
          productionNotes={status.productionNotes}
          setProductionNotes={status.setProductionNotes}
          updating={status.updatingProduction}
          onUpdate={status.handleProductionStatusUpdate}
        />
      )}

      <OrderSummaryPanel
        order={order}
        portalName={portalName}
        placedBy={placedBy}
      />

      <OrderLinesPanel order={order} onChanged={reload} />

      {/* Shipping, Tracking & Invoice */}
      <div className="grid gap-6 lg:grid-cols-2">
        <OrderShippingPanel order={order} trackingInfo={trackingInfo} />
        {cancelled ? null : <OrderDetailsPanel order={order} form={form} />}
      </div>

      {/* Order Files (one section; the inline duplicate was removed 2026-10-15) */}
      {cancelled ? null : <OrderFilesSection orderId={orderId!} />}

      {/* The trail with Note… (rev 49, 30 Nov 2026; backend #339) */}
      <OrderTrailPanel orderId={orderId!} />

      {cancelled ? null : (
        <OrderDocketPanel
          syncStatus={syncStatus}
          sync={releaseActions.sync}
          release={release}
          priceHoldStands={releaseActions.priceHoldStands}
          pushing={releaseActions.pushing}
          onPush={releaseActions.handleManualPush}
        />
      )}

      {cancelled ? null : (
        <OrderProofsPanel order={order} proofs={proofs} actions={proofActions} proofEmail={proofActions.proofEmail} />
      )}
    </div>
  );
}
