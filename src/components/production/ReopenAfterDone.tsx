import { useState } from 'react';
import { reopenAfterDone } from '../../api/production';
import type { BatchSummary, ReopenAfterDoneResult, ReopenedStep } from '../../types/production';
import RequiredHint from '../ui/RequiredHint';
import ActionResult from './ActionResult';
import { colors } from './ProductionLayout';

/** The server's own minimum for the reason (ReopenAfterDoneRequest). */
export const REOPEN_DONE_REASON_MIN = 3;

/** Said on the confirm step, before the person presses Yes. */
export const REOPEN_DONE_NOTE = 'Reopening clears the mark; each skipped step goes back to where it was. Nothing is printed, sent or placed by it.';

/** A step's state in words, never the stored code. */
const STATE_WORDS: Record<string, string> = {
  pending: 'not started',
  at: 'at the step',
  out: 'out at the vendor',
  returned: 'back from the vendor',
  done: 'done',
  skipped: 'skipped',
};

export function stepStateWords(state: string): string {
  return STATE_WORDS[state] ?? state.replace(/_/g, ' ');
}

export function reopenedStepLine(step: ReopenedStep): string {
  return `Step ${step.position} ${step.name}: ${stepStateWords(step.from)} → ${stepStateWords(step.to)}`;
}

export function reopenedText(result: ReopenAfterDoneResult): string {
  const n = result.steps.length;
  return `Batch ${result.batch_number} reopened; ${n} step${n === 1 ? '' : 's'} put back.`;
}

/** Whether the batch page offers Reopen: the server says it would accept it
 * (can_reopen_done) and the viewer holds production:reopen. Fails closed on
 * an older backend (field absent) and for a read-only sign-in. */
export function offersReopenAfterDone(batch: Pick<BatchSummary, 'can_reopen_done'>, canReopen: boolean, readOnly = false): boolean {
  return !readOnly && canReopen && batch.can_reopen_done === true;
}

/** Reopen after mark done (backend, 16 Dec 2026; Guardian 09:46, Q2): a
 * "Reopen…" button beside "Marked done" on the batch page. Two steps, as mark
 * done: a reason, then the server's plan (each step and where it goes back
 * to, nothing written), then Yes. A refusal reads the server's sentence. */
export default function ReopenAfterDone({
  batch,
  canReopen,
  readOnly = false,
  onReopened,
}: {
  batch: Pick<BatchSummary, 'unit_id' | 'batch_number' | 'can_reopen_done'>;
  /** Whether the viewer holds production:reopen. Required, no default (fails
   * closed): the batch page passes canReopenBatches(). */
  canReopen: boolean;
  readOnly?: boolean;
  /** Called with the applied result; the page says it (this control goes
   * when the batch is no longer marked done) and reloads. */
  onReopened: (result: ReopenAfterDoneResult) => Promise<void> | void;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [plan, setPlan] = useState<ReopenAfterDoneResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ kind: 'refused'; text: string } | null>(null);
  if (!offersReopenAfterDone(batch, canReopen, readOnly) && !result) return null;
  const reasonOk = reason.trim().length >= REOPEN_DONE_REASON_MIN;

  function close() {
    setOpen(false);
    setPlan(null);
  }

  async function preview() {
    setBusy(true);
    setResult(null);
    try {
      setPlan(await reopenAfterDone(batch.unit_id, reason.trim(), false));
    } catch (e) {
      setResult({ kind: 'refused', text: e instanceof Error ? e.message : 'Reopen was refused.' });
      close();
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    setBusy(true);
    try {
      const done = await reopenAfterDone(batch.unit_id, reason.trim(), true);
      close();
      setReason('');
      await onReopened(done);
    } catch (e) {
      setResult({ kind: 'refused', text: e instanceof Error ? e.message : 'Reopen was refused.' });
      close();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }} data-testid="reopen-done">
      {offersReopenAfterDone(batch, canReopen, readOnly) && !open ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <button type="button" onClick={() => setOpen(true)} style={btn} data-testid="reopen-done-open">
            Reopen…
          </button>
          <span style={{ fontSize: 12, color: 'var(--sg-muted)' }} data-testid="reopen-done-leads">
            A printer admin says why; asks you to confirm
          </span>
        </div>
      ) : null}
      {open && !plan ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }} data-testid="reopen-done-form">
          <input
            aria-label="Reason for reopening"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Why it is reopened (kept with the batch)"
            data-testid="reopen-done-reason"
            style={{ flex: '1 1 260px', padding: '9px 10px', border: '1px solid var(--sg-line-2)', borderRadius: 6, font: 'inherit', minHeight: 44 }}
          />
          <button type="button" onClick={() => void preview()} disabled={busy || !reasonOk} style={{ ...btn, ...btnPrimary }} data-testid="reopen-done-next">
            Next…
          </button>
          <button type="button" onClick={close} style={btn} data-testid="reopen-done-cancel">
            Cancel
          </button>
          <RequiredHint when={!reasonOk} testId="reopen-done-hint">Add a reason ({REOPEN_DONE_REASON_MIN} characters or more).</RequiredHint>
        </div>
      ) : null}
      {open && plan ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }} data-testid="reopen-done-plan">
          <div style={{ fontWeight: 600 }} data-testid="reopen-done-note">{REOPEN_DONE_NOTE}</div>
          {plan.steps.length ? (
            <ul style={{ margin: 0, paddingLeft: 18 }} data-testid="reopen-done-steps">
              {plan.steps.map((s) => (
                <li key={s.position} data-testid="reopen-done-step">{reopenedStepLine(s)}</li>
              ))}
            </ul>
          ) : (
            <div data-testid="reopen-done-no-steps">No route steps to put back; only the mark is cleared.</div>
          )}
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" disabled={busy} onClick={() => void confirm()} style={{ ...btn, ...btnPrimary }} data-testid="reopen-done-confirm">
              Yes, reopen Batch {batch.batch_number}
            </button>
            <button type="button" onClick={close} style={btn} data-testid="reopen-done-not-now">
              Not now
            </button>
          </div>
        </div>
      ) : null}
      {result ? (
        <ActionResult kind={result.kind} testId="reopen-done-result">
          {result.text}
        </ActionResult>
      ) : null}
    </div>
  );
}

const btn: React.CSSProperties = { padding: '9px 14px', borderRadius: 6, border: '1px solid var(--sg-line-2)', background: 'var(--sg-surface)', fontWeight: 500, minHeight: 44, font: 'inherit', cursor: 'pointer', alignSelf: 'flex-start' };
const btnPrimary: React.CSSProperties = { background: colors.vein, color: 'var(--sg-surface)', borderColor: colors.vein };
