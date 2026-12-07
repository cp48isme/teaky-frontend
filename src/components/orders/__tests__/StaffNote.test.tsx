import { act, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { useOrderDetailsForm } from "../../../hooks/orders/useOrderDetailsForm";
import OrderDetailsPanel from "../OrderDetailsPanel";
import { anOrder } from "./orderFixture";

/** Clayton, 7 Dec 2026 ("1 (b)"): the customer's own note stays theirs and is
 * shown as they wrote it; staff write the internal note, which the customer
 * never sees. */

const updateOrder = vi.fn((_id: string, _data: Record<string, unknown>) =>
  Promise.resolve(anOrder()),
);
vi.mock("../../../api/orders", () => ({
  updateOrder: (id: string, data: Record<string, unknown>) => updateOrder(id, data),
  downloadOrderInvoicePdf: vi.fn(),
}));
vi.mock("../../production/OrderTagsSection", () => ({ default: () => <div /> }));

function form(overrides = {}) {
  return {
    trackingNumber: "",
    setTrackingNumber: vi.fn(),
    rgiOrderNumber: "",
    setRgiOrderNumber: vi.fn(),
    staffNote: "",
    setStaffNote: vi.fn(),
    handleSaveDetails: vi.fn(),
    handleSaveTags: vi.fn(),
    downloadingInvoice: false,
    handleDownloadInvoice: vi.fn(),
    ...overrides,
  };
}

describe("the customer's note and the internal note", () => {
  it("shows the customer's note as text, not a field, and edits the internal note", async () => {
    const user = userEvent.setup();
    const f = form({ staffNote: "Call before 3" });
    render(<OrderDetailsPanel order={anOrder({ notes: "Leave at the front desk" })} form={f} />);
    expect(screen.getByTestId("customer-note")).toHaveTextContent("Customer's note");
    expect(screen.getByTestId("customer-note")).toHaveTextContent("Leave at the front desk");
    expect(screen.queryByDisplayValue("Leave at the front desk")).toBeNull();
    const internal = screen.getByLabelText("Internal note (staff only)");
    expect(internal).toHaveValue("Call before 3");
    await user.type(internal, "!");
    expect(f.setStaffNote).toHaveBeenCalled();
  });

  it("says None when the customer left no note", () => {
    render(<OrderDetailsPanel order={anOrder({ notes: null })} form={form()} />);
    expect(screen.getByTestId("customer-note")).toHaveTextContent("None");
  });

  it("Save sends the internal note and never the customer's note", async () => {
    const order = anOrder({ notes: "Leave at the front desk", staff_note: "old" });
    const { result } = renderHook(() =>
      useOrderDetailsForm(order.id, order, 1, vi.fn()),
    );
    act(() => result.current.setStaffNote("Call before 3"));
    await act(async () => {
      await result.current.handleSaveDetails();
    });
    expect(updateOrder).toHaveBeenCalledTimes(1);
    const sent = updateOrder.mock.calls[0][1];
    expect(sent.staff_note).toBe("Call before 3");
    expect("notes" in sent).toBe(false);
  });
});
