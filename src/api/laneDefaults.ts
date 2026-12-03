import { apiRequest } from './client';
import type { CustomJobWaiting, LaneDefaults } from '../types/customJob';

/** The custom jobs waiting for push-out (backend #376, DRAFT; order:release). */
export async function listCustomJobs(): Promise<CustomJobWaiting[]> {
  return apiRequest<CustomJobWaiting[]>('/release-units/custom-jobs');
}

/** The lane defaults a shop admin sets (L11): the Docket item for custom jobs and the station names. */
export async function getLaneDefaults(): Promise<LaneDefaults> {
  return apiRequest<LaneDefaults>('/organizations/me/lane-defaults');
}

/** W6: one action with a reason; an empty code clears it. Audited on the server. */
export async function setCustomJobDocketItem(itemCode: string, reason: string): Promise<LaneDefaults> {
  return apiRequest<LaneDefaults>('/organizations/me/lane-defaults/custom-job-docket-item', {
    method: 'PUT',
    body: JSON.stringify({ item_code: itemCode, reason }),
  });
}

/** W9: a known station's name, one action with a reason; empty puts the known name back. */
export async function renameStation(station: string, displayName: string, reason: string): Promise<LaneDefaults> {
  return apiRequest<LaneDefaults>(`/organizations/me/lane-defaults/stations/${encodeURIComponent(station)}`, {
    method: 'PUT',
    body: JSON.stringify({ display_name: displayName, reason }),
  });
}
