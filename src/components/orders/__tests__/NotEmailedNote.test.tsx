import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import NotEmailedNote from "../NotEmailedNote";
import OrderProofsPanel from "../OrderProofsPanel";
import { anOrder } from "./orderFixture";

vi.mock("../../proofs/SignatureCapture", () => ({ default: () => null }));

/** Fable on backend #413 (O7): the staff member who submits a proof is told
 * when the customer was not emailed because the portal's email is off, with
 * the way to the portal setting. */

function actions() {
  return {
    proofFileUrl: "",
    setProofFileUrl: vi.fn(),
    selectedLineItem: "",
    setSelectedLineItem: vi.fn(),
    rejectReason: "",
    setRejectReason: vi.fn(),
    signingProofId: null as string | null,
    setSigningProofId: vi.fn(),
    handleSubmitProof: vi.fn(),
    handleApproveProof: vi.fn(),
    handleRejectProof: vi.fn(),
  };
}

describe("Not emailed: customer email is off for this portal", () => {
  it("says so only for off_for_portal, linking to the portal's setting", () => {
    const { rerender } = render(
      <MemoryRouter>
        <NotEmailedNote outcome="off_for_portal" portalId="portal-9" />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("not-emailed")).toHaveTextContent(
      "Not emailed: customer email is off for this portal.",
    );
    expect(screen.getByTestId("not-emailed-setting")).toHaveAttribute("href", "/portals/portal-9");
    for (const outcome of ["emailed", null, undefined] as const) {
      rerender(
        <MemoryRouter>
          <NotEmailedNote outcome={outcome} portalId="portal-9" />
        </MemoryRouter>,
      );
      expect(screen.queryByTestId("not-emailed")).toBeNull();
    }
  });

  it("names each other reason, staff-side, with no setting link", () => {
    const cases = [
      ["no_address", "Not emailed: this order has no address to send to."],
      ["send_failed", "Not emailed: the email could not be sent."],
      ["channel_order", "Not emailed: channel orders never email the customer."],
    ] as const;
    for (const [outcome, sentence] of cases) {
      const { unmount } = render(
        <MemoryRouter>
          <NotEmailedNote outcome={outcome} portalId="portal-9" />
        </MemoryRouter>,
      );
      expect(screen.getByTestId("not-emailed")).toHaveTextContent(sentence);
      expect(screen.queryByTestId("not-emailed-setting")).toBeNull();
      unmount();
    }
  });

  it("the proofs panel shows it after a submit the portal's email kept silent", () => {
    const order = anOrder();
    const { rerender } = render(
      <MemoryRouter>
        <OrderProofsPanel order={order} proofs={[]} actions={actions()} proofEmail="off_for_portal" />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("not-emailed-setting")).toHaveAttribute("href", `/portals/${order.portal_id}`);
    rerender(
      <MemoryRouter>
        <OrderProofsPanel order={order} proofs={[]} actions={actions()} proofEmail="emailed" />
      </MemoryRouter>,
    );
    expect(screen.queryByTestId("not-emailed")).toBeNull();
  });
});
