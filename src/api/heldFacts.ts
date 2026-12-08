import { ApiError, apiRequest, authenticatedFetch, detailText } from './client';
import type { HeldFactResult, ShipTo, ZipListing } from '../lib/heldFacts';

/** Held facts (dispatch 7 Dec 2026, item 5): the routes that supply the fact
 * a hold waits for. */

export interface Evidence {
  evidence_kind: string;
  evidence_note: string;
}

const base = (unitId: string, holdId: string) => `/release-units/${unitId}/holds/${holdId}`;

export async function supplyShipTo(unitId: string, holdId: string, body: { address: ShipTo } & Evidence): Promise<HeldFactResult> {
  return apiRequest<HeldFactResult>(`${base(unitId, holdId)}/ship-to`, { method: 'POST', body: JSON.stringify(body) });
}

export async function listArtFiles(unitId: string, holdId: string): Promise<ZipListing> {
  return apiRequest<ZipListing>(`${base(unitId, holdId)}/art-files`);
}

export async function pickArt(unitId: string, holdId: string, body: { name: string } & Evidence): Promise<HeldFactResult> {
  return apiRequest<HeldFactResult>(`${base(unitId, holdId)}/art-pick`, { method: 'POST', body: JSON.stringify(body) });
}

export async function acceptPreflight(unitId: string, holdId: string, reason: string): Promise<HeldFactResult> {
  return apiRequest<HeldFactResult>(`${base(unitId, holdId)}/preflight-accept`, { method: 'POST', body: JSON.stringify({ reason }) });
}

/** Multipart, so no JSON content type: the browser sets the boundary. */
export async function uploadArt(unitId: string, holdId: string, file: File, evidence: Evidence): Promise<HeldFactResult> {
  const form = new FormData();
  form.append('file', file);
  form.append('evidence_kind', evidence.evidence_kind);
  form.append('evidence_note', evidence.evidence_note);
  const response = await authenticatedFetch(`${base(unitId, holdId)}/art-upload`, { method: 'POST', body: form });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => ({}));
    throw new ApiError(response.status, detailText(body) ?? 'Request failed');
  }
  return (await response.json()) as HeldFactResult;
}
