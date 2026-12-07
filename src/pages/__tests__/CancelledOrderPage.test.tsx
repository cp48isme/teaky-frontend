import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import PrinterOrderDetailPage, { isCancelledOrder } from "../PrinterOrderDetailPage";
import { anOrder } from "../../components/orders/__tests__/orderFixture";
import type { Order } from "../../types/order";

// Clayton's walk on Deploy 3 (7 Dec 2026), item 1: a cancelled order takes no
// change. The page shows the cancellation and its reason and none of the
// actions the server refuses: push to Docket, release, proof approval,
// hold-clear, status, costs, details, files.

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
  listShopTags: vi.fn().mockResolvedValue({ tags: [] }),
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
  getOrderSyncStatus: vi.fn().mockResolvedValue({ dm_order_id: null, last_sync_at: null, last_sync_status: null, error_message: null }),
  manualPushOrder: vi.fn(),
}));
vi.mock("../../api/products", () => ({ getProduct: vi.fn() }));
vi.mock("../../api/shipping", () => ({ getTrackingInfo: vi.fn().mockResolvedValue(null) }));
vi.mock("../../api/portals", () => ({ getPortal: vi.fn().mockResolvedValue({ id: "p1", name: "The Raphael Hotel" }) }));
vi.mock("../../api/team", () => ({ listMembers: vi.fn().mockResolvedValue([]) }));
vi.mock("../../api/orderCosts", () => ({ getOrderCosts: vi.fn().mockResolvedValue({ order_id: "o1", order_number: "ORD-7001", status: "approved", outbound_freight_cost: null, processing_fee_actual: null, processing_fee_source: null, invoice_month: null, revenue_share_rate_snapshot: null, lines: [] }), updateLineItemCosts: vi.fn(), updateOrderCosts: vi.fn() }));
vi.mock("../../api/orderFiles", () => ({ listOrderFiles: vi.fn().mockResolvedValue([]), uploadOrderFile: vi.fn(), deleteOrderFile: vi.fn() }));
import { getPrinterOrder } from "../../api/orders";

const heldUnit = {
  id: "u1", organization_id: "org", portal_id: "p1", source_order_id: "o1", kind: "shipment", formation: "single", channel: "portal", ordinal: 1,
  partition_key: null, release_state: "held_for_proof", release_attempts: 0, released_at: null, released_by_id: null, frozen_at: null, reference: "R-1",
  references: [], subtotal: "0", freight: "0", tax: "0", total: "0", cancelled_at: null, cancel_reason: null, line_item_ids: ["li1"],
  holds: [{ id: "h1", reason: "person_hold", line_item_id: null, case_key: null, detail: "check the art", opened_at: "2026-12-06T00:00:00Z", opened_by: "CP", cleared_at: null, cleared_by_id: null, cleared_how: null, evidence_kind: null, evidence_note: null, answer: null, prior_decision: null }],
  created_at: "2026-12-06T00:00:00Z", updated_at: "2026-12-06T00:00:00Z",
};

function renderPage(order: Order) {
  vi.mocked(getPrinterOrder).mockResolvedValue(order);
  return render(
    <MemoryRouter initialEntries={["/orders/o1"]}>
      <Routes>
        <Route path="/orders/:orderId" element={<PrinterOrderDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const ACTION = /release|push|approve|reject|clear|cancel order|save|upload|delete|submit|in production|quality check|shipped|mark/i;

describe("a cancelled order shows no action the server refuses (item 1, 7 Dec 2026)", () => {
  it("isCancelledOrder reads the status", () => {
    expect(isCancelledOrder({ status: "cancelled" })).toBe(true);
    expect(isCancelledOrder({ status: "approved" })).toBe(false);
  });

  it("the same order, not cancelled, offers its actions (the control)", async () => {
    renderPage(anOrder({ status: "approved", release_units: [heldUnit] as never }));
    expect(await screen.findByRole("heading", { name: "ORD-7001" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Proofs" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "DocketManager" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Details" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel Order" })).toBeInTheDocument();
    expect(screen.queryByTestId("order-cancelled")).toBeNull();
  });

  it("cancelled: the cancellation and its reason, and no push, release, proof approval, hold-clear or any other change", async () => {
    renderPage(anOrder({ status: "cancelled", cancellation_reason: "Duplicate of ORD-7000", cancelled_at: "2026-12-07T14:00:00Z", release_units: [heldUnit] as never }));
    expect(await screen.findByRole("heading", { name: "ORD-7001" })).toBeInTheDocument();
    const banner = screen.getByTestId("order-cancelled");
    expect(banner).toHaveTextContent("Cancelled: Duplicate of ORD-7000");
    expect(banner).toHaveTextContent("This order takes no further changes.");
    for (const heading of ["Proofs", "DocketManager", "Details", "Files", "Production Status"]) {
      expect(screen.queryByRole("heading", { name: heading })).toBeNull();
    }
    expect(screen.queryByText("Push to DocketManager")).toBeNull();
    const actions = screen.queryAllByRole("button").map((b) => b.textContent ?? "").filter((name) => ACTION.test(name));
    expect(actions).toEqual([]);
  });

  it("cancelled with no reason recorded still says it is cancelled", async () => {
    renderPage(anOrder({ status: "cancelled", cancellation_reason: null, cancelled_at: null }));
    expect(await screen.findByTestId("order-cancelled")).toHaveTextContent("Cancelled: no reason was recorded.");
  });
});
