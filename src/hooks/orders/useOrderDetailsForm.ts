import { useEffect, useRef, useState } from "react";
import { downloadOrderInvoicePdf, updateOrder } from "../../api/orders";
import type { Order } from "../../types/order";
import { useAction } from "../useAction";

/** The Details card's form (the design note's "notes" concern, the split,
 * review 19 Nov 2026, item 12): tracking number, RGI order number, the
 * staff's internal note (Clayton, 7 Dec 2026, "1 (b)": the customer's own
 * note is shown, never edited, here),
 * tags, Save and the invoice download. The fields follow the order each time
 * it is (re)loaded, as the page did. */
export function useOrderDetailsForm(
  orderId: string | undefined,
  order: Order | null,
  loadCount: number,
  setOrder: (order: Order) => void,
) {
  const [trackingNumber, setTrackingNumber] = useState("");
  const [rgiOrderNumber, setRgiOrderNumber] = useState("");
  const [staffNote, setStaffNote] = useState("");

  // What the page set on every fetch: the fields from the loaded order. The
  // order is read through a ref so the effect keys on the load alone — a
  // mutation's setOrder must not reset a field being edited, as it never did.
  const loaded = useRef(order);
  loaded.current = order;
  useEffect(() => {
    const current = loaded.current;
    if (!current) return;
    setTrackingNumber(current.tracking_number || "");
    setRgiOrderNumber(current.rgi_order_number || "");
    setStaffNote(current.staff_note || "");
  }, [loadCount]);

  // Every mutation on this page reports through the status region (30 Oct
  // 2026): the server's reason on failure, what was saved on success. The
  // 29 Oct pass found the RGI order number Save answering a 200 with nothing
  // on screen; it now says "Order details saved".
  const saveDetails = useAction("Order details", (id: string) =>
    updateOrder(id, {
      // Blank clears it (audit 6, P9).
      tracking_number: trackingNumber.trim(),
      rgi_order_number: rgiOrderNumber.trim() || null,
      staff_note: staffNote,
    }),
  );
  const handleSaveDetails = async () => {
    if (!orderId) return;
    const updated = await saveDetails.run(orderId);
    if (updated) setOrder(updated);
  };

  // Tags (t08, 19 Nov 2026): saved on every change, the whole list; the
  // server audits the change.
  const saveTags = useAction("Order tags", (id: string, tags: string[]) =>
    updateOrder(id, { tags }),
  );
  const handleSaveTags = async (tags: string[]) => {
    if (!orderId) return undefined;
    const updated = await saveTags.run(orderId, tags);
    if (updated) setOrder(updated);
    return updated?.tags;
  };

  const downloadInvoice = useAction(
    "Order summary download",
    async (id: string) => {
      const blob = await downloadOrderInvoicePdf(id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `order-summary-${order?.order_number || id}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    },
    { success: false }, // the browser's download is the confirmation
  );
  const downloadingInvoice = downloadInvoice.pending;
  const handleDownloadInvoice = () => {
    if (!orderId) return;
    void downloadInvoice.run(orderId);
  };

  return {
    trackingNumber,
    setTrackingNumber,
    rgiOrderNumber,
    setRgiOrderNumber,
    staffNote,
    setStaffNote,
    handleSaveDetails,
    handleSaveTags,
    downloadingInvoice,
    handleDownloadInvoice,
  };
}

export type OrderDetailsForm = ReturnType<typeof useOrderDetailsForm>;
