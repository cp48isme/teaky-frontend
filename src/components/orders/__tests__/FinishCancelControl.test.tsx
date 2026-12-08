import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../../api/client";
import { hasProductionRules } from "../../../lib/roles";
import type { FinishCancelResult } from "../../../types/order";
import FinishCancelControl from "../FinishCancelControl";

/** 7 Dec 2026: the "Finish cancelling" control on a cancelled order's page
 * (backend S4/L11, POST /orders/{id}/finish-cancel, production:rules). Fable
 * on fe #204: the plan is never read on page load. */

const finishCancelOrder = vi.fn();
vi.mock("../../../api/orders", () => ({
  finishCancelOrder: (id: string, data: unknown) => finishCancelOrder(id, data),
}));

function result(overrides: Partial<FinishCancelResult> = {}, plan: Partial<FinishCancelResult["plan"]> = {}): FinishCancelResult {
  return {
    order_id: "o1",
    applied: false,
    reason: null,
    cancelled_at_set: false,
    nothing_left: false,
    ...overrides,
    plan: {
      left_batches: [],
      recorded_against_pushed: [],
      holds_closed: 0,
      proofs_withdrawn: 0,
      units_cancelled: [],
      ...plan,
    },
  };
}

const PLAN = result(
  {},
  {
    left_batches: [{ unit_id: "u12", batch_number: 12, lines_left: 1, pushed_out: false }],
    recorded_against_pushed: [
      { unit_id: "u14", batch_number: 14, lines_left: 1, pushed_out: true, why: "recorded 26 Nov, not sent" },
    ],
    holds_closed: 1,
    proofs_withdrawn: 2,
    units_cancelled: ["g1"],
  },
);

const cancelled = { id: "o1", status: "cancelled" as const };

async function ask(user = userEvent.setup()) {
  await user.click(screen.getByTestId("finish-cancel-ask"));
  return user;
}

beforeEach(() => {
  finishCancelOrder.mockReset();
});

