import { apiRequest } from './client';
import type { LaneChangeRequest, LineArtRequest, Order } from '../types/order';

/** C3 in-place edits (1 Dec 2026): a line's lane and a line's art file, each
 * changed with a reason and answered with the refreshed order; the audit row
 * lands on the order's trail. The order-level facts go through updateOrder. */
export async function changeLineLane(orderId: string, lineItemId: string, body: LaneChangeRequest): Promise<Order> {
  return apiRequest<Order>(`/orders/${orderId}/line-items/${lineItemId}/lane`, { method: 'PATCH', body: JSON.stringify(body) });
}

export async function setLineArt(orderId: string, lineItemId: string, body: LineArtRequest): Promise<Order> {
  return apiRequest<Order>(`/orders/${orderId}/line-items/${lineItemId}/art`, { method: 'PATCH', body: JSON.stringify(body) });
}
