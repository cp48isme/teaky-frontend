import { useCallback, useEffect, useState } from 'react';
import NoteButton from '../production/NoteButton';
import { addOrderNote, getOrderTrail } from '../../api/notes';
import { isShadowReader } from '../../lib/roles';
import { channelWords } from '../../lib/plainWords';
import type { AuditTrailEntry } from '../../types/notes';

/** The order's trail (backend #339, `GET /orders/{id}/audit`): the order's
 * own rows and its units' rows, newest first, each with the author's name —
 * and Note… (rev 49, 30 Nov 2026) above it, so a note is one click and lands
 * here with the author. A reader sees neither (the routes are
 * order:update). */

const CONTACT_FIELD_WORDS: Record<string, string> = { ordering_contact: 'ordering contact', for_whom: 'who it is for' };

function contactWords(value: unknown): string {
  if (!value || typeof value !== 'object') return 'nobody';
  const c = value as { name?: string; email?: string };
  return [c.name, c.email].filter(Boolean).join(', ') || 'nobody';
}

function shipToWords(value: unknown): string {
  if (!value || typeof value !== 'object') return '—';
  const a = value as { line1?: string; city?: string; state?: string };
  return [a.line1, a.city, a.state].filter(Boolean).join(', ') || '—';
}

const withWhy = (text: string, why: unknown) => (why ? `${text} — ${String(why)}` : text);

/** C3 in-place edits (1 Dec 2026): the five edit rows in words. */
export function editText(entry: AuditTrailEntry): string | null {
  const d = entry.details ?? {};
  switch (entry.action) {
    case 'order_contact_changed':
      return withWhy(`${CONTACT_FIELD_WORDS[String(d.field)] ?? 'Contact'} changed: ${contactWords(d.before)} → ${contactWords(d.after)}`, d.why);
    case 'order_ship_to_changed':
      return withWhy(`Ship-to changed: ${shipToWords(d.before)} → ${shipToWords(d.after)}`, d.why);
    case 'line_lane_changed':
      return withWhy(`Lane changed: ${channelWords(String(d.before ?? ''))} → ${channelWords(String(d.after ?? ''))}`, d.why);
    case 'line_art_changed':
      return withWhy(`Art set from the order's files: ${String(d.filename ?? '')}`, d.why);
    case 'order_file_uploaded':
      return `File uploaded: ${String(d.filename ?? '')}`;
    case 'order_file_deleted':
      return `File deleted: ${String(d.filename ?? '')}`;
    default:
      return null;
  }
}

export function trailText(entry: AuditTrailEntry): string {
  const d = entry.details ?? {};
  if (entry.action === 'note_added') return `Note: ${String(d.text ?? '')}`;
  const edit = editText(entry);
  if (edit !== null) return edit;
  const words = entry.action.replace(/_/g, ' ');
  const extras: string[] = [];
  for (const key of ['outcome', 'docket_number', 'reason', 'step', 'scan', 'tag', 'tags', 'order_number'] as const) {
    const v = d[key];
    if (v == null || v === '') continue;
    extras.push(`${key.replace(/_/g, ' ')}: ${Array.isArray(v) ? v.join(', ') : String(v)}`);
  }
  return extras.length ? `${words} · ${extras.join(' · ')}` : words;
}

export default function OrderTrailPanel({ orderId, readOnly = isShadowReader(), refreshKey = 0 }: { orderId: string; readOnly?: boolean; /** C3 (1 Dec 2026): bumped by the page after an in-place edit so the new row shows newest first. */ refreshKey?: number }) {
  const [entries, setEntries] = useState<AuditTrailEntry[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const trail = await getOrderTrail(orderId);
      setEntries(trail.entries);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [orderId]);

  useEffect(() => {
    if (readOnly) return;
    void load();
  }, [load, readOnly, refreshKey]);

  if (readOnly) return null;

  return (
    <section className="rounded-lg border border-gray-200 bg-white p-6" aria-labelledby="order-trail-heading" data-testid="order-trail">
      <h2 id="order-trail-heading" className="mb-4 text-lg font-semibold text-gray-900">Trail</h2>
      <NoteButton what="this order" save={(text) => addOrderNote(orderId, text)} onRecorded={load} />
      <div className="mt-4">
        {failed ? <p className="text-sm text-gray-500" data-testid="order-trail-failed">The trail could not be read.</p> : null}
        {entries && entries.length === 0 ? <p className="text-sm text-gray-500">Nothing recorded on this order yet.</p> : null}
        {entries && entries.length > 0 ? (
          <ol className="grid gap-2 text-sm">
            {entries.map((entry) => (
              <li key={entry.id} data-testid="order-trail-entry" className="flex flex-wrap items-baseline gap-3">
                <span className="whitespace-nowrap font-mono text-xs text-gray-500">{new Date(entry.timestamp).toLocaleString('en-US')}</span>
                <span>{trailText(entry)}</span>
                <span className="text-gray-500" data-testid="order-trail-author">— {entry.author_name}</span>
              </li>
            ))}
          </ol>
        ) : null}
      </div>
    </section>
  );
}
