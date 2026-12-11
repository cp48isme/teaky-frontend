import { useState } from 'react';
import { withdrawDocketNumber, type DocketNumberTarget } from '../../api/docketNumber';
import ActionResult from './ActionResult';

/** Fable (8 Dec 2026, #406): an admin withdraws a DocketManager number that
 * was recorded here by mistake, with a reason. The recording is kept,
 * superseded, never deleted; DocketManager's own number is never withdrawn.
 * The server decides every refusal and says it in words. */
export default function WithdrawDocketNumber({
  target,
  id,
  current,
  onWithdrawn,
  buttonStyle,
  buttonClassName,
  fieldStyle,
  fieldClassName,
}: {
  target: DocketNumberTarget;
  id: string;
  current: string;
  onWithdrawn?: () => void;
  buttonStyle?: React.CSSProperties;
  /** The page's own button classes, where the page styles with classes (the order page). */
  buttonClassName?: string;
  /** The page's own input look, for the number and the reason (the batch page's style). */
  fieldStyle?: React.CSSProperties;
  /** The same, where the page styles with classes (the order page). */
  fieldClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const ready = reason.trim().length >= 3 && !busy;

  async function submit() {
    if (!ready) return;
    setBusy(true);
    setRefused(null);
    try {
      const result = await withdrawDocketNumber(target, id, { reason: reason.trim() });
      setDone(result.sentence);
      setOpen(false);
      setReason('');
      onWithdrawn?.();
    } catch (e) {
      setRefused(e instanceof Error ? e.message : 'The number was not withdrawn.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div data-testid={`withdraw-docket-number-${target}`} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {open ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 420 }}>
          <div style={{ fontSize: 13, color: 'var(--sg-muted)' }}>
            Withdraw #{current} if it was recorded here by mistake. The old record is kept.
          </div>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14 }}>
            Why (required)
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} style={fieldStyle} className={fieldClassName} data-testid="withdraw-reason" />
          </label>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" onClick={() => void submit()} disabled={!ready} aria-disabled={!ready} style={buttonStyle} className={buttonClassName} data-testid="withdraw-submit">
              {busy ? 'Withdrawing…' : 'Withdraw'}
            </button>
            <button type="button" onClick={() => setOpen(false)} style={buttonStyle} className={buttonClassName}>
              Not now
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => { setOpen(true); setDone(null); setRefused(null); }} style={buttonStyle} className={buttonClassName} data-testid="withdraw-open">
          Withdraw DocketManager number…
        </button>
      )}
      {done ? <ActionResult kind="done" testId="withdraw-result">{done}</ActionResult> : null}
      {refused ? <ActionResult kind="refused" testId="withdraw-refusal">Refused: {refused}</ActionResult> : null}
    </div>
  );
}
