import type { Path } from './path';
import type { components } from './generated/api';
/** The production side (day 2, 6 Nov 2026): what the Batches and
 * All Channel Orders screens read. Mirrors models/schemas/docket_send.py
 * and taylor_pull.py on the backend. */

export interface FillCandidateSummary {
  order_ref: string;
  channel: string;
  stock: string;
  slots: number;
  age_seconds: number;
  line_item_ids: string[];
}

/** An open hold on a batch or one of its lines, in words (mirrors OpenHold in
 * models/schemas/docket_send.py). */
export interface OpenHold {
  hold_id: string;
  reason: string;
  why: string;
  opened_by: string | null;
  opened_at: string;
  /** "step 2 Press" for a hold opened from a station. */
  step: string | null;
  /** null: a hold on the batch itself. */
  line_item_id: string | null;
  order_id: string | null;
  order_ref: string | null;
}

export interface BatchSummary {
  unit_id: string;
  batch_number: number;
  /** 1b (backend #415, 7 Dec 2026): why the batch takes no new lines, or
   * null while it is open. Absent from an older backend. */
  closed_to_placement?: string | null;
  /** True exactly when "Reopen to new lines" would be accepted. */
  reopen_offered?: boolean;
  /** The unit's scan code (ruling 14 Nov 2026): what the ticket's barcode encodes. */
  scan_code?: string;
  /** Business entity codes present (13 Nov 2026 evening, C). */
  business_entities?: string[];
  /** Walk 5 (8 Dec 2026, Fable; ruling 4 Nov): the same entities as the
   * reference every read carries — id, code and the entity's own stored
   * name — in the codes' order. "Bills to" prints the names. Absent from an
   * older backend. */
  business_entity_refs?: components['schemas']['BusinessEntityRef'][];
  /** The union of its orders' tags (a26, 18 Nov 2026). */
  tags?: string[];
  stock: string;
  channel: string;
  used: number;
  capacity: number;
  blanks: number;
  /** Andrew, 6 Nov 2026: a half batch is 12 slots at 125 sheets. */
  half?: boolean;
  full: boolean;
  orders: number;
  lines: number;
  channels: string[];
  oldest_line_ref: string | null;
  oldest_line_age_seconds: number | null;
  release_state: string | null;
  /** D4 #9: the newest push-out recorded while sending was off. */
  recorded_not_sent_at?: string | null;
  docket_number: string | null;
  /** #406 (8 Dec 2026): a person recorded this batch's number (its live
   * recording), so it can be withdrawn here. Absent on older backends. */
  docket_number_recorded_by_person?: boolean;
  released_at: string | null;
  released_by_id: string | null;
  cancelled: boolean;
  /** Backend #414 (7 Dec 2026): the batch page's two refusal sentences, on
   * every row of the list, so the list offers what the page offers
   * (lib/batchActions). */
  changes_refused?: string | null;
  push_refused?: string | null;
  /** Fable, Deploy 5 (7 Dec 2026): an open batch with no line on it; it
   * takes the next matching line and offers no Push out and no Mark done. */
  empty?: boolean;
  /** a27 (20 Nov 2026): marked done by a person; it leaves Open. */
  marked_done_at?: string | null;
  marked_done_by_id?: string | null;
  /** Rev 48.1 walk (30 Nov 2026), item 2: the name of the person who marked it done (display name or email), from the backend when it carries it. */
  marked_done_by_name?: string | null;
  /** Reopen after mark done (backend, 16 Dec 2026): the batch is marked done
   * and the server would accept a reopen now (not cancelled, no order on it
   * shipped). Who may reopen is production:reopen's (canReopenBatches).
   * Absent on an older backend: nothing is offered. */
  can_reopen_done?: boolean;
  fill_candidates: FillCandidateSummary[];
  fillable_slots: number;
  line_item_ids: string[];
  /** C1 (step-in report, 28 Nov 2026): where the batch stands and what it waits on. */
  path?: Path | null;
  /** Floor walk 4 Dec 2026 (F2/F3/F5): the open holds, the batch's own first. */
  holds?: OpenHold[];
  /** Fable's note (batch-state-one-answer, 7 Dec 2026; backend pair): the
   * batch's one state, answered by the server — the sentence shown where the
   * status pill was, since when, and the list filters that show it. No
   * screen works a state out for itself. Optional for one rev (expand on the
   * wire). */
  batch_state?: components['schemas']['BatchState'];
  state_words?: string;
  since?: string | null;
  filters?: components['schemas']['BatchListFilter'][];
  /** Fable (8 Dec 2026): the words want a person's eye — held, cancelled,
   * every order cancelled, or an open batch whose last push failed. The
   * screen colours the words by this alone. */
  needs_attention?: boolean;
  /** Push alone (backend PR 1, 8 Dec 2026; Clayton's condition): a batch
   * Push alone made. Auto-push never sends it, so it waits for a person.
   * Absent from an older backend. */
  pushed_alone?: boolean;
  /** When Push alone made it (the unit's created_at); a reopened batch keeps it. */
  pushed_alone_at?: string | null;
  /** The server's sentence while the batch is open, held or empty: why it
   * was not pushed automatically. Null once it is past push-out. */
  why_not_auto_pushed?: string | null;
}

