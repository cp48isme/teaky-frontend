import { useState } from 'react';
import { changeJobSpec, getJobSpec } from '../../api/customJobs';
import { ACCEPT_REASON, reasonOk } from '../../lib/customJobs';
import { loadFailureText } from '../../lib/productionAccess';
import ActionResult from './ActionResult';
import type { JobSpecValue, LineJobSpec } from '../../types/customJob';

/** A custom job's specification (backend #376 E3; rulings L4 and L11, DRAFT):
 * material, finished size, sides and colours, finishing, vendor, due date,
 * notes and Other. Each value says where it came from in words (set by a
 * person, from the product, or not set); a DocketManager value is only ever a
 * suggestion with a one-tap Accept. Change takes one action with a short
 * required reason. After push-out the Change controls are replaced by the
 * server's sentence saying what to do instead. A missing value never stops the
 * push-out. Loaded when opened, not with the list. */

const input: React.CSSProperties = { fontSize: 14, padding: '6px 8px', border: '1px solid var(--sg-line-3)', borderRadius: 6, background: 'var(--sg-surface)' };
const button: React.CSSProperties = { ...input, cursor: 'pointer', minHeight: 36 };
const primary: React.CSSProperties = { ...button, background: 'var(--sg-brand-stem)', color: 'var(--sg-surface)' };
const muted: React.CSSProperties = { fontSize: 13, color: 'var(--sg-muted)' };

function FieldRow({ value, editable, busy, onChange }: { value: JobSpecValue; editable: boolean; busy: boolean; onChange: (to: string, reason: string) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value.value);
  const [reason, setReason] = useState('');
  return (
    <li data-testid="job-spec-field" data-field={value.field} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'baseline' }}>
        <span style={{ fontWeight: 600, minWidth: 140 }}>{value.label}</span>
        <span data-testid="job-spec-value">{value.value || '—'}</span>
        {editable && !open ? (
          <button type="button" style={button} disabled={busy} aria-label={`Change ${value.label}`} onClick={() => setOpen(true)}>
            Change…
          </button>
        ) : null}
      </div>
      <div style={muted} data-testid="job-spec-why">
        {value.why}
      </div>
      {value.suggestions.map((s) => (
        <div key={`${s.value}-${s.suggested_at}`} data-testid="job-spec-suggestion" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'baseline', fontSize: 13 }}>
          <span>Suggestion: {s.value}</span>
          <span style={muted}>{s.why}</span>
          {editable ? (
            <button type="button" style={button} disabled={busy} aria-label={`Accept ${s.value} for ${value.label}`} onClick={() => void onChange(s.value, ACCEPT_REASON)}>
              Accept
            </button>
          ) : null}
        </div>
      ))}
      {editable && open ? (
        <form
          data-testid="job-spec-change"
          style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}
          onSubmit={(e) => {
            e.preventDefault();
            if (!reasonOk(reason)) return;
            void onChange(draft.trim(), reason.trim()).then((ok) => {
              if (ok) {
                setOpen(false);
                setReason('');
              }
            });
          }}
        >
          <input aria-label={`New ${value.label}`} placeholder="Empty means none" value={draft} disabled={busy} onChange={(e) => setDraft(e.target.value)} style={{ ...input, flex: '1 1 200px' }} />
          <input aria-label="Why" placeholder="Why (required)" value={reason} disabled={busy} onChange={(e) => setReason(e.target.value)} style={{ ...input, flex: '1 1 200px' }} />
          <button type="submit" style={primary} disabled={busy || !reasonOk(reason)}>
            Save
          </button>
          <button type="button" style={button} disabled={busy} onClick={() => setOpen(false)}>
            Not now
          </button>
        </form>
      ) : null}
    </li>
  );
}

export default function JobSpecPanel({ lineItemId }: { lineItemId: string }) {
  const [spec, setSpec] = useState<LineJobSpec | null>(null);
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  function open() {
    setShown(true);
    setError(null);
    getJobSpec(lineItemId)
      .then(setSpec)
      .catch((e: unknown) => setError(loadFailureText(e, 'Could not read the job specification')));
  }

  async function change(field: JobSpecValue, to: string, reason: string): Promise<boolean> {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      setSpec(await changeJobSpec(lineItemId, field.field, to, reason));
      setDone(`${field.label} changed.`);
      return true;
    } catch (e: unknown) {
      setError(loadFailureText(e, 'The change was refused'));
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (!shown) {
    return (
      <button type="button" style={button} onClick={open} data-testid="job-spec-open">
        Job specification
      </button>
    );
  }
  return (
    <div data-testid="job-spec" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <h3 style={{ margin: 0, fontSize: 15 }}>Job specification</h3>
      {error ? <ActionResult kind="refused">{error}</ActionResult> : null}
      {done ? <ActionResult kind="done">{done}</ActionResult> : null}
      {spec === null && !error ? <div style={muted}>Reading…</div> : null}
      {spec && !spec.editable ? (
        <div data-testid="job-spec-frozen" style={{ fontSize: 14 }}>
          {spec.frozen}
        </div>
      ) : null}
      {spec ? (
        <ul style={{ margin: 0, paddingLeft: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {spec.fields.map((f) => (
            <FieldRow key={f.field} value={f} editable={spec.editable} busy={busy} onChange={(to, reason) => change(f, to, reason)} />
          ))}
        </ul>
      ) : null}
    </div>
  );
}
