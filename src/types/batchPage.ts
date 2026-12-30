import type { BatchSummary, NotePlacedLine } from './production';

/** The batch page's one read (overnight dispatch, 26 Nov 2026, item 1):
 * mirrors `models/schemas/batch_page.py` on the backend. */

export interface BatchPageLine {
  line_item_id: string;
  order_id: string;
  order_ref: string;
  customer: string;
  product: string;
  quantity: number;
  pack_size: number;
  cards: number;
  lane: string | null;
  art_files: number;
  /** Clayton, 11 Dec 2026: this line prints its earlier file while its Taylor
   * art is undecided — the server's sentence; null otherwise. */
  art_warning?: string | null;
  /** Backend #472 (Phase 1 of the proof fix): the line's proof hold is open,
   * so push-out and the bundle refuse the batch for it, and why, by its
   * latest proof: "pending" (waiting for the buyer) or "rejected" (the shop
   * owes a new proof). Null or absent when its proof hold is not open. */
  proof_waiting?: 'pending' | 'rejected' | null;
  /** The server's answer to whether this page offers "Return to the pool"
   * for the line (the return's own refusals applied). */
  return_to_pool_offered?: boolean;
  /** Bead 70ge (Clayton, 15 Dec 2026): the file this line prints from, named
   * as push-out's confirm lists it, and its stored address (`/uploads/…`,
   * opened through AuthedDownloadLink under the upload route's own access
   * check). Null for a line with no print file; absent from an older backend. */
  art_filename?: string | null;
  art_url?: string | null;
}

export interface BatchPageFile {
  kind: string;
  filename: string;
  sha256: string;
  size_bytes: number;
  generated_at: string;
}

export interface BatchPageAuditEntry {
  id: string;
  timestamp: string;
  action: string;
  user_id: string | null;
  /** Who acted, by name (floor walk 4 Dec 2026, F4). */
  user_name?: string | null;
  details: Record<string, unknown> | null;
}

export interface BatchPage {
  summary: BatchSummary;
  lines: BatchPageLine[];
  job_ticket: BatchPageFile | null;
  sheet: BatchPageFile | null;
  lines_with_art: number;
  docket_send_enabled: boolean;
  docket_host: string | null;
  /** 7 Dec 2026 (backend #411): the sentence every change on this batch is
   * refused with when all its orders are cancelled, else null; and the one a
   * push to DocketManager (push-out, bundle) is refused with when any order on
   * it is cancelled. Absent from a backend older than #411. */
  changes_refused?: string | null;
  push_refused?: string | null;
  /** Backend #430: lines placed on a person's note; absent before it. */
  note_placed?: NotePlacedLine[];
  audit: BatchPageAuditEntry[];
}

/** The batch page for a read-only sign-in (Clayton, 8 Dec 2026: "Read-only
 * opens a batch page, yes, with no actions shown there"): mirrors
 * `ReadOnlyBatchLine` / `ReadOnlyBatchPage` in `models/schemas/batch_page.py`.
 * No audit trail, notes, files, art, money, customer or ship-to. */
export interface ReadOnlyBatchLine {
  product: string;
  quantity: number;
  pack_size: number;
  order_ref: string;
  held: boolean;
  /** The open holds' reasons in words, nothing more. */
  hold_reasons: string[];
}

/** One of the batch's own open holds, as words only (Fable, 8 Dec 2026). */
export interface ReadOnlyHold {
  words: string;
}

/** Only the batch facts the read-only view prints (Fable, 8 Dec 2026). No
 * tags (Fable on #480, 12 Dec 2026): an order's tags are text a person types. */
export interface ReadOnlyBatchSummary {
  unit_id: string;
  batch_number: number | null;
  scan_code: string;
  stock: string;
  used: number;
  capacity: number;
  half: boolean;
  blanks: number;
  orders: number;
  lines: number;
  oldest_line_ref: string | null;
  oldest_line_age_seconds: number | null;
  business_entities: string[];
  state_words: string;
  needs_attention: boolean;
  path: BatchSummary['path'];
  empty: boolean;
  cancelled: boolean;
  marked_done_at: string | null;
  holds: ReadOnlyHold[];
}

export interface ReadOnlyBatchPage {
  summary: ReadOnlyBatchSummary;
  changes_refused: string | null;
  push_refused: string | null;
  lines: ReadOnlyBatchLine[];
}