/** The three held counts, under one definition, from the server (the same
 * note): orders held (Held's heading), lines held (All Channel Orders),
 * batches held (the Batches chip). */
export type HeldCounts = components['schemas']['HeldCounts'];
export type BatchListFilter = components['schemas']['BatchListFilter'];

export interface PushOutFile {
  kind: string;
  filename: string;
  sha256: string;
  size_bytes: number;
}

export interface DocketPayloadView {
  service_name: string;
  service_transaction_id: string;
  service_url: string;
  customer_id: string;
  customer_name: string;
  contact_name: string;
  contact_phone: string;
  contact_email: string;
  order_id: string;
  order_date: string;
  order_name: string;
  item_code: string;
  item_name: string;
  quantity: number;
  item_total: string;
  description: string;
  pos: string[];
  cards: number;
}

/** W12 (backend #430): a line placed on a batch on a person's note. */
export interface NotePlacedLine {
  line_item_id: string;
  order_number: string;
  reason: string;
  what: string;
  note: string | null;
  cleared_by: string | null;
  cleared_at: string | null;
  no_art_file: boolean;
  sentence: string;
  /** Clayton, 8 Dec 2026 (item 4 (a)): the server's answer to whether this
   * screen offers "Return to the pool" for the line. Absent on an older
   * backend, and never true on the station card. */
  return_to_pool_offered?: boolean;
  /** Fable on #430 (a): how many other lines of this line's order are on the
   * batch (they go back with it: an order is placed whole), and whether the
   * return would leave the batch empty. Absent on an older backend. */
  other_order_lines_on_batch?: number;
  return_empties_batch?: boolean;
  /** Fable on #430, item 1: how many OTHER orders on the batch have a line
   * waiting in the pool; their lines may move when the return runs the
   * placer. Absent on an older backend. */
  other_orders_waiting_in_pool?: number;
}

/** What returning a note-placed line to the pool did (backend #430). */
export type ReturnToPoolResult = components['schemas']['ReturnToPoolResult'];

export interface PushOutPreview {
  /** Backend #430; absent before it. */
  note_placed?: NotePlacedLine[];
  unit_id: string;
  batch_number: number;
  stock: string;
  used: number;
  capacity: number;
  blanks: number;
  half?: boolean;
  sheets_per_run?: number;
  orders: number;
  lines: number;
  docket_send_enabled: boolean;
  docket_host: string | null;
  existing_docket_number: string | null;
  payload: DocketPayloadView | null;
  payload_xml: string | null;
  payload_sha256: string | null;
  payload_problem: string | null;
  /** D7: which piece is missing — docket_customer or item_code. */
  payload_missing?: string | null;
  files: PushOutFile[];
  /** Backend #463 (Fable, 8 Dec 2026): the sentence push-out would refuse
   * this batch with now, in push-out's own words; null when it would go on. */
  push_out_refusal?: string | null;
  /** Clayton, 11 Dec 2026: one sentence per line printing its earlier file
   * while its Taylor art is undecided; computed by the server when read. */
  art_warnings?: string[];
}

