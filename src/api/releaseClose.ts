import { apiRequest } from "./client";
import type { ReleaseUnit } from "../types/releaseUnit";

/** Close a stale failed release with a reason (Clayton, 15 Dec 2026, item 9;
 * backend e96o): a retryable or needs_human job becomes closed, on the audit
 * trail, and stops waiting on a person. Admin only (order:cancel). */
export async function closeRelease(unitId: string, reason: string): Promise<ReleaseUnit> {
  return apiRequest<ReleaseUnit>(`/release-units/${unitId}/close-release`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

/** The correction: the release goes back to the state it was closed from,
 * with a reason; the close stays on the trail. */
export async function undoCloseRelease(unitId: string, reason: string): Promise<ReleaseUnit> {
  return apiRequest<ReleaseUnit>(`/release-units/${unitId}/undo-close-release`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}
