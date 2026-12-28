import type { components } from './generated/api';

/** The PageDNA mail review list (backend E5: GET /intake/pagedna/reviews and
 * GET /intake/pagedna/reviews/{name}, permission intake:pull). A review copy
 * is what is kept, for 7 days, of a message the intake did not take: never
 * the raw message, never its attachments (named only), and no body when the
 * message showed a payment marker. Shapes are the backend's own
 * (models/schemas/pagedna_intake.py), read from the generated types. */

export type MailReviewReason = components['schemas']['ReviewReason'];
export type MailReviewItem = components['schemas']['PageDnaReviewItem'];
export type MailReviewCopy = components['schemas']['PageDnaReviewCopy'];
export type MailReviewAttachment = components['schemas']['ReviewAttachment'];