export interface PushOutResult {
  unit_id: string;
  attempted_at: string;
  sent: boolean;
  docket_send_enabled: boolean;
  docket_number: string | null;
  needs_human: boolean;
  reason: string | null;
  release_state: string | null;
  payload_sha256: string | null;
}

/** What one run of the press-run placer did (POST /intake/taylor/place-pool). */
export interface PlacePoolResult {
  units_created: number;
  placements_added: number;
  placements_removed: number;
  lines_placed: number;
  lines_returned_to_pool: number;
  holds_opened: number;
  holds_closed: number;
  full_units: number;
  changed: boolean;
}

/** One Taylor pull, as GET /intake/taylor/pulls reads it (latest first). */
export interface TaylorPull {
  id: string;
  trigger: string;
  status: 'running' | 'ok' | 'warning' | 'session_expired' | 'failed';
  started_at: string;
  finished_at: string | null;
  orders_seen: number;
}

/** "Fetch now" on one held Taylor line (fix C, 6 Dec 2026): that line's art
 * only, never a pull of the window; ``sentence`` says what happened. */
export interface LineArtFetchResult {
  line_id: string;
  po: string;
  line_no: number;
  art_state: 'missing' | 'fetched' | 'hold' | 'not_needed';
  art_error: string | null;
  attached: boolean;
  sentence: string;
}

export interface TaylorPoolLine {
  id: string;
  po: string;
  line_no: number;
  product: string;
  quantity: number;
  pack: number;
  cards: number;
  source_created_at: string;
  received_at: string;
  art_state: 'missing' | 'fetched' | 'hold' | 'not_needed';
  art_error: string | null;
  /** Ruling 20 Nov 2026: 'stocked_goods' for a pick-and-pack line (no art step, never a press run). */
  lane?: string;
  /** 20 Nov 2026: the Taylor grid's customer column. */
  customer?: string;
  held_by: string[];
  stock: string;
  // One pool (9 Nov 2026): the canonical line this raw row became.
  line_item_id: string | null;
  order_number: string | null;
  /** Clayton, 11 Dec 2026 (17:07): the written line's order, and whether Held
   * offers staff's upload on this row (its art is held for a reason no pull
   * can fix). Absent from an older backend. */
  order_id?: string | null;
  upload_offered?: boolean;
  canonical_state: 'pending' | 'written' | 'blocked';
  canonical_error: string | null;
  /** Backend #416 (7 Dec 2026): Taylor's own status, and what it means when
   * it stops the PO. A stopped row is blocked and never written; its
   * canonical_error is the sentence. Absent from an older backend. */
  taylor_status?: string | null;
  taylor_stop?: 'cancelled' | 'shipped' | null;
  /** W17 (Clayton, 7 Dec 2026): where Taylor's latest pull differs from the
   * order line already written (product, quantity, pack). A pull never
   * changes the written line; a person decides. Absent from an older backend. */
  differs_from_written?: { field: string; taylor: string; written: string }[];
}

/** The spec library (board 5): where a product's stock came from. */
export type SpecSource = 'person' | 'import' | 'history' | 'docket';

export interface StockEvidence {
  kind: 'prior_units' | 'customer_products' | 'description_tokens' | 'person_note' | string;
  stock: string;
  detail: string;
}

export interface SpecAssertion {
  id: string;
  organization_id: string;
  product_key: string;
  attribute: string;
  value: string;
  source: SpecSource;
  asserted_by_id: string | null;
  asserted_at: string;
  evidence: StockEvidence[];
  superseded_by: string | null;
}

export interface SpecHistoryEntry extends SpecAssertion {
  asserted_by: string | null;
}

