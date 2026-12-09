import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import PrinterOrderDetailPage from "../PrinterOrderDetailPage";
import { anOrder } from "../../components/orders/__tests__/orderFixture";
import type { ReleaseUnit } from "../../types/releaseUnit";

/** fe #188 rendered the order page's DocketManager number controls with no
 * button style, so their buttons showed as plain text. They carry the page's
 * secondary button (as "Download order summary"): its border classes, which
 * contrast part B's class map reads in the floor's dark view. */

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
vi.mock("../../api/docketNumber", () => ({ recordDocketNumber: vi.fn(), withdrawDocketNumber: vi.fn() }));
vi.mock("../../lib/roles", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/roles")>()),
  currentRoles: () => ["printer_admin"],
  hasProductionRules: () => true,
}));
import { getPrinterOrder } from "../../api/orders";

const portalJob = {
  id: "ship-1", organization_id: "o", portal_id: "p1", source_order_id: "o1", kind: "shipment", formation: "single", channel: "hotel_portal",
  ordinal: 1, partition_key: null, release_state: null, release_attempts: 0, released_at: null, released_by_id: null, frozen_at: null,
  reference: "ORD-7001-1", references: [], subtotal: "0", freight: "0", tax: "0", total: "0", cancelled_at: null, cancel_reason: null,
  line_item_ids: [], holds: [], created_at: "2026-11-03", updated_at: "2026-11-03",
} as ReleaseUnit;

const BORDER = ["rounded", "border", "border-gray-300", "text-gray-700"];

function expectSecondary(button: HTMLElement) {
  for (const cls of BORDER) expect(button).toHaveClass(cls);
}

async function renderSection() {
  vi.mocked(getPrinterOrder).mockResolvedValue(
    anOrder({ status: "approved", dm_order_id: "94013", docket_number_recorded_by_person: true, release_units: [portalJob] }),
  );
  render(
    <MemoryRouter initialEntries={["/orders/o1"]}>
      <Routes>
        <Route path="/orders/:orderId" element={<PrinterOrderDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
  return screen.findByTestId("order-docket-number");
}

describe("the order page's DocketManager number controls carry the page's button", () => {
  it("closed: each of the three open buttons", async () => {
    const section = await renderSection();
    const opens = [
      ...within(within(section).getByTestId("record-docket-number-order")).getAllByTestId("docket-number-open"),
      ...within(within(section).getByTestId("record-docket-number-portal_job")).getAllByTestId("docket-number-open"),
      within(section).getByTestId("withdraw-open"),
    ];
    expect(opens).toHaveLength(3);
    opens.forEach(expectSecondary);
  });

  it("open: each one's submit and cancel buttons", async () => {
    const user = userEvent.setup();
    const section = await renderSection();
    for (const testId of ["record-docket-number-order", "record-docket-number-portal_job", "withdraw-docket-number-order"]) {
      const control = within(section).getByTestId(testId);
      await user.click(within(control).getByRole("button"));
      const buttons = within(control).getAllByRole("button");
      expect(buttons).toHaveLength(2);
      buttons.forEach(expectSecondary);
    }
  });

  it("open: the number and the reason carry the Details panel's input border", async () => {
    const user = userEvent.setup();
    const section = await renderSection();
    const control = within(section).getByTestId("record-docket-number-order");
    await user.click(within(control).getByRole("button"));
    for (const field of [within(control).getByTestId("docket-number-input"), within(control).getByTestId("docket-number-reason")]) {
      for (const cls of ["rounded", "border", "border-gray-300"]) expect(field).toHaveClass(cls);
    }
    const withdraw = within(section).getByTestId("withdraw-docket-number-order");
    await user.click(within(withdraw).getByRole("button"));
    for (const cls of ["rounded", "border", "border-gray-300"]) expect(within(withdraw).getByTestId("withdraw-reason")).toHaveClass(cls);
  });
});
