/** Where did this order go (backend item 2, dispatch 17–18 Nov 2026):
 * `GET /orders/{order_id}/whereabouts`. Shapes mirror
 * `models/schemas/whereabouts.py`. */

import type { components } from './generated/api';
import type { Path } from './path';

export interface ScanEvent {
  at: string;
  scan: string;
  position: number;
  step: string;
  scanned_by: string;
  station: string;
}

export interface UnitLocation {
  state: 'none' | 'at' | 'out' | 'next' | 'done' | string;
  position: number | null;
  step: string;
  since: string | null;
}

export interface WhereaboutsHold {
  reason: string;
  detail: string | null;
  opened_at: string;
  cleared_at: string | null;
  cleared_how: string | null;
}

export interface WhereaboutsUnit {
  unit_id: string;
  kind: string;
  reference: string;
  formation: string;
  ordinal: number;
  release_state: string | null;
  scan_code: string;
  docket_number: string | null;
  business_entity: string;
  /** Walk 5 (9 Dec 2026, Fable): the unit's entity as a reference (id, code,
   * stored name); "Bills to" prints the name. Absent from an older backend. */
  business_entity_ref?: components['schemas']['BusinessEntityRef'] | null;
  pushed_at: string | null;
  cancelled_at: string | null;
  line_item_ids: string[];
  location: UnitLocation;
  scans: ScanEvent[];
  holds: WhereaboutsHold[];
  /** C1: the unit's step and what it waits on, as data. */
  path?: Path | null;
}

export interface WhereaboutsLine {
  line_item_id: string;
  line_no: number;
  product: string;
  quantity: number;
  pack_size: number;
  cards: number;
  scan_code: string;
  shipment_unit_id: string | null;
  production_unit_id: string | null;
  art_source: string;
}

export interface WhereaboutsPush {
  unit_id: string;
  at: string;
  by: string;
  outcome: string;
  docket_number: string | null;
}

export interface OrderShipment {
  shipped_at: string;
  tracking: string;
  carrier: string;
}

export interface OrderWhereabouts {
  order_id: string;
  order_ref: string;
  order_number: string;
  channel: string;
  customer: string;
  business_entity: string;
  /** Walk 5 (9 Dec 2026, Fable): the order's entity as a reference (id,
   * code, stored name); "Bills to" prints the name. Absent from an older backend. */
  business_entity_ref?: components['schemas']['BusinessEntityRef'] | null;
  placed_at: string;
  /** 'day' for a Taylor order: placed_at names a date, not a clock time. */
  placed_at_precision?: components['schemas']['PlacedAtPrecision'];
  status: string;
  release_state: string | null;
  tags: string[];
  lines: WhereaboutsLine[];
  units: WhereaboutsUnit[];
  pushes: WhereaboutsPush[];
  shipped: OrderShipment | null;
  last_scan: ScanEvent | null;
  waiting_on: string[];
  /** C1: the order's step — where its slowest live unit stands — beside the prose. */
  path?: Path | null;
}
