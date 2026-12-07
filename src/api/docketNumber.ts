import { apiRequest } from './client';

/** qm56 (Clayton's ruling 6 Dec 2026): record the DocketManager number of an
 * order keyed by hand, or of a batch another tool pushed, so Teaky never
 * sends it again. Admin only; a reason is required; a correction is a new
 * record that supersedes the old one. */

export type DocketNumberTarget = 'order' | 'batch';

export interface RecordDocketNumberRequest {
  docket_order_number: string;
  reason: string;
}

export interface DocketNumberRecordView {
  id: string;
  target_kind: DocketNumberTarget;
  target_id: string;
  docket_order_number: string;
  reason: string;
  recorded_by_id: string;
  recorded_at: string;
  supersedes_id: string | null;
  superseded_at: string | null;
}

export interface LinesTakenOutOfBatching {
  lines_moved: number;
  left_batches: number[];
  from_the_pool: number;
  own_unit_id: string | null;
  own_batch_number: number | null;
  lines_not_moved: number;
}

export interface RecordDocketNumberResult {
  record: DocketNumberRecordView | null;
  replaced_number: string | null;
  moved: LinesTakenOutOfBatching | null;
  sentence: string;
}

export async function recordDocketNumber(
  target: DocketNumberTarget,
  id: string,
  body: RecordDocketNumberRequest,
): Promise<RecordDocketNumberResult> {
  const path = target === 'order' ? `/orders/${id}/docket-number` : `/release-units/${id}/docket-number`;
  return apiRequest<RecordDocketNumberResult>(path, { method: 'POST', body: JSON.stringify(body) });
}
