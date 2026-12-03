import { useCallback, useEffect, useState } from 'react';
import { correctStepEvent, getStepEvents, undoBackToStepEvent } from '../../api/stepEvents';
import type { StationEvent } from '../../types/production';
import { correctable, correctionRequest, correctionSentence, eventMark, eventSentence, laterStanding, MIN_REASON, type CorrectionForm } from '../../lib/stepCorrections';
import ActionResult from './ActionResult';

/** Correct any recorded step (Guardian ruling 3 Dec 2026): the batch's
 * recorded steps, oldest first — arrived, done, held, released — each with
 * Correct. A corrected step keeps its original line, marked "corrected" or
 * "void", with each correction under it (who, when, why). The form asks for
 * void or the right time/person/station (a scan) or the right words/station
 * (a hold or a release), and always why. Human-first (ruling 3 Dec evening):
 * any step's details are amended while later steps exist — a corrected time
 * stays between the recorded times either side of it, else the server
 * refuses naming the step to amend first (ruling 5, 3 Dec late); "it did not happen"
 * on a step with later steps is "Undo back to this step" — it lists the later
 * steps it voids too, newest first, one reason, one confirm, all or none.
 * The server decides: its refusal is shown as it words it (never past a
 * hold). Used on the batch page (computer) and on the floor (phone, `dark`). */

const EMPTY: Omit<CorrectionForm, 'correctedBy'> = { mode: 'void', at: '', person: '', note: '', station: '', reason: '' };

