import type { BatchPageAuditEntry } from '../types/batchPage';

/** Demo fix D1 (5 Dec 2026, L11): a push-out made while sending to
 * DocketManager is off is recorded on the batch, not sent. These are the plain
 * words for it; the setting's name and the stored outcome code never reach
 * the screen. */
export const RECORDED_NOT_SENT = 'Recorded, not sent. Sending to DocketManager is off for this shop.';
/** Clayton's ruling (6 Dec 2026, #394 condition (b)): on the order page
 * (Push to DocketManager, Release to production, a group's Release), sending
 * off also means no production unit was formed. The batch push-out keeps
 * RECORDED_NOT_SENT: a batch is already a production unit. */
export const ORDER_RECORDED_NOT_SENT = 'Recorded, not sent, and no production unit was formed. Sending to DocketManager is off for this shop.';
export const WHERE_TO_TURN_ON = 'Teaky support turns sending on for this shop when DocketManager is ready.';
export const RECORD_AGAIN = 'Record again (sending is off)';

function isRecordedNotSent(entry: BatchPageAuditEntry): boolean {
  return entry.action === 'docket_send_attempted' && (entry.details ?? {}).outcome === 'not_sent';
}

/** The batch's latest "recorded, not sent" push-out, or null. */
export function latestRecordedNotSent(audit: BatchPageAuditEntry[]): BatchPageAuditEntry | null {
  let latest: BatchPageAuditEntry | null = null;
  for (const entry of audit) {
    if (!isRecordedNotSent(entry)) continue;
    if (!latest || new Date(entry.timestamp).getTime() > new Date(latest.timestamp).getTime()) latest = entry;
  }
  return latest;
}

function whoDid(entry: BatchPageAuditEntry, me: string | null): string {
  if (entry.user_name) return entry.user_name;
  if (me && entry.user_id === me) return 'you';
  return entry.user_id ? 'a person' : 'the system';
}

function when(iso: string, now: Date): string {
  const at = new Date(iso);
  const hhmm = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  const sameDay = at.getFullYear() === now.getFullYear() && at.getMonth() === now.getMonth() && at.getDate() === now.getDate();
  return sameDay ? hhmm : `${at.getDate()} ${at.toLocaleString('en-GB', { month: 'short' })} ${hhmm}`;
}

/** The badge: "Recorded, not sent · 14:02 · by Andrew Hanlin". */
export function recordedNotSentBadge(entry: BatchPageAuditEntry, me: string | null, now: Date = new Date()): string {
  return `Recorded, not sent · ${when(entry.timestamp, now)} · by ${whoDid(entry, me)}`;
}

/** The audit trail's line for such a push-out. */
export function recordedNotSentAuditLine(entry: BatchPageAuditEntry, me: string | null): string | null {
  if (!isRecordedNotSent(entry)) return null;
  return `Push-out recorded, not sent: sending to DocketManager is off for this shop · by ${whoDid(entry, me)}`;
}
