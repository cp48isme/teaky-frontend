import { apiRequest } from "./client";
import type { Order } from "../types/order";
import type { HeldCounts } from "../types/production";
import type {
  HeldQueueEntry,
  ClearHoldRequest,
  HoldResolution,
  ReleaseUnit,
} from "../types/releaseUnit";

/** The three held counts, one definition, one answer (backend pair of
 * batch-state-one-answer): no screen counts held for itself. */
export async function getHeldCounts(): Promise<HeldCounts> {
  return apiRequest<HeldCounts>("/release-units/held-counts");
}

/** Release units (H v3): the per-unit release machine for the order desk. */
export async function listHeldQueue(): Promise<HeldQueueEntry[]> {
  return apiRequest<HeldQueueEntry[]>("/release-units/queue");
}

/** Release a shipment group (forms and releases its production group) or
 * re-release a retryable production group. Returns the order, both levels. */
export async function releaseUnit(unitId: string): Promise<Order> {
  return apiRequest<Order>(`/release-units/${unitId}/release`, {
    method: "POST",
  });
}

/** 7 Dec 2026 (backend #411, L11): on a cancelled order, settling what
 * DocketManager did with the push takes a reason, audited. */
export async function linkUnit(
  unitId: string,
  dmOrderNumber: string,
  reason?: string,
): Promise<ReleaseUnit> {
  return apiRequest<ReleaseUnit>(`/release-units/${unitId}/link`, {
    method: "POST",
    body: JSON.stringify(reason ? { dm_order_number: dmOrderNumber, reason } : { dm_order_number: dmOrderNumber }),
  });
}

/** 1b (backend #415, 7 Dec 2026): a person reopens a closed batch to new
 * lines, with a reason (audited). */
export interface ReopenToPlacementResult {
  unit_id: string;
  batch_number: number;
  reopened_at: string;
  reason: string;
  lines_placed: number;
}

export async function reopenToPlacement(unitId: string, reason: string): Promise<ReopenToPlacementResult> {
  return apiRequest<ReopenToPlacementResult>(`/release-units/${unitId}/reopen-to-placement`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

export async function unitNotFound(unitId: string, reason?: string): Promise<ReleaseUnit> {
  return apiRequest<ReleaseUnit>(`/release-units/${unitId}/not-found`, reason
    ? { method: "POST", body: JSON.stringify({ reason }) }
    : { method: "POST" });
}

export async function clearUnitHold(
  unitId: string,
  holdId: string,
  resolution: ClearHoldRequest,
): Promise<ReleaseUnit> {
  return apiRequest<ReleaseUnit>(
    `/release-units/${unitId}/holds/${holdId}/clear`,
    {
      method: "POST",
      body: JSON.stringify(resolution),
    },
  );
}

/** Held's one-time split (day 4, 7 Nov 2026): a mixed-stock or over-capacity
 * hold answered "split this order once"; the shop rule is untouched. */
export async function splitHoldOnce(
  unitId: string,
  holdId: string,
  resolution: HoldResolution,
): Promise<ReleaseUnit> {
  return apiRequest<ReleaseUnit>(
    `/release-units/${unitId}/holds/${holdId}/split`,
    {
      method: "POST",
      body: JSON.stringify(resolution),
    },
  );
}

export async function cancelHeldUnits(
  orderId: string,
  reason: string,
): Promise<Order> {
  return apiRequest<Order>(`/release-units/orders/${orderId}/cancel-held`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

/** S2 (role spec §2): the floor's own Release of a hold a station placed,
 * with a note. Never runs the placer, never pushes; any other hold is refused
 * (409: the order desk releases it). */
export async function releaseStationHold(
  unitId: string,
  holdId: string,
  body: { note: string; scanned_by: string; station: string },
): Promise<{ unit_id: string; hold_id: string; cleared_at: string; floor_release: boolean }> {
  return apiRequest(`/release-units/${unitId}/station-holds/${holdId}/release`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}