export default function StepTimeline({
  unitId,
  person = '',
  readOnly = false,
  dark = false,
  refreshKey,
  onCorrected,
}: {
  unitId: string;
  /** Who is correcting, when the device already knows (the floor's initials). */
  person?: string;
  readOnly?: boolean;
  dark?: boolean;
  /** Re-read when this changes (a scan, a hold, a release). */
  refreshKey?: unknown;
  onCorrected?: () => void;
}) {
  const [events, setEvents] = useState<StationEvent[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [form, setForm] = useState<CorrectionForm>({ ...EMPTY, correctedBy: person });
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const timeline = await getStepEvents(unitId);
      setEvents(timeline.events);
      setFailed(false);
    } catch {
      setEvents(null);
      setFailed(true);
    }
  }, [unitId]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  function start(e: StationEvent) {
    setOpen(e.event_id);
    setForm({ ...EMPTY, correctedBy: person });
    setRefusal(null);
    setNotice(null);
  }

  async function undoBack(e: StationEvent, later: StationEvent[]) {
    const reason = form.reason.trim();
    const by = form.correctedBy.trim();
    if (!by) {
      setRefusal('Say who is correcting it.');
      return;
    }
    if (reason.length < MIN_REASON) {
      setRefusal('Say why — a few words.');
      return;
    }
    setBusy(true);
    setRefusal(null);
    try {
      const result = await undoBackToStepEvent(unitId, e.event_id, { corrected_by: by, reason });
      setOpen(null);
      setNotice(
        `Undone back to: ${eventSentence(e)} — ${later.length + 1} steps marked void · by ${by} · why: ${reason}${result.reopened_hold_ids.length ? ' · the hold is open again' : ''}`,
      );
      await load();
      onCorrected?.();
    } catch (err: unknown) {
      setRefusal(err instanceof Error ? err.message : 'Undo back was refused');
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: StationEvent, later: StationEvent[]) {
    if (form.mode === 'void' && later.length) {
      await undoBack(e, later);
      return;
    }
    const request = correctionRequest(e.kind, form);
    if (typeof request === 'string') {
      setRefusal(request);
      return;
    }
    setBusy(true);
    setRefusal(null);
    try {
      const result = await correctStepEvent(unitId, e.event_id, request);
      setOpen(null);
      setNotice(`Corrected: ${eventSentence(result.event)} — ${correctionSentence(result.correction)}${result.reopened_hold_id ? ' · the hold is open again' : ''}`);
      await load();
      onCorrected?.();
    } catch (err: unknown) {
      setRefusal(err instanceof Error ? err.message : 'The correction was refused');
    } finally {
      setBusy(false);
    }
  }

  const muted = dark ? 'var(--sg-paper-muted)' : 'var(--sg-muted)';
  const field: React.CSSProperties = {
    padding: '10px 12px',
    borderRadius: 6,
    border: '1px solid var(--sg-line-2)',
    font: 'inherit',
    minHeight: 44,
    background: dark ? 'var(--sg-ink)' : 'var(--sg-surface)',
    color: dark ? 'var(--sg-paper)' : 'var(--sg-ink)',
  };
  const button: React.CSSProperties = { ...field, cursor: 'pointer', fontWeight: 500, minWidth: 0 };

  if (failed) return <div style={{ color: muted, fontSize: 14 }} data-testid="step-timeline-failed">The recorded steps could not be read just now.</div>;
  if (!events) return null;

  return (
    <div data-testid="step-timeline" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {notice ? <ActionResult kind="done" testId="step-correction-result" compact>{notice}</ActionResult> : null}
      {events.length === 0 ? <div style={{ color: muted, fontSize: 14 }}>No steps recorded on this batch yet.</div> : null}
      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
        {events.map((e) => {
          const mark = eventMark(e);
          const scan = e.kind === 'arrived' || e.kind === 'done';
          const later = open === e.event_id ? laterStanding(events, e) : [];
          return (
            <li key={e.event_id} data-testid="step-event" data-kind={e.kind} style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 15 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'baseline' }}>
                <span style={{ textDecoration: e.voided || e.undone ? 'line-through' : undefined, overflowWrap: 'anywhere' }} data-testid="step-event-original">
                  {eventSentence(e)}
                </span>
                {mark ? (
                  <span data-testid="step-event-mark" style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '.03em', color: e.voided ? 'var(--sg-danger)' : muted }}>
                    {mark}
                  </span>
                ) : null}
                {!readOnly && correctable(e) && open !== e.event_id ? (
                  <button type="button" data-testid="step-correct" onClick={() => start(e)} disabled={busy} style={{ ...button, minHeight: 40, padding: '6px 12px', marginLeft: 'auto' }}>
                    Correct
                  </button>
                ) : null}
              </div>
              {e.corrections.length ? (
                <ul style={{ margin: 0, paddingLeft: 18, color: muted, fontSize: 14 }} data-testid="step-corrections">
                  {e.corrections.map((c) => (
                    <li key={c.correction_id} data-testid="step-correction">{correctionSentence(c)}</li>
                  ))}
                </ul>
              ) : null}
              {open === e.event_id ? (
                <form
                  data-testid="step-correct-form"
                  onSubmit={(ev) => {
                    ev.preventDefault();
                    void submit(e, later);
                  }}
                  style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'end', padding: '8px 0' }}
                >
                  <fieldset style={{ border: 'none', margin: 0, padding: 0, display: 'flex', gap: 14, flexBasis: '100%' }}>
                    <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <input type="radio" name={`mode-${e.event_id}`} checked={form.mode === 'void'} onChange={() => setForm({ ...form, mode: 'void' })} />
                      {later.length ? 'It did not happen — undo back to this step' : 'It did not happen (void)'}
                    </label>
                    <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <input type="radio" name={`mode-${e.event_id}`} checked={form.mode === 'amend'} onChange={() => setForm({ ...form, mode: 'amend' })} />
                      {scan ? 'The time, person or station is wrong' : 'The words are wrong, or the station'}
                    </label>
                  </fieldset>
                  {form.mode === 'void' && later.length ? (
                    <div data-testid="undo-back-list" style={{ flexBasis: '100%', fontSize: 14 }}>
                      <div>
                        Undo back to this step: these {later.length} later {later.length === 1 ? 'step is' : 'steps are'} marked void too, newest first, then this one. All or none.
                      </div>
                      <ol style={{ margin: '4px 0 0', paddingLeft: 20, color: muted }}>
                        {later.map((x) => (
                          <li key={x.event_id} data-testid="undo-back-step">
                            {eventSentence(x)}
                          </li>
                        ))}
                      </ol>
                    </div>
                  ) : null}
                  {form.mode === 'amend' && scan ? (
                    <>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
                        The right time
                        <input aria-label="The right time" type="datetime-local" value={form.at} onChange={(ev) => setForm({ ...form, at: ev.target.value })} style={field} />
                      </label>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
                        The right person
                        <input aria-label="The right person" value={form.person} onChange={(ev) => setForm({ ...form, person: ev.target.value })} style={{ ...field, width: 120 }} />
                      </label>
                    </>
                  ) : null}
                  {form.mode === 'amend' && !scan ? (
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, flex: '1 1 240px' }}>
                      The right words
                      <input aria-label="The right words" value={form.note} onChange={(ev) => setForm({ ...form, note: ev.target.value })} style={field} />
                    </label>
                  ) : null}
                  {form.mode === 'amend' ? (
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
                      The right station
                      <input aria-label="The right station" value={form.station ?? ''} onChange={(ev) => setForm({ ...form, station: ev.target.value })} placeholder={e.station} style={{ ...field, width: 160 }} />
                    </label>
                  ) : null}
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, flex: '1 1 240px' }}>
                    Why (required)
                    <input aria-label="Why" value={form.reason} onChange={(ev) => setForm({ ...form, reason: ev.target.value })} placeholder="What was wrong" style={field} />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
                    You
                    <input aria-label="Corrected by" value={form.correctedBy} onChange={(ev) => setForm({ ...form, correctedBy: ev.target.value })} style={{ ...field, width: 100 }} />
                  </label>
                  <button type="submit" data-testid="step-correct-save" disabled={busy} style={button}>
                    {form.mode === 'void' && later.length ? `Undo back: mark these ${later.length + 1} steps void` : 'Save correction'}
                  </button>
                  <button type="button" onClick={() => setOpen(null)} disabled={busy} style={button}>
                    Cancel
                  </button>
                </form>
              ) : null}
              {open === e.event_id && refusal ? <ActionResult kind="refused" testId="step-correct-refusal" compact>{refusal}</ActionResult> : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
