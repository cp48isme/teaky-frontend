import { apiRequest } from './client';
import type { LineJobSpec, RouteEditStep, RouteStepRead } from '../types/customJob';

/** A custom job's specification (backend #376 E3; order:release). */
export async function getJobSpec(lineItemId: string): Promise<LineJobSpec> {
  return apiRequest<LineJobSpec>(`/release-units/lines/${encodeURIComponent(lineItemId)}/job-spec`);
}

/** One field, one action with a reason; refused after push-out with a sentence. Audited on the server. */
export async function changeJobSpec(lineItemId: string, field: string, value: string, reason: string): Promise<LineJobSpec> {
  return apiRequest<LineJobSpec>(`/release-units/lines/${encodeURIComponent(lineItemId)}/job-spec/${encodeURIComponent(field)}`, {
    method: 'PUT',
    body: JSON.stringify({ value, reason }),
  });
}

/** The whole route with a reason (E4). Closed until its review: the server refuses with the sentence. */
export async function changeRoute(unitId: string, steps: RouteEditStep[], reason: string): Promise<RouteStepRead[]> {
  return apiRequest<RouteStepRead[]>(`/release-units/${encodeURIComponent(unitId)}/route`, {
    method: 'PUT',
    body: JSON.stringify({ steps, reason }),
  });
}
