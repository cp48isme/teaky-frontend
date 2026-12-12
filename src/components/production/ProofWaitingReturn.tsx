import { useState } from 'react';
import { returnLineToPool } from '../../api/production';
import type { BatchPageLine } from '../../types/batchPage';
import type { ReturnToPoolResult } from '../../types/production';
import ActionResult from './ActionResult';
import { RETURN_REASON_MIN } from './NotePlacedLines';

/** The note by the server's state (backend #472; Fable): the words follow
 * the latest proof, so the page applies no condition of its own.
 * "rejected" is CANDIDATE wording, waiting for Clayton's word. */
export const PROOF_WAITING_NOTE: Record<'pending' | 'rejected', string> = {
  pending: 'Waiting for the buyer to approve its proof.',
  rejected: 'The buyer rejected its proof. Send a new one.',
};

/** What the return did, in the server's facts (backend #472): the line is
 * back in the pool, still held by its proof hold. Candidate words. */
export function proofReturnedText(result: ReturnToPoolResult): string {
  const others = (result.lines_returned ?? []).length - 1;
  const mates = others > 0 ? ` ${others} more line${others === 1 ? '' : 's'} of its order went back with it.` : '';
  return `${result.order_number}'s line is back in the pool from batch ${result.batch_number}, held until its proof is approved.${mates}`;
}

/** Backend #472 (Phase 1 of the proof fix; Fable): a line whose proof hold is
 * open refuses the batch's push-out and download, and the refusal's way
 * through is "Return the line to the pool". The batch page offers that here,
 * only where the server says so (`return_to_pool_offered`), never to a
 * read-only sign-in; the server's refusal is shown in its words. */
export default function ProofWaitingReturn({
  line,
  unitId,
  readOnly,
  onReturned,
}: {
  line: BatchPageLine;
  unitId: string;
  readOnly: boolean;
  onReturned: () => Promise<unknown> | void;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ kind: 'done' | 'refused'; text: string } | null>(null);
  if (!line.proof_waiting && !result) return null;
  const offered = !readOnly && line.return_to_pool_offered === true;
  const reasonOk = reason.trim().length >= RETURN_REASON_MIN;
  const button = { padding: '4px 10px', border: '1px solid var(--sg-line-2)', borderRadius: 6, background: 'var(--sg-surface)', font: 'inherit', fontSize: 13, cursor: 'pointer' } as const;

  async function returnLine() {
    setBusy(true);
    setResult(null);
    try {
      const done = await returnLineToPool(unitId, line.line_item_id, reason.trim());
      setResult({ kind: 'done', text: proofReturnedText(done) });
      setOpen(false);
      setReason('');
      await onReturned();
    } catch (e) {
      setResult({ kind: 'refused', text: e instanceof Error ? e.message : 'Refused.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }} data-testid="proof-waiting">
      {line.proof_waiting ? (
        <span style={{ color: 'var(--sg-warn)', fontSize: 13 }} data-testid="proof-waiting-note" data-state={line.proof_waiting}>
          {PROOF_WAITING_NOTE[line.proof_waiting]}
        </span>
      ) : null}
      {offered && !open ? (
        <div>
          <button type="button" onClick={() => setOpen(true)} style={button} data-testid="proof-return-open">
            Return to the pool…
          </button>
        </div>
      ) : null}
      {offered && open ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }} data-testid="proof-return-form">
          <input
            aria-label="Reason for returning the line to the pool"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Why it comes off the batch (shows with your name)"
            data-testid="proof-return-reason"
            style={{ flex: '1 1 220px', padding: '6px 10px', border: '1px solid var(--sg-line-2)', borderRadius: 6, font: 'inherit' }}
          />
          <button type="button" onClick={() => void returnLine()} disabled={busy || !reasonOk} style={button} data-testid="proof-return-confirm">
            Return {line.order_ref}'s line to the pool
          </button>
          <button type="button" onClick={() => setOpen(false)} style={{ ...button, border: 'none', background: 'none' }} data-testid="proof-return-cancel">
            Cancel
          </button>
          {!reasonOk ? (
            <span style={{ flexBasis: '100%', color: 'var(--sg-muted)' }} data-testid="proof-return-reason-hint">
              Add a reason ({RETURN_REASON_MIN} characters or more).
            </span>
          ) : null}
        </div>
      ) : null}
      {result ? (
        <ActionResult kind={result.kind} testId="proof-return-result">
          {result.text}
        </ActionResult>
      ) : null}
    </div>
  );
}
