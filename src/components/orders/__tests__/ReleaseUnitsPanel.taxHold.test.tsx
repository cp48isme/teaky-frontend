import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import ReleaseUnitsPanel from "../ReleaseUnitsPanel";
import type { Order } from "../../../types/order";
import type { ReleaseUnit } from "../../../types/releaseUnit";

/** Clayton, 7 Dec 2026 16:05: a tax hold is never cleared with a note; the
 * unit card offers no Clear for it and points to the order's tax panel. */

vi.mock("../../../api/releaseUnits", () => ({
  cancelHeldUnits: vi.fn(), clearUnitHold: vi.fn(), linkUnit: vi.fn(), releaseUnit: vi.fn(), unitNotFound: vi.fn(),
}));

const order = {
  id: "o1", order_number: "ORD-1",
  line_items: [{ id: "a", product_name: "Door Hangers", quantity: 2, needs_proof: false, proof_status: null }],
} as unknown as Order;

const unit = {
  id: "u1", organization_id: "o", portal_id: "p", source_order_id: "o1", kind: "shipment", formation: "single", channel: "hotel_portal",
  ordinal: 1, partition_key: null, release_state: null, release_attempts: 0, released_at: null, released_by_id: null, frozen_at: null,
  reference: "ORD-1", references: [], subtotal: "0", freight: "0", tax: "0", total: "0", cancelled_at: null, cancel_reason: null,
  line_item_ids: ["a"],
  holds: [
    {
      id: "h1", reason: "tax_not_calculated", line_item_id: "a", case_key: null,
      detail: "tax could not be calculated: Stripe Tax answered an error (Timeout)",
      opened_at: "2026-12-07T21:00:00Z", opened_by: "system", cleared_at: null, cleared_by_id: null,
    },
  ],
  created_at: "2026-12-07", updated_at: "2026-12-07",
} as unknown as ReleaseUnit;

describe("ReleaseUnitsPanel, a tax hold", () => {
  it("offers no note-only Clear and points to the tax panel", () => {
    render(
      <MemoryRouter>
        <ReleaseUnitsPanel order={order} units={[unit]} onChanged={async () => {}} />
      </MemoryRouter>,
    );
    const pointer = screen.getByTestId("settle-tax-pointer");
    expect(pointer).toHaveTextContent("Settle the tax for this order");
    expect(pointer.querySelector("a")).toHaveAttribute("href", "#order-tax");
    expect(screen.queryByRole("button", { name: /clear/i })).toBeNull();
  });
});
