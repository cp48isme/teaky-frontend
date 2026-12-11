import { useState } from 'react';
import { recordDocketNumber, type DocketNumberTarget } from '../../api/docketNumber';
import ActionResult from './ActionResult';

/** qm56 (Clayton's ruling 6 Dec 2026): "Record Docket number" — the
 * DocketManager order number of an order keyed by hand, or of a batch another
 * tool pushed, typed by an admin with a reason. Teaky then never sends it
 * again. A number already recorded is corrected the same way; the old record
 * stays, superseded. The server decides every refusal and says it in words. */

/** What the form is recorded on: an order, a batch, or a portal job (its
 * shipment), which gets its own batch when its number is recorded (#406). */
export type RecordOn = DocketNumberTarget | 'portal_job';

export const NUMBER_HELP: Record<RecordOn, string> = {
  order: 'For an order keyed into DocketManager by hand. Its lines leave batching into its own job, so the floor can still scan it.',
  batch: 'For a batch put into DocketManager outside Teaky (one Docket order for the batch).',
  portal_job:
    'For the portal job of an order keyed into DocketManager by hand. It gets its own batch when you record its number; nothing is sent.',
};

/** The portal-job button's label. Backend #406's refusal quotes this label
 * by name ("use Record the portal job's number on this order's page"); the
 * backend carries the value in its OpenAPI document as
 * DocketNumberButtonLabel, and RecordDocketNumberLabel.test.ts types this
 * constant against the generated copy, so tsc fails if the two differ. */
export const RECORD_PORTAL_JOB_LABEL = "Record the portal job's number" as const;

const OPEN_LABEL: Record<RecordOn, string> = {
  order: 'Record DocketManager number',
  batch: 'Record DocketManager number',
  portal_job: RECORD_PORTAL_JOB_LABEL,
};

export default function RecordDocketNumber({
  target,
  id,
  current,
  onRecorded,
  buttonStyle,
  buttonClassName,
  fieldStyle,
  fieldClassName,
}: {
  target: RecordOn;
  id: string;
  current?: string | null;
  onRecorded?: () => void;
  buttonStyle?: React.CSSProperties;
  /** The page's own button classes, where the page styles with classes (the order page). */
  buttonClassName?: string;
  /** The page's own input look, for the number and the reason (the batch page's style). */
  fieldStyle?: React.CSSProperties;
  /** The same, where the page styles with classes (the order page). */
  fieldClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [number, setNumber] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const ready = number.trim().length > 0 && reason.trim().length >= 3 && !busy;

  async function submit() {
    if (!ready) return;
    setBusy(true);
    setRefused(null);
    try {
      // A portal job is recorded on its shipment through the batch route.
      const result = await recordDocketNumber(target === 'portal_job' ? 'batch' : target, id, {
        docket_order_number: number.trim(),
        reason: reason.trim(),
      });
      setDone(result.sentence);
      setOpen(false);
      setNumber('');
      setReason('');
      onRecorded?.();
    } catch (e) {
      setRefused(e instanceof Error ? e.message : 'The number was not recorded.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div data-testid={`record-docket-number-${target}`} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {open ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 420 }}>
          <div style={{ fontSize: 13, color: 'var(--sg-muted)' }}>{NUMBER_HELP[target]}</div>
          {current ? <div style={{ fontSize: 13 }}>Now recorded: #{current}. A new number replaces it; the old record is kept.</div> : null}
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14 }}>
            DocketManager order number
            <input value={number} onChange={(e) => setNumber(e.target.value)} inputMode="numeric" style={fieldStyle} className={fieldClassName} data-testid="docket-number-input" />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14 }}>
            Why (required)
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} style={fieldStyle} className={fieldClassName} data-testid="docket-number-reason" />
          </label>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" onClick={() => void submit()} disabled={!ready} aria-disabled={!ready} style={buttonStyle} className={buttonClassName} data-testid="docket-number-submit">
              {busy ? 'Recording…' : 'Record'}
            </button>
            <button type="button" onClick={() => setOpen(false)} style={buttonStyle} className={buttonClassName}>
              Not now
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => { setOpen(true); setDone(null); setRefused(null); }} style={buttonStyle} className={buttonClassName} data-testid="docket-number-open">
          {OPEN_LABEL[target]}
        </button>
      )}
      {done ? <ActionResult kind="done" testId="docket-number-result">{done}</ActionResult> : null}
      {refused ? <ActionResult kind="refused" testId="docket-number-refusal">Refused: {refused}</ActionResult> : null}
    </div>
  );
}
