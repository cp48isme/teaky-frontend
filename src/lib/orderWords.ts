import { RELEASE_LABELS } from './releaseCopy';
import { holdReasonWords } from './holds';
import type { ReleaseState } from '../types/order';

/** M8 (usability read, 5 Dec 2026): one word map for an order's status, its
 * release state, a unit's kind and a hold's reason, so no screen prints a
 * code. Hold words come from lib/holds (one map). */

const ORDER_STATUS_WORDS: Record<string, string> = {
  submitted: 'Submitted',
  pending_approval: 'Waiting for approval',
  approved: 'Approved',
  in_production: 'In production',
  quality_check: 'Quality check',
  shipped: 'Shipped',
  delivered: 'Delivered',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export function orderStatusWords(status: string | null | undefined): string {
  if (!status) return '';
  return ORDER_STATUS_WORDS[status] ?? 'Status not known';
}

export function releaseStateWords(state: string | null | undefined): string {
  if (!state) return '';
  return RELEASE_LABELS[state as ReleaseState] ?? 'Release state not known';
}

export function unitKindWords(kind: string): string {
  if (kind === 'production') return 'Batch or job';
  if (kind === 'shipment') return 'Shipment';
  return 'Unit';
}

export function holdWords(reason: string): string {
  return holdReasonWords(reason);
}
