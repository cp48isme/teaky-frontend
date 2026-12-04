import { useState } from 'react';
import RequiredHint from '../ui/RequiredHint';
import type { FormEvent } from 'react';
import ActionResult from './ActionResult';
import { colors } from './ProductionLayout';
import type { AuditTrailEntry } from '../../types/notes';

/** Note… (rev 49, 30 Nov 2026; backend #339): one button where a person
 * already acts, a one-field form under it, Save → one audit row with the
 * author. The result and a refusal are said beside the button in words, the
 * trail is re-read by the caller so the row appears newest first. Nothing is
 * rendered for a reader — the caller decides, as the routes do. */

export function noteRecordedText(entry: Pick<AuditTrailEntry, 'timestamp'>, now: Date = new Date()): string {
  const at = new Date(entry.timestamp);
  const hhmm = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  const sameDay = at.getFullYear() === now.getFullYear() && at.getMonth() === now.getMonth() && at.getDate() === now.getDate();
  const when = sameDay ? hhmm : `${at.getDate()} ${at.toLocaleString('en-GB', { month: 'short' })} ${hhmm}`;
  return `Note recorded ${when} by you`;
}

export default function NoteButton({ save, onRecorded, what = 'this batch' }: { save: (text: string) => Promise<AuditTrailEntry>; onRecorded?: (entry: AuditTrailEntry) => void | Promise<void>; what?: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setRefusal(null);
    try {
      const entry = await save(trimmed);
      setResult(noteRecordedText(entry));
      setText('');
      setOpen(false);
      await onRecorded?.(entry);
    } catch (err: unknown) {
      setRefusal(err instanceof Error ? err.message : 'The note was refused');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8 }} data-testid="note-block">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <button
          type="button"
          onClick={() => {
            setOpen((o) => !o);
            setResult(null);
            setRefusal(null);
          }}
          style={btn}
          aria-expanded={open}
          data-testid="note"
        >
          Note…
        </button>
        <span style={{ fontSize: 12, color: 'var(--sg-muted)' }} data-testid="note-leads">Opens a one-line form below; the note lands on the trail with your name</span>
      </div>
      {open ? (
        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%', maxWidth: 560 }} data-testid="note-form">
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14 }}>
            <span>Note on {what}</span>
            <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} rows={3} required style={{ font: 'inherit', padding: 8, borderRadius: 6, border: '1px solid var(--sg-line-2)', background: 'var(--sg-surface)' }} data-testid="note-text" />
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="submit" disabled={busy || !text.trim()} style={{ ...btn, ...btnPrimary }} data-testid="note-save">
              {busy ? 'Saving…' : 'Save note'}
            </button>
            <RequiredHint when={!busy && !text.trim()} testId="note-hint">Write the note first.</RequiredHint>
            <button type="button" onClick={() => { setOpen(false); setText(''); setRefusal(null); }} style={btn} data-testid="note-cancel">
              Cancel
            </button>
          </div>
        </form>
      ) : null}
      {result ? <div style={{ alignSelf: 'stretch' }}><ActionResult kind="done" testId="note-result">{result}</ActionResult></div> : null}
      {refusal ? <div style={{ alignSelf: 'stretch' }}><ActionResult kind="refused" testId="note-refusal">Refused: {refusal}</ActionResult></div> : null}
    </div>
  );
}

const btn: React.CSSProperties = { padding: '9px 14px', borderRadius: 6, border: '1px solid var(--sg-line-2)', background: 'var(--sg-surface)', fontWeight: 500, minHeight: 44, font: 'inherit', cursor: 'pointer' };
const btnPrimary: React.CSSProperties = { background: colors.vein, color: 'var(--sg-surface)', borderColor: colors.vein };