export interface SpecLibraryRow {
  product_key: string;
  /** Item 3 (23 Nov 2026): the product as the channel describes it; '' when no pool line carries one. */
  product_name?: string;
  value: string;
  not_batched: boolean;
  source: SpecSource;
  asserted_by_id: string | null;
  asserted_by: string | null;
  asserted_at: string;
  evidence: StockEvidence[];
  prior_units: number;
  agrees: boolean | null;
}

export interface StockSuggestion {
  stock: string;
  evidence: StockEvidence[];
}

export interface SpecSuggestion {
  product_key: string;
  library: SpecAssertion | null;
  proposals: SpecAssertion[];
  history: StockSuggestion[];
  leading_source: 'library' | 'history' | 'none' | string;
  leading_value: string | null;
  agrees: boolean | null;
}

/** #197's shop settings: the press-run switches, hold age, name, timezone. */
export interface ProductionSettings {
  split_when_unplaceable: boolean;
  gang_whole_orders: boolean;
  hold_age_days: number;
  shop_name: string;
  timezone: string;
  /** a26 (18 Nov 2026): how the Batches page opens for the shop; a browser's toggle overrides it. */
  production_view?: 'cards' | 'list';
  /** Ruling 20 Nov 2026: the bridge writes batch files to the job-tickets folder only while this is on; off by default, audited. */
  bridge_bundles_enabled?: boolean;
}

/** Tags editing (t08, 19 Nov 2026): a customer → tags rule the intake applies
 * to every order of that customer (#264); '' channel means every channel. */
export interface CustomerTagRule {
  customer_match: string;
  channel: string;
  tags: string[];
}

export interface TagRules {
  customer_tags: CustomerTagRule[];
}

/** The shop's tag list for the pickers: the tags on its orders plus its rules' tags. */
export interface ShopTagList {
  tags: string[];
}

/** Day 5 (7 Nov 2026), Part B — the station view (canvas board 3). */
export interface RouteStep {
  id: string;
  production_unit_id: string;
  position: number;
  name: string;
  owner_kind: 'station' | 'vendor';
  owner_id: string | null;
  state: 'pending' | 'at' | 'done' | 'skipped';
  entered_at: string | null;
  left_at: string | null;
  note: string | null;
}

/** An open hold on the batch itself, with what is wrong as the person wrote
 * it (3 Dec 2026, R1–R3): the station shows it and releases it by its id. */
export interface BatchHold {
  hold_id: string;
  reason: string;
  why: string;
  detail: string;
  opened_by: string | null;
  opened_at: string;
  /** "step 2 Press" (floor walk 4 Dec 2026). */
  step?: string | null;
  /** S2: placed on the floor; the floor's own Release clears it. */
  from_station?: boolean;
}

export interface StationView {
  /** Backend #430; absent before it. */
  note_placed?: NotePlacedLine[];
  unit_id: string;
  batch_number: number;
  stock: string | null;
  docket_number: string | null;
  steps: RouteStep[];
  expected: RouteStep | null;
  expected_scan: 'arrived' | 'done' | null;
  /** The batch's own hold ("Hold this batch"): a scan is refused while it is
   * open (backend #363, ruling 1 Dec 2026, 16:00). A hold on one of its lines
   * is not this; it comes in line_holds. */
  held: boolean;
  /** The batch's own open holds with their reasons (3 Dec 2026). */
  batch_holds?: BatchHold[];
  /** Open holds on the batch's lines (e.g. no art file yet): a warning, never
   * a refusal. Absent from a backend older than #363. */
  line_holds?: LineHoldWarning[];
  /** D4 (5 Dec 2026): marked done by hand; nothing is expected. */
  marked_done_at?: string | null;
  /** D7: the unit's name on the floor — "Batch N", else its order's PO. */
  label?: string;
  /** Item 2 (7 Dec 2026, pair of backend orders/cancelled-refuses-2026-12-07):
   * every line on the unit belongs to a cancelled order, so the server refuses
   * a scan or a hold. Absent from an older backend; the refusal stands either way. */
  all_lines_cancelled?: boolean;
}

