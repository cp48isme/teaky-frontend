import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { OrderStatusActions } from "../OrderHeader";
import OrderDetailsPanel from "../OrderDetailsPanel";
import { anOrder } from "./orderFixture";

/** Shipping by hand (Clayton, 7 Dec 2026, 15:40 and 15:55): a channel order
 * gets no status buttons, only Mark shipped; shipped needs the tracking number
 * or a reason; the order shows "No tracking"; the tracking number can be
 * copied for Taylor; the PDF is the order summary. */

const markOrderShipped = vi.fn();
vi.mock("../../../api/orders", async (original) => ({
  ...(await original<typeof import("../../../api/orders")>()),
  markOrderShipped: (...args: unknown[]) => markOrderShipped(...args),
}));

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

function detailsForm() {
  return {
    trackingNumber: "",
    setTrackingNumber: vi.fn(),
    rgiOrderNumber: "",
    setRgiOrderNumber: vi.fn(),
    notes: "",
    setNotes: vi.fn(),
    staffNote: "",
    setStaffNote: vi.fn(),
    handleSaveDetails: vi.fn(),
    handleSaveTags: vi.fn(),
    downloadingInvoice: false,
    handleDownloadInvoice: vi.fn(),
  };
}

beforeEach(() => markOrderShipped.mockReset());

describe("status buttons and Mark shipped", () => {
  it("a Taylor order has no status buttons, says why, and offers Mark shipped", () => {
    render(
      <OrderStatusActions
        order={anOrder({ status: "submitted", channel: "taylor" })}
        status={statusActions()}
        onShipped={vi.fn()}
      />,
    );
    expect(screen.getByTestId("status-follows-units")).toHaveTextContent(
      "A Taylor order's status follows its batches. When it has gone out, use Mark shipped.",
    );
    expect(screen.queryByRole("button", { name: "approved" })).toBeNull();
    expect(screen.queryByRole("button", { name: "in production" })).toBeNull();
    expect(screen.getByTestId("mark-shipped-open")).toBeInTheDocument();
  });

  it("a portal order never offers a bare 'shipped' button; Mark shipped carries it", () => {
    render(
      <OrderStatusActions
        order={anOrder({ status: "in_production", channel: "standard" })}
        status={statusActions()}
        onShipped={vi.fn()}
      />,
    );
    expect(screen.queryByRole("button", { name: "shipped" })).toBeNull();
    expect(screen.getByRole("button", { name: "quality check" })).toBeInTheDocument();
    expect(screen.getByTestId("mark-shipped-open")).toBeInTheDocument();
  });

  it("without a tracking number, Mark shipped waits for a reason of 3 or more", async () => {
    const onShipped = vi.fn();
    const shipped = anOrder({ status: "shipped", channel: "taylor", tracking_number: null });
    markOrderShipped.mockResolvedValue(shipped);
    const user = userEvent.setup();
    render(
      <OrderStatusActions
        order={anOrder({ status: "submitted", channel: "taylor", tracking_number: null })}
        status={statusActions()}
        onShipped={onShipped}
      />,
    );
    await user.click(screen.getByTestId("mark-shipped-open"));
    expect(screen.getByTestId("mark-shipped-send")).toBeDisabled();
    expect(screen.getByTestId("mark-shipped-why")).toHaveTextContent(
      "Type the tracking number, or give a reason of 3 characters or more",
    );
    await user.type(screen.getByLabelText("Reason for no tracking"), "ab");
    expect(screen.getByTestId("mark-shipped-send")).toBeDisabled();
    await user.type(screen.getByLabelText("Reason for no tracking"), "c");
    await user.click(screen.getByTestId("mark-shipped-send"));
    expect(markOrderShipped).toHaveBeenCalledWith("o1", { tracking_number: undefined, reason: "abc" });
    expect(onShipped).toHaveBeenCalledWith(shipped);
  });

  it("with a tracking number typed, no reason is asked", async () => {
    markOrderShipped.mockResolvedValue(anOrder({ status: "shipped" }));
    const user = userEvent.setup();
    render(
      <OrderStatusActions
        order={anOrder({ status: "approved", channel: "pagedna", tracking_number: null })}
        status={statusActions()}
        onShipped={vi.fn()}
      />,
    );
    await user.click(screen.getByTestId("mark-shipped-open"));
    await user.type(screen.getByLabelText("Tracking number"), "1Z999");
    expect(screen.queryByLabelText("Reason for no tracking")).toBeNull();
    await user.click(screen.getByTestId("mark-shipped-send"));
    expect(markOrderShipped).toHaveBeenCalledWith("o1", { tracking_number: "1Z999", reason: undefined });
  });

  it("a shipped or cancelled order offers no Mark shipped", () => {
    for (const status of ["shipped", "delivered", "cancelled"]) {
      const { unmount } = render(
        <OrderStatusActions
          order={anOrder({ status, channel: "taylor" })}
          status={statusActions()}
          onShipped={vi.fn()}
        />,
      );
      expect(screen.queryByTestId("mark-shipped-open")).toBeNull();
      unmount();
    }
  });
});

describe("the Details card", () => {
  it("a shipped order with no tracking number says 'No tracking'", () => {
    render(
      <OrderDetailsPanel
        order={anOrder({ status: "shipped", tracking_number: null })}
        form={detailsForm()}
      />,
    );
    expect(screen.getByTestId("no-tracking")).toHaveTextContent("No tracking");
    expect(screen.queryByTestId("copy-tracking")).toBeNull();
  });

  it("a Taylor order's tracking number can be copied, to report in Taylor", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    // jsdom's navigator.clipboard is getter-only; define it after
    // userEvent.setup(), which installs its own.
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    render(
      <OrderDetailsPanel
        order={anOrder({ status: "shipped", channel: "taylor", tracking_number: "1Z999 " })}
        form={detailsForm()}
      />,
    );
    expect(screen.queryByTestId("no-tracking")).toBeNull();
    expect(screen.getByTestId("report-in-taylor")).toHaveTextContent(
      "Teaky never changes anything in Taylor.",
    );
    await user.click(screen.getByTestId("copy-tracking"));
    expect(writeText).toHaveBeenCalledWith("1Z999");
  });

  it("the PDF button is the order summary", () => {
    render(<OrderDetailsPanel order={anOrder()} form={detailsForm()} />);
    expect(screen.getByRole("button", { name: "Download order summary" })).toBeInTheDocument();
  });
});
