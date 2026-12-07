import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OrderStatusActions } from "../OrderHeader";
import { anOrder } from "./orderFixture";
import { isChannelOrder, statusesOffered } from "../../../lib/orderStatusRules";

/** W4 and W5 (Clayton, 7 Dec 2026 15:40): a status button the server would
 * refuse from a person is not shown. */

function statusActions() {
  return {
    productionNotes: "",
    setProductionNotes: vi.fn(),
    updatingProduction: false,
    handleStatusTransition: vi.fn(),
    handleProductionStatusUpdate: vi.fn(),
    showCancelModal: false,
    setShowCancelModal: vi.fn(),
    cancelReason: "",
    setCancelReason: vi.fn(),
    cancelling: false,
    handleCancel: vi.fn(),
  };
}

const line = (over = {}) =>
  ({ ...anOrder().line_items[0], id: "l-1", needs_proof: false, proof_status: null, ...over }) as never;

const unit = (over: Record<string, unknown> = {}) =>
  ({
    id: "u-1",
    kind: "shipment",
    channel: "hotel_portal",
    cancelled_at: null,
    holds: [],
    line_item_ids: ["l-1"],
    path: null,
    ...over,
  }) as never;

describe("a channel order follows its batches", () => {
  it("a Taylor order is offered its moves unfiltered and says where its batches stand", () => {
    const order = anOrder({
      status: "submitted",
      channel: "taylor",
      line_items: [line({ needs_proof: true, proof_status: "pending" })],
      release_units: [unit({ path: { step: "batched", since: null, waiting_on: [] } })],
    });
    // onShipped as the page passes it; "submitted" is a status a channel
    // order may be marked shipped from.
    render(<OrderStatusActions order={order} status={statusActions()} onShipped={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "approved" })).toBeNull();
    expect(screen.getByTestId("status-follows-units")).toBeInTheDocument();
    expect(screen.getByTestId("mark-shipped-open")).toBeInTheDocument();
    expect(screen.getByTestId("batches-stand")).toHaveTextContent(
      "Its batches stand at: Batched.",
    );
    expect(isChannelOrder(order)).toBe(true);
  });

  it("a portal order keeps its buttons and shows no batches line", () => {
    const order = anOrder({ status: "approved", channel: "standard" });
    render(<OrderStatusActions order={order} status={statusActions()} />);
    expect(screen.getByRole("button", { name: "in production" })).toBeInTheDocument();
    expect(screen.queryByTestId("batches-stand")).toBeNull();
  });
});

describe("approved waits for the proof (W4)", () => {
  it("hidden while a line needs a proof not yet approved", () => {
    const order = anOrder({
      status: "pending_approval",
      line_items: [line({ needs_proof: true, proof_status: "pending" })],
    });
    expect(statusesOffered(order, ["approved"])).toEqual([]);
  });
  it("offered once the proof is approved, or when no line needs one", () => {
    const approved = anOrder({
      status: "pending_approval",
      line_items: [line({ needs_proof: true, proof_status: "approved" })],
    });
    expect(statusesOffered(approved, ["approved"])).toEqual(["approved"]);
    const noProof = anOrder({ status: "submitted", line_items: [line()] });
    expect(statusesOffered(noProof, ["pending_approval", "approved"])).toEqual([
      "pending_approval",
      "approved",
    ]);
  });
});

describe("a move forward waits for the order's own lines (W5)", () => {
  const hold = (over = {}) => ({
    id: "h-1",
    reason: "person_hold",
    line_item_id: null,
    cleared_at: null,
    ...over,
  });

  it("hidden while the order's group carries an open hold", () => {
    const order = anOrder({
      status: "approved",
      line_items: [line({ shipment_unit_id: "u-1" })],
      release_units: [unit({ holds: [hold()] })],
    });
    expect(statusesOffered(order, ["in_production"])).toEqual([]);
  });

  it("a cleared hold, or one on another order's line, does not hold it back", () => {
    const cleared = anOrder({
      status: "approved",
      line_items: [line({ shipment_unit_id: "u-1" })],
      release_units: [unit({ holds: [hold({ cleared_at: "2026-12-07T10:00:00Z" })] })],
    });
    expect(statusesOffered(cleared, ["in_production"])).toEqual(["in_production"]);
    const others = anOrder({
      status: "approved",
      line_items: [line({ shipment_unit_id: "u-1" })],
      release_units: [unit({ holds: [hold({ line_item_id: "someone-else" })] })],
    });
    expect(statusesOffered(others, ["in_production"])).toEqual(["in_production"]);
  });

  it("hidden while a press-run line still waits for a batch", () => {
    const order = anOrder({
      status: "approved",
      line_items: [line({ shipment_unit_id: "u-1", production_unit_id: null })],
      release_units: [unit({ channel: "press_run" })],
    });
    expect(statusesOffered(order, ["in_production"])).toEqual([]);
  });
});
