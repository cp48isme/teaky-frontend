import { apiRequest } from './client';
import type { AuditTrailEntry, OrderAuditTrail } from '../types/notes';

/** A note in one click (backend #339): one audit row with the author, no table.
 * A unit note sits behind order:release, an order note behind order:update. */
export async function addUnitNote(unitId: string, text: string): Promise<AuditTrailEntry> {
  return apiRequest<AuditTrailEntry>(`/release-units/${unitId}/notes`, { method: 'POST', body: JSON.stringify({ text }) });
}

export async function addOrderNote(orderId: string, text: string): Promise<AuditTrailEntry> {
  return apiRequest<AuditTrailEntry>(`/orders/${orderId}/notes`, { method: 'POST', body: JSON.stringify({ text }) });
}

/** The order's own rows and its units' rows, newest first, each with the author's name. */
export async function getOrderTrail(orderId: string): Promise<OrderAuditTrail> {
  return apiRequest<OrderAuditTrail>(`/orders/${orderId}/audit`);
}