describe("Finish cancelling", () => {
  it("is hidden on an order that isn't cancelled, and asks for nothing", () => {
    const { container } = render(
      <FinishCancelControl order={{ id: "o1", status: "in_production" }} onChanged={vi.fn()} canAct />,
    );
    expect(container).toBeEmptyDOMElement();
    expect(finishCancelOrder).not.toHaveBeenCalled();
  });

  it("is hidden without production:rules, and asks for nothing, even after a cancel", () => {
    const { container, rerender } = render(
      <FinishCancelControl order={{ id: "o1", status: "in_production" }} onChanged={vi.fn()} canAct={false} />,
    );
    rerender(<FinishCancelControl order={cancelled} onChanged={vi.fn()} canAct={false} />);
    expect(container).toBeEmptyDOMElement();
    expect(finishCancelOrder).not.toHaveBeenCalled();
  });

  it("holds production:rules only for printer_admin and super_admin", () => {
    expect(hasProductionRules(["printer_admin"])).toBe(true);
    expect(hasProductionRules(["super_admin"])).toBe(true);
    expect(hasProductionRules(["shadow_reader"])).toBe(false);
    expect(hasProductionRules(["portal_admin", "end_user", "sales_rep"])).toBe(false);
    expect(hasProductionRules([])).toBe(false);
  });

  it("never reads the plan on page load: the person asks, and the call carries no reason", async () => {
    finishCancelOrder.mockResolvedValue(PLAN);
    render(<FinishCancelControl order={cancelled} onChanged={vi.fn()} canAct />);
    expect(screen.getByTestId("finish-cancel-ask")).toHaveTextContent("What is left of this cancel?");
    expect(finishCancelOrder).not.toHaveBeenCalled();
    await ask();
    await screen.findByTestId("finish-cancel-plan");
    expect(finishCancelOrder).toHaveBeenCalledTimes(1);
    expect(finishCancelOrder).toHaveBeenCalledWith("o1", { confirm: false });
  });

  it("reads the plan once, straight after a cancel made on this page", async () => {
    finishCancelOrder.mockResolvedValue(PLAN);
    const { rerender } = render(
      <FinishCancelControl order={{ id: "o1", status: "in_production" }} onChanged={vi.fn()} canAct />,
    );
    rerender(<FinishCancelControl order={cancelled} onChanged={vi.fn()} canAct />);
    await screen.findByTestId("finish-cancel-plan");
    rerender(<FinishCancelControl order={{ ...cancelled }} onChanged={vi.fn()} canAct />);
    expect(finishCancelOrder).toHaveBeenCalledTimes(1);
    expect(finishCancelOrder).toHaveBeenCalledWith("o1", { confirm: false });
  });

  it("only the server's nothing_left means nothing is left; a kept batch is still named and why", async () => {
    // After Cancel Order (its answer is the order only), this page is where
    // the person reads that the sheet still carries the line (Fable on #434).
    finishCancelOrder.mockResolvedValue(
      result({ nothing_left: true }, { recorded_against_pushed: [{ unit_id: "u14", batch_number: 14, lines_left: 1, pushed_out: true, why: "recorded 26 Nov, not sent" }] }),
    );
    render(<FinishCancelControl order={cancelled} onChanged={vi.fn()} canAct />);
    await ask();
    const kept = await screen.findByTestId("finish-cancel-kept");
    expect(kept).toHaveTextContent("Nothing is left to cancel on this order.");
    expect(kept).toHaveTextContent(
      "Batch 14 keeps this line: recorded 26 Nov, not sent. Reopen the batch with a reason to take it out.",
    );
    expect(screen.queryByTestId("finish-cancel-confirm")).toBeNull();
  });

  it("a busy batching lock asks to try again, and trying again reads the plan", async () => {
    finishCancelOrder
      .mockRejectedValueOnce(new ApiError(409, "Batching is busy for this shop (a pull is placing lines); try again in a moment. Nothing was changed."))
      .mockResolvedValueOnce(PLAN);
    render(<FinishCancelControl order={cancelled} onChanged={vi.fn()} canAct />);
    const user = await ask();
    expect(await screen.findByTestId("finish-cancel-load-error")).toHaveTextContent("Batching is busy; try again.");
    await ask(user);
    await screen.findByTestId("finish-cancel-plan");
  });

  it.each([
    [403, "Not allowed."],
    [404, "Order not found"],
    [409, "Order ORD-7001 isn't cancelled; cancel it with Cancel Order, which shuts every part of it down."],
  ])("a %i on the plan call shows the server's refusal", async (status, detail) => {
    finishCancelOrder.mockRejectedValueOnce(new ApiError(status, detail));
    render(<FinishCancelControl order={cancelled} onChanged={vi.fn()} canAct />);
    await ask();
    expect(await screen.findByTestId("finish-cancel-load-error")).toHaveTextContent(detail);
    expect(screen.queryByTestId("finish-cancel-plan")).toBeNull();
  });

  it("shows the plan in words, with the batch that keeps the line and why", async () => {
    finishCancelOrder.mockResolvedValue(PLAN);
    render(<FinishCancelControl order={cancelled} onChanged={vi.fn()} canAct />);
    await ask();
    const plan = await screen.findByTestId("finish-cancel-plan");
    expect(plan).toHaveTextContent("Its line leaves batch 12.");
    expect(plan).toHaveTextContent(
      "Batch 14 keeps this line: recorded 26 Nov, not sent. Reopen the batch with a reason to take it out.",
    );
    expect(plan).toHaveTextContent("1 group or job is cancelled, so the pool never offers its lines again.");
    expect(plan).toHaveTextContent("1 open hold is closed.");
    expect(plan).toHaveTextContent("2 pending proofs are withdrawn.");
    expect(screen.getByTestId("finish-cancel-confirm")).toBeDisabled();
  });

  it("confirm sends the reason with confirm true and shows the server's answer", async () => {
    const onChanged = vi.fn();
    finishCancelOrder.mockResolvedValueOnce(PLAN).mockResolvedValueOnce(
      result(
        { applied: true, reason: "cancelled by phone before S1", cancelled_at_set: true },
        {
          left_batches: [{ unit_id: "u12", batch_number: 12, lines_left: 1, pushed_out: false }],
          recorded_against_pushed: [
            { unit_id: "u14", batch_number: 14, lines_left: 1, pushed_out: true, why: "started at Press" },
          ],
          holds_closed: 1,
        },
      ),
    );
    render(<FinishCancelControl order={cancelled} onChanged={onChanged} canAct />);
    const user = await ask();
    await screen.findByTestId("finish-cancel-plan");
    await user.type(screen.getByTestId("finish-cancel-reason"), "  cancelled by phone before S1 ");
    await user.click(screen.getByTestId("finish-cancel-confirm"));

    expect(finishCancelOrder).toHaveBeenLastCalledWith("o1", { reason: "cancelled by phone before S1", confirm: true });
    const answer = await screen.findByTestId("finish-cancel-answer");
    expect(answer).toHaveTextContent("Cancelling finished.");
    expect(answer).toHaveTextContent("Its line left batch 12.");
    expect(answer).toHaveTextContent(
      "Batch 14 keeps this line: started at Press. Reopen the batch with a reason to take it out.",
    );
    expect(answer).toHaveTextContent("1 open hold was closed.");
    expect(answer).toHaveTextContent("The cancel time was never recorded; it was set to now.");
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it("shows the server's refusal on confirm in its own words", async () => {
    finishCancelOrder
      .mockResolvedValueOnce(PLAN)
      .mockRejectedValueOnce(new ApiError(409, "Nothing is left to cancel on order ORD-7001."));
    render(<FinishCancelControl order={cancelled} onChanged={vi.fn()} canAct />);
    const user = await ask();
    await screen.findByTestId("finish-cancel-plan");
    await user.type(screen.getByTestId("finish-cancel-reason"), "finishing it");
    await user.click(screen.getByTestId("finish-cancel-confirm"));
    expect(await screen.findByTestId("finish-cancel-refused")).toHaveTextContent(
      "Nothing is left to cancel on order ORD-7001.",
    );
  });
});
