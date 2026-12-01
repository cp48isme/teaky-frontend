import { useState } from "react";
import type { LineItem, Order, OrderFile } from "../../types/order";
import AuthedDownloadLink from '../ui/AuthedDownloadLink';
import { recipientText } from "../../lib/recipientText";
import { staffArtworkLine } from "../../lib/artworkCopy";
import { channelWords } from "../../lib/plainWords";
import { isShadowReader } from "../../lib/roles";
import { listOrderFiles } from "../../api/orderFiles";
import { changeLineLane, setLineArt } from "../../api/orderEdits";
import InPlaceEdit from "./InPlaceEdit";

interface Props {
  order: Order;
  /** C3 (1 Dec 2026): a line's lane and art edited in place; the refreshed order comes back. */
  onOrderChanged?: (order: Order) => void;
  readOnly?: boolean;
}

const LANES: Array<["press_run" | "stocked_goods", string]> = [
  ["press_run", "Press run — ganged onto a sheet"],
  ["stocked_goods", "Stocked goods — picked from the shelf, never printed"],
];

function LineEdits({ order, item, onOrderChanged, readOnly }: { order: Order; item: LineItem; onOrderChanged: (order: Order) => void; readOnly: boolean }) {
  const [lane, setLane] = useState<"press_run" | "stocked_goods">(item.lane === "stocked_goods" ? "stocked_goods" : "press_run");
  const [files, setFiles] = useState<OrderFile[] | null>(null);
  const [fileId, setFileId] = useState("");
  const loadFiles = async () => {
    if (files !== null) return;
    const list = await listOrderFiles(order.id);
    setFiles(list);
    if (list.length > 0) setFileId(list[0].id);
  };
  return (
    <div className="mt-1 space-y-1" data-testid={`line-edits-${item.id}`}>
      <p className="text-xs text-gray-700" data-testid={`line-lane-${item.id}`}>
        Lane: {item.lane ? channelWords(item.lane) : "not set yet"}
      </p>
      <InPlaceEdit
        what="Lane"
        testId={`lane-${item.id}`}
        readOnly={readOnly}
        fields={
          <label className="block text-xs font-medium text-gray-500">
            Lane
            <select value={lane} onChange={(e) => setLane(e.target.value as "press_run" | "stocked_goods")} className="mt-1 block w-full rounded border border-gray-300 px-2 py-1.5 text-sm" data-testid={`lane-${item.id}-select`}>
              {LANES.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
            <span className="mt-1 block text-xs font-normal text-gray-500">A line already in a batch, shipping with other lines, or released is the floor's to move; the answer says so.</span>
          </label>
        }
        save={async (why) => onOrderChanged(await changeLineLane(order.id, item.id, { lane, why }))}
      />
      <div onFocusCapture={() => void loadFiles()} onClickCapture={() => void loadFiles()}>
        <InPlaceEdit
          what="Art file"
          testId={`art-${item.id}`}
          readOnly={readOnly}
          fields={
            <label className="block text-xs font-medium text-gray-500">
              Use one of this order's files as the art
              {files === null ? (
                <span className="mt-1 block text-xs font-normal text-gray-500">Reading the files…</span>
              ) : files.length === 0 ? (
                <span className="mt-1 block text-xs font-normal text-gray-500" data-testid={`art-${item.id}-none`}>No files on this order yet — upload one in Files below first.</span>
              ) : (
                <select value={fileId} onChange={(e) => setFileId(e.target.value)} className="mt-1 block w-full rounded border border-gray-300 px-2 py-1.5 text-sm" data-testid={`art-${item.id}-select`}>
                  {files.map((f) => (
                    <option key={f.id} value={f.id}>{f.filename}</option>
                  ))}
                </select>
              )}
            </label>
          }
          save={async (why) => {
            if (!fileId) throw new Error("Pick a file first — upload one in Files below if there is none.");
            onOrderChanged(await setLineArt(order.id, item.id, { file_id: fileId, why }));
          }}
        />
      </div>
    </div>
  );
}

/** Line items and the totals (the split, review 19 Nov 2026, item 12); each
 * line's lane and art file edited where they are shown (C3, 1 Dec 2026). */
export default function OrderLinesPanel({ order, onOrderChanged, readOnly = isShadowReader() }: Props) {
  return (
    <div className="rounded-lg border bg-white p-4">
      <h3 className="font-medium text-gray-900">Line Items</h3>
      <div className="mt-3 space-y-3">
        {order.line_items.map((item) => (
          <div
            key={item.id}
            className="flex items-center justify-between border-b pb-3 last:border-0"
          >
            <div>
              <p className="text-sm font-medium text-gray-900">
                {item.product_name}
              </p>
              <p className="text-xs text-gray-500">
                {item.product_sku && `SKU: ${item.product_sku} | `}
                Qty: {item.quantity}
                {item.size && ` | Size: ${item.size}`}
                {item.color && ` | Color: ${item.color}`}
              </p>
              {item.recipients && item.recipients.length > 0 && (
                <p className="text-xs text-gray-700">
                  For: {item.recipients.map(recipientText).join("; ")}
                </p>
              )}
              <p
                className={`mt-1 text-xs font-medium ${
                  item.artwork_disposition === "changes_new_proof"
                    ? "text-amber-700"
                    : "text-gray-700"
                }`}
              >
                {staffArtworkLine(item)}
              </p>
              {item.artwork_change_note && (
                <p className="text-xs text-gray-700">
                  Changes: {item.artwork_change_note}
                </p>
              )}
              {item.artwork_upload_url && (
                <AuthedDownloadLink
                  href={item.artwork_upload_url}
                  className="text-xs text-teak-dark hover:text-teak"
                >
                  {item.art_source === "shop_held" ? "The art on this line (the shop's file)" : item.art_source === "channel_supplied" ? "The art on this line (the channel's file)" : "New art uploaded by the buyer"}
                </AuthedDownloadLink>
              )}
              {onOrderChanged ? <LineEdits order={order} item={item} onOrderChanged={onOrderChanged} readOnly={readOnly} /> : null}
              {item.needs_proof && (
                <span
                  className={`mt-1 inline-block text-xs font-medium ${
                    item.proof_status === "approved"
                      ? "text-green-600"
                      : item.proof_status === "rejected"
                        ? "text-red-600"
                        : "text-yellow-600"
                  }`}
                >
                  Proof: {item.proof_status || "needed"}
                </span>
              )}
            </div>
            <p className="text-sm font-medium">
              {item.line_total == null || item.unpriced
                ? "unpriced"
                : `$${Number(item.line_total).toFixed(2)}`}
            </p>
          </div>
        ))}
      </div>
      <div className="mt-3 border-t pt-3 space-y-1 text-sm">
        <div className="flex justify-between text-gray-600">
          <span>
            Subtotal
            {(order.unpriced_lines ?? 0) > 0 && (
              <span className="ml-2 text-xs text-amber-700">
                excludes {order.unpriced_lines} unpriced line
                {order.unpriced_lines === 1 ? "" : "s"}
              </span>
            )}
          </span>
          <span>${Number(order.subtotal).toFixed(2)}</span>
        </div>
        <div className="flex justify-between text-gray-600">
          <span>Shipping</span>
          <span>${Number(order.shipping_cost).toFixed(2)}</span>
        </div>
        {Number(order.tax_amount) > 0 && (
          <div className="flex justify-between text-gray-600">
            <span>Tax</span>
            <span>${Number(order.tax_amount).toFixed(2)}</span>
          </div>
        )}
        <div className="flex justify-between font-medium">
          <span>Total</span>
          <span>${Number(order.total).toFixed(2)}</span>
        </div>
      </div>
    </div>
  );
}
