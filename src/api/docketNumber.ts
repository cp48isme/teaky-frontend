import { apiRequest } from './client';
import type { components } from '../types/generated/api';

/** qm56 (Clayton's ruling 6 Dec 2026): record the DocketManager number of an
 * order keyed by hand, or of a batch another tool pushed, so Teaky never
 * sends it again. Admin only; a reason is required; a correction is a new
 * record that supersedes the old one. */

// The request and result as the backend's generated types say them (#406),
// as fe #205 does for line art.
export type DocketNumberTarget = components['schemas']['DocketNumberTarget'];
export type RecordDocketNumberRequest = components['schemas']['RecordDocketNumberRequest'];
export type DocketNumberRecordView = components['schemas']['DocketNumberRecordView'];
export type LinesTakenOutOfBatching = components['schemas']['LinesTakenOutOfBatching'];
export type RecordDocketNumberResult = components['schemas']['RecordDocketNumberResult'];

export async function recordDocketNumber(
  target: DocketNumberTarget,
  id: string,
  body: RecordDocketNumberRequest,
): Promise<RecordDocketNumberResult> {
  const path = target === 'order' ? `/orders/${id}/docket-number` : `/release-units/${id}/docket-number`;
  return apiRequest<RecordDocketNumberResult>(path, { method: 'POST', body: JSON.stringify(body) });
}
