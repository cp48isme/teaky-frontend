import { ApiError, authenticatedFetch, detailText } from './client';
import type { LineArtResult } from '../lib/lineArt';

/** Staff add or replace a line's art (7 Dec 2026): the file and a reason, as a
 * form (the browser sets the boundary). The server's refusal comes back in
 * words. */
export async function changeLineArt(orderId: string, lineId: string, file: File, reason: string): Promise<LineArtResult> {
  const form = new FormData();
  form.append('file', file);
  form.append('reason', reason);
  const response = await authenticatedFetch(`/orders/${orderId}/line-items/${lineId}/art`, { method: 'POST', body: form });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => ({}));
    throw new ApiError(response.status, detailText(body) ?? 'Request failed');
  }
  return (await response.json()) as LineArtResult;
}
