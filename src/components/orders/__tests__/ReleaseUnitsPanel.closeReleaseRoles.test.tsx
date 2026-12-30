import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearSession, setSession } from "../../../api/client";
import ReleaseUnitsPanel from "../ReleaseUnitsPanel";
import type { Order } from "../../../types/order";
import type { ReleaseUnit } from "../../../types/releaseUnit";

/** Guardian 22 Dec 2026 08:40 item 7: Close (and Undo the close) is shown
 * only to holders of order:cancel — printer_admin and super_admin in the
 * backend's permissions.py — the permission both routes require. */

vi.mock("../../../api/releaseUnits", () => ({
  cancelHeldUnits: vi.fn(), clearUnitHold: vi.fn(), linkUnit: vi.fn(), releaseUnit: vi.fn(), unitNotFound: vi.fn(),
}));
vi.mock("../../../api/releaseClose", () => ({ closeRelease: vi.fn(), undoCloseRelease: vi.fn() }));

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
const job = (release_state: string) =>
  ({ ...base, id: "j1", kind: "production", reference: "REV33-B", release_state }) as unknown as ReleaseUnit;

function token(roles: string[]): string {
  const payload = btoa(JSON.stringify({ sub: "u-me", roles, org: "o" })).replace(/=+$/, "");
  return `h.${payload}.s`;
}

function renderAs(roles: string[], state: string) {
  setSession({ access_token: token(roles), token_type: "bearer", expires_in: 900 });
  render(
    <MemoryRouter>
      <ReleaseUnitsPanel order={order} units={[shipment, job(state)]} onChanged={vi.fn(async () => {})} />
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  clearSession();
});

describe("Close a failed release: who is shown the control", () => {
  it.each([["printer_admin"], ["super_admin"]])("%s (holds order:cancel) is shown Close and Undo", (role) => {
    renderAs([role], "retryable");
    expect(screen.getByRole("button", { name: "Close with a reason" })).toBeInTheDocument();
    cleanup();
    renderAs([role], "closed");
    expect(screen.getByRole("button", { name: "Undo the close" })).toBeInTheDocument();
  });

  it.each([["order_desk"], ["sales_rep"], ["billing_contact"], ["shadow_reader"], ["floor_worker"]])(
    "%s (no order:cancel) is shown neither",
    (role) => {
      renderAs([role], "needs_human");
      expect(screen.queryByTestId("close-release")).toBeNull();
      cleanup();
      renderAs([role], "closed");
      expect(screen.queryByTestId("close-release")).toBeNull();
    },
  );
});
