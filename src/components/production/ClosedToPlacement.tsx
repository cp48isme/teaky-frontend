import { useState } from 'react';
import { reopenToPlacement } from '../../api/releaseUnits';
import type { BatchSummary } from '../../types/production';
import ActionResult from './ActionResult';

/** The server's own minimum for the reopen reason (ReopenToPlacementRequest). */
export const REOPEN_REASON_MIN = 3;

/** 1b (backend #415, 7 Dec 2026): why a batch takes no new lines, as a plain line, or
 * null while it is open (or on a backend that does not send the field). */
export function closedLine(batch: Pick<BatchSummary, 'closed_to_placement'>): string | null {
  const why = batch.closed_to_placement?.trim();
  return why ? `Takes no new lines: ${why}` : null;
}

/** The closed line and, when the server would accept it, "Reopen to new
 * lines" with a reason (L11: the way through for a closed batch). Renders
 * nothing for an open batch or an older backend. */
export default function ClosedToPlacement({
  batch,
  readOnly = false,
  canReopen,
  onReopened,
}: {
  batch: Pick<BatchSummary, 'unit_id' | 'batch_number' | 'closed_to_placement' | 'reopen_offered'>;
  readOnly?: boolean;
  /** Whether the viewer holds production:reopen (S2, Clayton's word 8 Dec
   * 2026: the admin's, never the desk's). Required, no default (fails
   * closed): the batch pages pass canReopenBatches(). */
  canReopen: boolean;
  onReopened: () => Promise<void> | void;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ kind: 'done' | 'refused'; text: string } | null>(null);
  const line = closedLine(batch);
  if (!line && !result) return null;
  const reasonOk = reason.trim().length >= REOPEN_REASON_MIN;
  const offered = !readOnly && canReopen && batch.reopen_offered === true;

  async function reopen() {
    setBusy(true);
    setResult(null);
    try {
      const done = await reopenToPlacement(batch.unit_id, reason.trim());
      setResult({
        kind: 'done',
        text: `Batch ${done.batch_number} takes new lines again${done.lines_placed ? `: ${done.lines_placed} line${done.lines_placed === 1 ? '' : 's'} placed` : ''}.`,
      });
      setOpen(false);
      setReason('');
      await onReopened();
    } catch (e) {
      setResult({ kind: 'refused', text: e instanceof Error ? e.message : 'Refused.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }} data-testid="closed-to-placement">
      {line ? <span data-testid="closed-line">{line}</span> : null}
      {offered && !open ? (
        <div>
          <button
            type="button"
            onClick={() => setOpen(true)}
            data-testid="reopen-open"
            style={{ padding: '6px 12px', border: '1px solid var(--sg-line-2)', borderRadius: 6, background: 'var(--sg-surface)', font: 'inherit', cursor: 'pointer' }}
          >
            Reopen to new lines…
          </button>
        </div>
      ) : null}
      {offered && open ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }} data-testid="reopen-form">
          <input
            aria-label="Reason for reopening"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Why it takes new lines again (shows with your name)"
            data-testid="reopen-reason"
            style={{ flex: '1 1 260px', padding: '6px 10px', border: '1px solid var(--sg-line-2)', borderRadius: 6, font: 'inherit' }}
          />
          <button
            type="button"
            onClick={() => void reopen()}
            disabled={busy || !reasonOk}
            data-testid="reopen-confirm"
            style={{ padding: '6px 12px', border: '1px solid var(--sg-line-2)', borderRadius: 6, background: 'var(--sg-surface)', font: 'inherit', cursor: 'pointer' }}
          >
            Reopen batch {batch.batch_number}
          </button>
          <button type="button" onClick={() => setOpen(false)} data-testid="reopen-cancel" style={{ padding: '6px 12px', border: 'none', background: 'none', font: 'inherit', cursor: 'pointer' }}>
            Cancel
          </button>
          {!reasonOk ? (
            <span style={{ flexBasis: '100%', color: 'var(--sg-muted)' }} data-testid="reopen-reason-hint">
              Add a reason ({REOPEN_REASON_MIN} characters or more).
            </span>
          ) : null}
        </div>
      ) : null}
      {result ? (
        <ActionResult kind={result.kind} testId="reopen-result">
          {result.text}
        </ActionResult>
      ) : null}
    </div>
  );
}
