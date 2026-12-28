import { apiRequest } from './client';
import type { MailReviewCopy, MailReviewItem } from '../types/mailReview';

/** The shop's own review copies, newest first (intake:pull). */
export async function listMailReviews(): Promise<MailReviewItem[]> {
  return apiRequest<MailReviewItem[]>('/intake/pagedna/reviews');
}

/** One review copy of the shop by its key (the list's `key`); another
 * shop's, or one already deleted, answers 404. */
export async function getMailReview(key: string): Promise<MailReviewCopy> {
  return apiRequest<MailReviewCopy>(`/intake/pagedna/reviews/${encodeURIComponent(key)}`);
}
