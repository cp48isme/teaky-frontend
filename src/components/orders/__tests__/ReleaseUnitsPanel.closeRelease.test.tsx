import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearSession, setSession } from "../../../api/client";
import ReleaseUnitsPanel from "../ReleaseUnitsPanel";
import { closeRelease, undoCloseRelease } from "../../../api/releaseClose";
import type { Order } from "../../../types/order";
import type { ReleaseUnit } from "../../../types/releaseUnit";

/** Clayton, 15 Dec 2026 (item 9; backend e96o): a failed release is closed
 * with a reason, and a closed one is undone with a reason; a closed job
 * offers no release. */

vi.mock("../../../api/releaseUnits", () => ({
  cancelHeldUnits: vi.fn(), clearUnitHold: vi.fn(), linkUnit: vi.fn(), releaseUnit: vi.fn(), unitNotFound: vi.fn(),
}));
vi.mock("../../../api/releaseClose", () => ({
  closeRelease: vi.fn(async () => ({})),
  undoCloseRelease: vi.fn(async () => ({})),
}));

const order = {
  id: "o1", order_number: "REV33-B",
  line_items: [{ id: "a", product_name: "Door Hangers", quantity: 2, needs_proof: false, proof_status: null }],
} as unknown as Order;

const base = {
  organization_id: "o", portal_id: "p", source_order_id: "o1", formation: "single", channel: "hotel_portal",
  ordinal: 1, partition_key: null, release_attempts: 1, released_at: null, released_by_id: null, frozen_at: "2026-11-05",
  references: [], subtotal: "0", freight: "0", tax: "0", total: "0", cancelled_at: null, cancel_reason: null,
  line_item_ids: ["a"], holds: [], created_at: "2026-11-05", updated_at: "2026-11-16",
};
const shipment = { ...base, id: "s1", kind: "shipment", release_state: null, reference: "REV33-B" } as unknown as ReleaseUnit;
const job = (fields: Partial<ReleaseUnit>) =>
  ({ ...base, id: "j1", kind: "production", reference: "REV33-B", ...fields }) as unknown as ReleaseUnit;

function renderWith(production: ReleaseUnit, onChanged = vi.fn(async () => {})) {
  render(
    <MemoryRouter>
      <ReleaseUnitsPanel order={order} units={[shipment, production]} onChanged={onChanged} />
    </MemoryRouter>,
  );
  return onChanged;
}

// Guardian 22 Dec 2026 08:40 item 7: the control is shown only to holders of
// order:cancel, so these tests sign in as the printer_admin (setup only).
function token(roles: string[]): string {
  const payload = btoa(JSON.stringify({ sub: "u-me", roles, org: "o" })).replace(/=+$/, "");
  return `h.${payload}.s`;
}

describe("ReleaseUnitsPanel, close a failed release with a reason", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setSession({ access_token: token(["printer_admin"]), token_type: "bearer", expires_in: 900 });
  });
  afterEach(() => clearSession());

  it("offers Close with a reason on a failed job, only once a reason is typed", async () => {
    const onChanged = renderWith(job({ release_state: "retryable" }));
    expect(screen.getByRole("button", { name: "Release this job again" })).toBeInTheDocument();
    const close = screen.getByRole("button", { name: "Close with a reason" });
    expect(close).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Close this failed release (why)"), {
      target: { value: "  test order, not for production " },
    });
    expect(close).toBeEnabled();
    fireEvent.click(close);
    await waitFor(() => expect(closeRelease).toHaveBeenCalledWith("j1", "test order, not for production"));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
  });

  it("shows a closed job as closed, with its reason, no release, and Undo the close", async () => {
    renderWith(job({ release_state: "closed", close_reason: "test order, not for production", closed_from_state: "retryable" }));
    const card = screen.getByTestId("production-unit");
    expect(card).toHaveTextContent("Release closed");
    expect(card).toHaveTextContent(
      "A person closed this job's failed release: test order, not for production. It is not retried or released until the close is undone.",
    );
    expect(screen.queryByRole("button", { name: "Release this job again" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Close with a reason" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Undo the close (why)"), {
      target: { value: "closed the wrong job" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Undo the close" }));
    await waitFor(() => expect(undoCloseRelease).toHaveBeenCalledWith("j1", "closed the wrong job"));
  });

  it("offers nothing to close on a released job", () => {
    renderWith(job({ release_state: "released" }));
    expect(screen.queryByTestId("close-release")).toBeNull();
  });
});
