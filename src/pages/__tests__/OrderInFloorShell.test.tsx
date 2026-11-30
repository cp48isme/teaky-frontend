import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import PrinterOrderDetailPage, { floorOrigin } from "../PrinterOrderDetailPage";
import { orderHref } from "../production/BatchPage";
import { anOrder } from "../../components/orders/__tests__/orderFixture";

/** Rev 48.1 walk (30 Nov 2026), item 3: an order opened from the floor stays
 * in the floor's shell — the batch page's links go to /production/orders/<id>
 * carrying where they came from, and the page shows the way back. */

vi.mock("../../api/orders", () => ({
  getPrinterOrder: vi.fn().mockResolvedValue(undefined),
  updateOrder: vi.fn(),
  updateOrderStatus: vi.fn(),
  cancelOrder: vi.fn(),
  updateProductionStatus: vi.fn(),
  downloadOrderInvoicePdf: vi.fn(),
  releaseOrder: vi.fn(),
  linkReleasedOrder: vi.fn(),
  confirmReleaseNotFound: vi.fn(),
  listShopTags: vi.fn().mockResolvedValue({ tags: ["Express"] }),
}));
vi.mock("../../api/proofs", () => ({
  listProofs: vi.fn().mockResolvedValue([
    { id: "pr1", order_id: "o1", line_item_id: "li1", version: 2, file_url: "https://x/p.pdf", thumbnail_url: null, status: "pending", specs: null, submitted_by: null, reviewed_by: null, reviewed_at: null, rejection_reason: null },
  ]),
  submitProof: vi.fn(),
  approveProof: vi.fn(),
  rejectProof: vi.fn(),
}));
vi.mock("../../api/mis", () => ({
  getOrderSyncStatus: vi.fn().mockResolvedValue({ dm_order_id: "85991", last_sync_at: "2026-11-19T11:00:00Z", last_sync_status: "success", error_message: null }),
  manualPushOrder: vi.fn(),
}));
vi.mock("../../api/products", () => ({ getProduct: vi.fn() }));
vi.mock("../../api/shipping", () => ({ getTrackingInfo: vi.fn().mockResolvedValue({ tracking_number: "1Z", carrier: "UPS", status: "In transit", estimated_delivery: null, events: [] }) }));
vi.mock("../../api/portals", () => ({ getPortal: vi.fn().mockResolvedValue({ id: "p1", name: "The Raphael Hotel" }) }));
vi.mock("../../api/team", () => ({ listMembers: vi.fn().mockResolvedValue([{ user_id: "u1", email: "frontdesk@hotel.example", display_name: "Night Manager" }]) }));
vi.mock("../../api/orderCosts", () => ({ getOrderCosts: vi.fn().mockResolvedValue({ order_id: "o1", order_number: "ORD-7001", status: "approved", outbound_freight_cost: null, processing_fee_actual: null, processing_fee_source: null, invoice_month: null, revenue_share_rate_snapshot: null, lines: [] }), updateLineItemCosts: vi.fn(), updateOrderCosts: vi.fn() }));
vi.mock("../../api/orderFiles", () => ({ listOrderFiles: vi.fn().mockResolvedValue([]), uploadOrderFile: vi.fn(), deleteOrderFile: vi.fn() }));
import { getPrinterOrder } from "../../api/orders";

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/production/orders/:orderId" element={<PrinterOrderDetailPage />} />
        <Route path="/orders/:orderId" element={<PrinterOrderDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("the floor's way to an order (rev 48.1 walk, item 3)", () => {
  it("a batch page link names the floor route, where it came from and the batch", () => {
    expect(orderHref("o1", { unit_id: "u-7", batch_number: 7 })).toBe("/production/orders/o1?from=%2Fproduction%2Fbatches%2Fu-7&batch=7");
    expect(orderHref("o1", { unit_id: "u-9", batch_number: null })).toBe("/production/orders/o1?from=%2Fproduction%2Fbatches%2Fu-9");
  });

  it("reads the origin only from a floor path", () => {
    expect(floorOrigin(new URLSearchParams("from=%2Fproduction%2Fbatches%2Fu-7&batch=7"))).toEqual({ to: "/production/batches/u-7", label: "Back to batch 7" });
    expect(floorOrigin(new URLSearchParams("from=%2Fproduction%2Fheld"))).toEqual({ to: "/production/held", label: "Back to the floor" });
    expect(floorOrigin(new URLSearchParams("from=https%3A%2F%2Fevil.example%2F"))).toBeNull();
    expect(floorOrigin(new URLSearchParams(""))).toBeNull();
  });

  it("shows the way back to the batch at the top when opened from one", async () => {
    vi.mocked(getPrinterOrder).mockResolvedValue(anOrder({}));
    renderAt("/production/orders/o1?from=%2Fproduction%2Fbatches%2Fu-7&batch=7");
    expect(await screen.findByRole("heading", { name: "ORD-7001" })).toBeInTheDocument();
    const back = screen.getByTestId("floor-origin").querySelector("a");
    expect(back).toHaveAttribute("href", "/production/batches/u-7");
    expect(back).toHaveTextContent("Back to batch 7");
  });

  it("shows no way back when opened from the orders list", async () => {
    vi.mocked(getPrinterOrder).mockResolvedValue(anOrder({}));
    renderAt("/orders/o1");
    expect(await screen.findByRole("heading", { name: "ORD-7001" })).toBeInTheDocument();
    expect(screen.queryByTestId("floor-origin")).toBeNull();
  });
});