export interface LineHoldWarning {
  hold_id: string;
  line_item_id: string;
  reason: string;
  detail: string | null;
  opened_at: string;
}

export interface StationScan {
  at: string;
  scan: 'arrived' | 'done' | 'refused' | 'hold' | 'undone' | 'released';
  unit_id: string;
  batch_number: number | null;
  position: number | null;
  step: string | null;
  scanned_by: string;
  station: string;
  detail: string;
}

export interface ScanResult {
  unit_id: string;
  batch_number: number;
  step: RouteStep;
  scanned_at: string;
  scanned_by: string;
  station: string;
  next_expected: RouteStep | null;
  /** The server's Undo window for this scan, seconds (F9, 4 Dec 2026). */
  undo_seconds?: number;
}

/** The Undo's answer (20 s window since 4 Dec 2026, Clayton's word) (backend #363): the step moved back one. */
export interface ScanUndoResult {
  unit_id: string;
  batch_number: number;
  step: RouteStep;
  undone_scan_id: string;
  undone_at: string;
  scanned_by: string;
  station: string;
  next_expected: RouteStep | null;
}

export interface StationHoldResult {
  unit_id: string;
  batch_number: number;
  hold_id: string;
  step: RouteStep | null;
  opened_by: string;
  detail: string;
  /** True when the batch was already held by a person: the answer is that
   * first hold (its step and opened_by), and this press's note is kept only
   * in Last scans (backend #439, 8 Dec 2026). */
  already_held?: boolean;
}

/** The mark-done answer (D4): the plan (confirm false) or what was applied. */
export interface MarkDoneResult {
  applied: boolean;
  reason: string;
  units: { unit_id: string; batch_number: number; steps_remaining: number; steps_skipped: number; marked_done_at?: string | null }[];
}

/** Reopen after mark done (backend, 16 Dec 2026): one step mark done skipped,
 * and the state reopening gives it back (from the mark-done record, else the
 * step's own timestamps). */
export interface ReopenedStep {
  position: number;
  name: string;
  from: string;
  to: string;
  source: 'mark_done_record' | 'timestamps';
}

/** confirm false: the plan, nothing written (applied false); confirm true: applied. */
export interface ReopenAfterDoneResult {
  applied: boolean;
  reason: string;
  unit_id: string;
  batch_number: number;
  steps: ReopenedStep[];
  marked_done_at: string;
  marked_done_by_id: string | null;
  reopened_at: string | null;
}

/** Stocked goods end to end (dispatch 23 Nov 2026, item 1): a pick-and-pack
 * shipment unit, its picked state and its shipping row once written. */
export interface StockedGoodsLine {
  line_item_id: string;
  product: string;
  product_name: string;
  quantity: number;
  pack_size: number;
}

export interface StockedGoodsFile {
  file_id: string;
  filename: string;
  sha256: string;
  size_bytes: number;
  generated_at: string;
}

export interface StockedGoodsUnit {
  unit_id: string;
  /** D7: the ticket's scan code, as the floor scans it. */
  scan_code?: string;
  order_id: string;
  po: string;
  order_number: string | null;
  customer: string;
  received_at: string;
  age_seconds: number;
  lines: StockedGoodsLine[];
  /** The PO also carries press-run lines: the two kinds ship separately and the row says so. */
  mixed_po: boolean;
  picked_at: string | null;
  picked_by_id: string | null;
  shipping_csv: StockedGoodsFile | null;
}

export interface MarkPickedResult {
  applied: boolean;
  unit: StockedGoodsUnit;
  shipping_rows: number;
  mixed_po_note: string | null;
}


/** What a scanned barcode names in the caller's shop (`GET /production/floor/resolve`):
 * the job ticket's barcode is a production unit's eight-character scan code; the
 * ticket sheet's, one per card, is a line's. Never a UUID in a barcode (ruling 14 Nov 2026). */
export interface BarcodeResolution {
  kind: 'unit' | 'line';
  scan_code: string;
  unit_id: string;
  batch_label: string;
  line_item_id: string | null;
  order_number: string | null;
  reference: string | null;
}
