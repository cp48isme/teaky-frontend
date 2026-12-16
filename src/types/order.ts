import type { components } from './generated/api';
import type { CustomerEmailOutcome } from './portal';
import type { ArtworkDisposition } from "./cart";

export type ReleaseState =
  "held_for_proof" | "releasing" | "released" | "retryable" | "needs_human";
export interface ShippingAddress {
  name: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  /** Who receives the parcel at the property (S85 item 8). */
  attention?: string;
  phone?: string;
}

export interface VariableDatum {
  key: string;
  value: string | null;
  file_id: string | null;
  position: number;
}

/** One change to a line's art, and whether staff can add or replace it now
 * (staff order read; backend #436), as the generated types say them. */
export type LineArtHistoryEntry = components['schemas']['LineArtHistoryEntry'];
export type LineArtChange = components['schemas']['LineArtChange'];

export interface LineItem {
  id: string;
  order_id: string;
  /** Ruling 23 Nov 2026 (item 1a): the stored lane — press_run or stocked_goods; null on a line written before the backfill. */
  lane?: string | null;
  product_id: string;
  product_name: string;
  product_sku: string | null;
  /** Packs of pack_size pieces; unit_price is per pack; pieces = quantity × pack_size. */
  quantity: number;
  pack_size?: number;
  pieces?: number;
  size: string | null;
  price_option?: string | null;
  color: string | null;
  /** Null with unpriced set when the channel sent no price (ruling 9 Nov 2026): never 0.00. */
  unit_price: number | null;
  line_total: number | null;
  unpriced?: boolean;
  needs_proof: boolean;
  proof_status: string | null;
  /** The buyer's artwork declaration the line was placed with (S88). */
  artwork_disposition?: ArtworkDisposition;
  artwork_change_note?: string | null;
  artwork_upload_url?: string | null;
  /** Staff order read only: add or replace this line's art (7 Dec 2026). */
  art_change?: LineArtChange | null;
  /** H v3: the line's shipment unit and production unit (null until formed). */
  shipment_unit_id?: string | null;
  production_unit_id?: string | null;
  /** When the source says the line was created, and when Teaky first saw it. */
  source_created_at?: string | null;
  received_at?: string | null;
  /** Variable data as the source sent it: text (empty = empty slot) or a file. */
  variable_data?: VariableDatum[];
  recipients?: {
    name: string;
    title?: string | null;
    email?: string | null;
    phone?: string | null;
  }[];
  created_at: string;
}

