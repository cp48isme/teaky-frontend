import type { QueueHold } from './releaseUnit';

/** GET /release-units/custom-jobs (backend #376, DRAFT): one custom job
 * waiting for push-out — the order, its one line, a spec summary and why it
 * is custom, in words; `why_code` is the code beside the words. */
export interface CustomJobLine {
  line_item_id: string;
  product: string;
  quantity: number;
  pack_size: number;
  pieces: number;
}

export interface CustomJobWaiting {
  unit_id: string;
  scan_code: string;
  order_id: string | null;
  order_number: string;
  reference: string;
  lines: CustomJobLine[];
  spec_summary: string;
  why_code: string;
  why: string;
  open_holds: QueueHold[];
}

/** A known station and the shop's current name for it (W9). */
export interface StationLabel {
  station: string;
  name: string;
}

/** GET /organizations/me/lane-defaults (L11): each value with why, in words. */
export interface LaneDefaults {
  custom_job_docket_item: { item_code: string; why: string };
  stations: { station: string; name: string; renamed: boolean; why: string }[];
}
