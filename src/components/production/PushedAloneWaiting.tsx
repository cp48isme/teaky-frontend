import type { BatchSummary } from '../../types/production';
import { batchRefusals } from '../../lib/batchActions';
import { ageSeconds, ageText } from '../../lib/production';

/** Clayton's condition on Push alone (8 Dec 2026): auto-push never sends a
 * batch Push alone made, so the Batches page lists every one still waiting
 * for a person. The set is the server's: a batch is here while the server
 * gives it a ``why_not_auto_pushed`` sentence (open, held or empty). */
export function pushedAloneWaiting(batches: BatchSummary[]): BatchSummary[] {
  return batches
    .filter((b) => b.pushed_alone && b.why_not_auto_pushed)
    .sort((a, b) => (a.pushed_alone_at ?? '').localeCompare(b.pushed_alone_at ?? ''));
}

/** Push out is offered only when the server would take it (no
 * ``push_refused`` sentence) and the sign-in is not read-only. */
export function pushOutOffered(b: BatchSummary, readOnly: boolean): boolean {
  return !readOnly && !batchRefusals(b).push;
}

export default function PushedAloneWaiting({
  batches,
  readOnly,
  onPushOut,
  now,
}: {
  batches: BatchSummary[];
  readOnly: boolean;
  onPushOut: (b: BatchSummary) => void;
  now?: Date;
}) {
  const waiting = pushedAloneWaiting(batches);
  if (waiting.length === 0) return null;
  return (
    <section
      data-testid="pushed-alone-waiting"
      aria-label="Pushed alone, waiting for a person"
      style={{ background: 'var(--sg-surface)', border: '1px solid var(--sg-line)', borderRadius: 8, padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}
    >
      <div style={{ fontWeight: 600 }} data-testid="pushed-alone-waiting-title">
        Pushed alone, waiting for a person: {waiting.length}
      </div>
      {waiting.map((b) => (
        <div key={b.unit_id} data-testid="pushed-alone-row" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'baseline', fontSize: 14 }}>
          <span style={{ fontFamily: 'var(--sg-mono, monospace)', fontWeight: 600 }} data-testid="pushed-alone-batch">
            Batch {b.batch_number}
          </span>
          <span data-testid="pushed-alone-order">{b.oldest_line_ref ?? ''}</span>
          <span style={{ color: 'var(--sg-muted)' }} data-testid="pushed-alone-age">
            {b.pushed_alone_at ? `${ageText(ageSeconds(b.pushed_alone_at, now))} old` : ''}
          </span>
          <span data-testid="pushed-alone-why">{b.why_not_auto_pushed}</span>
          {b.batch_state === 'held' && b.holds?.length ? (
            <span style={{ color: 'var(--sg-danger)' }} data-testid="pushed-alone-hold">
              {b.holds.map((h) => h.why).join('; ')}
            </span>
          ) : null}
          {pushOutOffered(b, readOnly) ? (
            <button
              type="button"
              data-testid="pushed-alone-push-out"
              onClick={() => onPushOut(b)}
              style={{ marginLeft: 'auto', padding: '4px 12px', border: '1px solid var(--sg-line-2)', borderRadius: 6, background: 'var(--sg-surface)', font: 'inherit', cursor: 'pointer' }}
            >
              Push out {b.batch_number} →
            </button>
          ) : null}
        </div>
      ))}
    </section>
  );
}
