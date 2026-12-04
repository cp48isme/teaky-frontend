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
  /** The job's route in words, and whether it may be changed here (E4, closed until its review). */
  route?: RouteStepRead[];
  route_edit?: RouteEditState;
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

/** A route step as a screen shows it (backend #376 E4): the vendor by name,
 * the state in words — a vendor step says sent, due back, returned. */
export interface RouteStepRead {
  position: number;
  name: string;
  owner_kind: 'station' | 'vendor';
  vendor_name: string;
  state: string;
  state_words: string;
  due_back: string | null;
}

/** Whether a person may change the route here; closed until its review, with the sentence. */
export interface RouteEditState {
  open: boolean;
  sentence: string;
}

/** One step of a route as a person sets it; a vendor step names its vendor as free text. */
export interface RouteEditStep {
  name: string;
  owner_kind: 'station' | 'vendor';
  vendor_name?: string;
  lead_time_days?: number;
}

/** A custom job's specification (backend #376 E3, L4/L11): each field with
 * where its value came from, in words; Docket values are suggestions only. */
export interface JobSpecSuggestion {
  value: string;
  source: string;
  why: string;
  suggested_at: string;
}

export interface JobSpecValue {
  field: string;
  label: string;
  value: string;
  source: string | null;
  why: string;
  suggestions: JobSpecSuggestion[];
}

export interface LineJobSpec {
  line_item_id: string;
  production_unit_id: string | null;
  editable: boolean;
  /** After push-out: the sentence saying it is frozen and what to do instead. */
  frozen: string;
  fields: JobSpecValue[];
}