export interface Order {
  id: string;
  order_number: string;
  /** The order's own source (orders.channel): a portal order is standard or
   * managed; an intake channel's is taylor, pagedna or inspire. */
  channel?: 'standard' | 'managed' | 'taylor' | 'pagedna' | 'inspire';
  portal_id: string;
  user_id: string;
  organization_id: string;
  status: string;
  /** Set only on the on-behalf create response (backend #413): whether the
   * customer was emailed the confirmation. */
  customer_emailed?: CustomerEmailOutcome | null;
  payment_status: string;
  payment_method: string | null;
  stripe_payment_intent_id: string | null;
  subtotal: number;
  shipping_cost: number;
  tax_amount: number;
  total: number;
  shipping_address: ShippingAddress;
  po_number: string | null;
  /** The buyer's wanted-by date (YYYY-MM-DD), optional; information only. */
  needed_by?: string | null;
  ordering_contact?: OrderContact | null;
  for_whom?: OrderContact | null;
  reordered_from_order_id?: string | null;
  notes: string | null;
  /** The staff's internal note; the customer never sees it (7 Dec 2026). */
  staff_note?: string | null;
  tags: string[];
  /** Where proofs go (the portal's support contact by default) and the buyer's copy. */
  proof_email?: string | null;
  proof_cc_email?: string | null;
  line_items: LineItem[];
  /** Lines with no price (ruling 9 Nov 2026); the totals exclude them. */
  unpriced_lines?: number;
  placed_by_id: string | null;
  placed_at: string;
  approved_at: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  /** Staff tasks on the order (backend W6, 7 Dec 2026): "payment to settle"
   * and "cancel it in DocketManager by hand" after a cancel, plus a channel's
   * own follow-ups. Closed by a person with a reason. Absent on older backends. */
  follow_ups?: OrderFollowUp[];
  tracking_number: string | null;
  dm_order_id: string | null;
  /** #406 (8 Dec 2026): a person recorded the order's number (its live
   * recording), so it can be withdrawn here. Staff read only. */
  docket_number_recorded_by_person?: boolean;
  /** RGI's own order number for this job (ruling 2026-10-20); set by printer staff. */
  rgi_order_number?: string | null;
  /**
   * Hold-and-release (ruling 2026-10-20). null: the order went to DocketManager
   * at placement. held_for_proof: a changed order waiting on the buyer's proof
   * approval; released by a person from the order page. releasing: the push is
   * in flight. released: in DocketManager. retryable: the release failed before
   * DocketManager made the job; release again. needs_human: the outcome is
   * unknown; someone checks DocketManager and links the job or marks it absent.
   */
  release_state?: ReleaseState | null;
  /** Release units (H v2): one per RGI order the lines are placed as; filled on the order detail read. */
  release_units?: import("./releaseUnit").ReleaseUnit[];
  released_at?: string | null;
  release_attempts?: number;
  production_status: string | null;
  production_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateOrderFromCartRequest {
  cart_id: string;
  shipping_address: ShippingAddress;
  payment_method?: string;
  po_number?: string;
  /** "When do you need these by?" (YYYY-MM-DD), optional. */
  needed_by?: string;
  notes?: string;
  /** "Send proofs to"; blank means the portal's support contact. */
  proof_email?: string;
}

export interface UpdateOrderRequest {
  notes?: string;
  /** The staff's internal note (7 Dec 2026); the order page edits this. */
  staff_note?: string;
  tags?: string[];
  /** Blank clears it (the server stores none). */
  tracking_number?: string;
  rgi_order_number?: string | null;
}

export interface UpdateOrderStatusRequest {
  status: string;
  /** Shipped without a tracking number needs a reason (Clayton, 7 Dec 2026). */
  reason?: string;
}

/** Mark shipped (Clayton, 7 Dec 2026 15:55): the tracking number, or
 * without one a reason of 3 characters or more. */
export interface MarkShippedRequest {
  tracking_number?: string;
  reason?: string;
}

export interface OnBehalfLineItem {
  product_id: string;
  quantity: number;
  size?: string;
  color?: string;
  /** Day 5 (7 Nov 2026): the artwork declaration taken from the customer (S88). */
  artwork_disposition?: 'reuse_unchanged' | 'changes_new_proof' | 'no_artwork';
}

/** A person on an order (#198, Part B 5 Nov 2026): a name plus title, email, phone. */
export interface OrderContact {
  name: string;
  title?: string | null;
  email?: string | null;
  phone?: string | null;
}

export interface CreateOrderOnBehalfRequest {
  portal_id: string;
  customer_id?: string;
  customer_email?: string;
  customer_name?: string;
  items: OnBehalfLineItem[];
  shipping_address: ShippingAddress;
  payment_method: "invoice_later" | "stripe";
  po_number?: string;
  /** The note the customer sees under "Your notes". The order-entry form
   * leaves it empty: what staff type here is theirs (staff_note). */
  notes?: string;
  /** The staff's internal note; the customer never sees it (7 Dec 2026). */
  staff_note?: string;
  /** Day 5: the widened on-behalf path (#198). needed_by is never copied on a reorder. */
  needed_by?: string | null;
  channel?: 'standard' | 'managed';
  ordering_contact?: OrderContact | null;
  for_whom?: OrderContact | null;
  reordered_from_order_id?: string | null;
}

export interface LinkDocketManagerOrderRequest {
  /** The DocketManager order number a person found after an unknown release outcome. */
  dm_order_number: string;
  /** Why (8 Dec 2026, #406): required, 3+ characters; the server refuses without it. */
  reason: string;
}

export interface CancelOrderRequest {
  reason: string;
  refund?: boolean;
}

/** A batch the cancel path took this order's lines out of (backend
 * VoidedBatch). */
export interface VoidedBatch {
  unit_id: string;
  batch_number: number;
  lines_left: number;
  pushed_out: boolean;
}

/** A batch past push-out that keeps the line (backend KeptBatch, Clayton's
 * rule 1(b), 7 Dec 2026): the sheet still carries it; `why` says, in words,
 * what closed the batch ("recorded 26 Nov, not sent", "started at Press",
 * "marked done 26 Nov", "in DocketManager as #123"). */
export interface KeptBatch extends VoidedBatch {
  why: string;
}

/** What the one cancel path does (or did) to an order's parts. */
export interface OrderShutDown {
  left_batches: VoidedBatch[];
  recorded_against_pushed: KeptBatch[];
  holds_closed: number;
  proofs_withdrawn: number;
  units_cancelled: string[];
}

/** POST /orders/{id}/finish-cancel: confirm false returns the plan, takes
 * no reason and writes nothing; confirm true needs a reason and applies it. */
export type FinishCancelRequest = { confirm: false } | { reason: string; confirm: true };

export interface FinishCancelResult {
  order_id: string;
  applied: boolean;
  /** None on a plan asked for without one. */
  reason: string | null;
  plan: OrderShutDown;
  cancelled_at_set: boolean;
  /** The server's own "nothing is left to cancel" (Fable on #434). */
  nothing_left: boolean;
}

export interface OrderFile {
  id: string;
  order_id: string;
  filename: string;
  file_url: string;
  file_size_bytes: number;
  mime_type: string;
  file_category: string;
  uploaded_by_id: string;
  created_at: string;
}

export interface UpdateProductionStatusRequest {
  production_status: string;
  notes?: string;
}

export interface InvoiceLineItem {
  product_name: string;
  product_sku: string | null;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface InvoiceData {
  invoice_number: string;
  order_id: string;
  order_number: string;
  organization_name: string;
  customer_name: string;
  customer_email: string;
  shipping_address: ShippingAddress;
  line_items: InvoiceLineItem[];
  subtotal: number;
  shipping_cost: number;
  tax_amount: number;
  total: number;
  payment_status: string;
  issued_at: string;
}

export const PRODUCTION_STATUSES = [
  "received",
  "in_prepress",
  "printing",
  "finishing",
  "quality_check",
  "ready_to_ship",
  "shipped",
  "picked_up",
] as const;

export type ProductionStatus = (typeof PRODUCTION_STATUSES)[number];

/** One staff task on an order (backend W6, 7 Dec 2026). */
export interface OrderFollowUp {
  key: string;
  text: string;
  done: boolean;
  done_by_id?: string | null;
  done_at?: string | null;
  done_reason?: string | null;
}

/** Clayton, 7 Dec 2026 16:05: how a held order's tax is settled. */
export type TaxSettlementWay = 'recalculate' | 'enter' | 'exempt';

export interface SettleTaxRequest {
  way: TaxSettlementWay;
  amount?: string;
  reason?: string;
}

/** Price override on a placed order (backend, 16 Dec 2026): a priced
 * line's price per pack changed by printer_admin or the desk, with a reason.
 * confirm false previews and writes nothing. */
export interface LinePriceOverrideRequest {
  unit_price: string;
  reason: string;
  confirm?: boolean;
}

export interface MoneyChange {
  before: number;
  after: number;
}

export interface LinePriceOverrideResult {
  order_id: string;
  order_number: string;
  line_item_id: string;
  line_no: number;
  saved: boolean;
  unit_price: MoneyChange;
  line_total: MoneyChange;
  subtotal: MoneyChange;
  total: MoneyChange;
  tax_amount: number;
  tax_recalculated: boolean;
  tax_note: string | null;
  payment_to_settle: boolean;
  settle_sentence: string | null;
  sentence: string;
}

export interface SettleTaxResult {
  order_id: string;
  way: TaxSettlementWay;
  tax_amount: string;
  total: string;
  holds_closed: number;
}
