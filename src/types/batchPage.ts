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
