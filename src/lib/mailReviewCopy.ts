import type { MailReviewReason } from '../types/mailReview';
import { shopDateTime } from './shopTime';

/** The words of the mail review list (C3, Guardian 28 Dec 2026). Mail the
 * PageDNA intake did not take is kept as a review copy for 7 days and is
 * shown here; nothing here turns it into an order. */

/** How long a review copy is kept (the bucket's lifecycle on quarantined/,
 * terraform ses_inbound.tf: expiration 7 days). */
export const KEEP_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

/** Each reason as a sentence a person reads without the code's vocabulary. */
const REASON_SENTENCES: Record<MailReviewReason, string> = {
  sender_not_verified: 'The sender could not be checked as genuine (the mail failed its sender checks), so it was not read as an order.',
  unknown_sender: "It came from an address that is neither PageDNA nor one of the shop's forwarding mailboxes.",
  forwarded_not_an_order: "It came through one of the shop's forwarding mailboxes, but it is not a PageDNA order email.",
  forwarded_inspire_not_an_order: "It came through one of the shop's forwarding mailboxes as an Inspire email, but it is not a vendor order.",
  unparseable: 'It came from PageDNA, but it could not be read as an order.',
  processing_failed: 'Something went wrong while it was being read, so it was set aside.',
};

/** The reason in plain words; a reason this screen does not know yet keeps
 * the server's own sentence. */
export function reasonSentence(reason: string, serverText: string): string {
  return (REASON_SENTENCES as Record<string, string>)[reason] ?? serverText;
}

/** Why the body is not shown. The markers are the server's fixed
 * descriptions ("a card number", "a billing block"), never the mail's text. */
export function withheldSentence(markers: string[]): string {
  const what = markers.length ? ` (it showed ${markers.join(', ')})` : '';
  return `Held back: it looked like it carried payment details${what}. Its body and subject were not kept.`;
}

/** An instant in the shop's zone ("8 Dec 21:44"); with no zone known, the
 * instant in UTC, said as UTC — never the browser's zone. */
export function whenSaid(iso: string, tz: string | null): string {
  const local = shopDateTime(iso, tz);
  if (local) return local;
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return iso;
  return `${at.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

/** When the copy is due to go: KEEP_DAYS after it was received. */
export function deletionDue(receivedAt: string): Date | null {
  const at = new Date(receivedAt);
  if (Number.isNaN(at.getTime())) return null;
  return new Date(at.getTime() + KEEP_DAYS * DAY_MS);
}

/** How long until the copy is deleted, in words. The bucket's lifecycle
 * removes it on its own clock, so the time is "about". */
export function deletionWords(receivedAt: string, now: Date): string {
  const due = deletionDue(receivedAt);
  if (!due) return 'Deleted 7 days after it arrived';
  const left = due.getTime() - now.getTime();
  if (left <= 0) return 'Due for deletion now';
  if (left < HOUR_MS) return 'Deleted within the hour';
  if (left < DAY_MS) {
    const hours = Math.floor(left / HOUR_MS);
    return `Deleted in about ${hours} hour${hours === 1 ? '' : 's'}`;
  }
  const days = Math.floor(left / DAY_MS);
  return `Deleted in about ${days} day${days === 1 ? '' : 's'}`;
}

/** An attachment's size in words ("12 KB"). */
export function sizeWords(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** The sentence at the top of the page. */
export const NOT_AN_ORDER_NOTICE =
  'Mail here is not an order. It is mail the PageDNA intake did not take, kept so a person can see what arrived and why it was set aside. Nothing here becomes an order by itself, and each copy is deleted 7 days after it arrived. Attachments are named but not kept.';

/** The empty state. */
export const EMPTY_SENTENCE =
  'No mail is waiting for review. Mail the PageDNA intake does not take shows here for 7 days; if you expected an order that is not in All Channel Orders, ask PageDNA or the sender to send it again.';

/** The error state: what is wrong and what to do. A 409 is the server saying
 * the shop's PageDNA mail store is not set up or cannot be read. The page's
 * own fixed sentences only: no server detail and no browser error is ever
 * shown (Guardian 18:15 B1), so a bucket name or exception text cannot leak. */
export function loadErrorSentence(status: number | null): string {
  if (status === 409) return "The mail review list could not be read: the shop's PageDNA mail store is not set up or cannot be reached. Tell the Teaky operator; nothing here can fix it.";
  if (status === 403) return "You don't have the intake role on this shop, so the mail review list is not yours to read. Ask the shop's admin if you need it.";
  return 'The mail review list could not be read. Try again in a minute; if it keeps failing, tell the Teaky operator.';
}

/** The detail's error state. */
export function detailErrorSentence(status: number | null): string {
  if (status === 404) return 'This mail is no longer here: it was deleted after 7 days, or it belongs to another shop. Go back to the list to see what is kept now.';
  return loadErrorSentence(status).replace('The mail review list could not be read', 'This mail could not be read');
}
