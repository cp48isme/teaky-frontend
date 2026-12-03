/** Correct any recorded step (Guardian ruling 3 Dec 2026): the words the
 * timeline shows for each recorded step and each correction under it, which
 * steps offer Correct, and the request a filled-in form makes. The server
 * decides; these only say it and shape it. */

import type { StationEvent, StepCorrection, StepCorrectionRequest } from '../types/production';

function shortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** "Arrived at step 1 Prepress · Dec 3, 9:40 AM · CP at Prepress" — the
 * original as recorded, never the corrected values. */
export function eventSentence(e: StationEvent): string {
  const step = e.position != null ? `step ${e.position}${e.step ? ` ${e.step}` : ''}` : e.step ?? 'the batch';
  const who = [e.recorded_by, e.station ? `at ${e.station}` : ''].filter(Boolean).join(' ');
  const words = e.note ? ` — “${e.note}”` : '';
  const head =
    e.kind === 'arrived' ? `Arrived at ${step}` : e.kind === 'done' ? `Done with ${step}` : e.kind === 'held' ? `Held at ${step}` : 'Released';
  return `${head}${words} · ${shortTime(e.happened_at)}${who ? ` · ${who}` : ''}`;
}

/** The mark beside an original: what happened to it since. */
export function eventMark(e: StationEvent): string | null {
  if (e.undone) return 'undone at the station';
  if (e.voided) return 'void';
  if (e.corrections.length) return 'corrected';
  return null;
}

/** One correction under its original: what changed, who, when, why. */
export function correctionSentence(c: StepCorrection): string {
  const changes: string[] = [];
  if (c.void) changes.push('marked void — it did not happen');
  if (c.at) changes.push(`time → ${shortTime(c.at)}`);
  if (c.person) changes.push(`person → ${c.person}`);
  if (c.station) changes.push(`station → ${c.station}`);
  if (c.note) changes.push(`words → “${c.note}”`);
  return `${changes.join('; ')} · by ${c.corrected_by} · ${shortTime(c.corrected_at)} · why: ${c.reason}`;
}

/** Correct is offered on every step that still stands, however old: its
 * details are amended whatever followed (ruling 3 Dec evening); the server
 * refuses, in words, what it will not take (never past a hold). */
export function correctable(e: StationEvent): boolean {
  return !e.undone && !e.voided;
}

/** The steps "Undo back to this step" voids besides this one: every step
 * recorded after it that still stands, newest first — the order the server
 * voids them in. `events` is the timeline, oldest first. */
export function laterStanding(events: StationEvent[], e: StationEvent): StationEvent[] {
  const index = events.findIndex((x) => x.event_id === e.event_id);
  if (index < 0) return [];
  return events
    .slice(index + 1)
    .filter(correctable)
    .reverse();
}

export interface CorrectionForm {
  mode: 'void' | 'amend';
  /** A datetime-local value ("2026-12-03T09:40"), the device's own zone. */
  at: string;
  person: string;
  note: string;
  /** The station's label as it should read; any kind of step. */
  station?: string;
  reason: string;
  correctedBy: string;
}

export const MIN_REASON = 3;

/** The request the form makes, or the sentence that says what is missing.
 * Only what changed is sent; spaces alone are blank. */
export function correctionRequest(kind: StationEvent['kind'], form: CorrectionForm): StepCorrectionRequest | string {
  const reason = form.reason.trim();
  const by = form.correctedBy.trim();
  if (!by) return 'Say who is correcting it.';
  if (reason.length < MIN_REASON) return 'Say why — a few words.';
  if (form.mode === 'void') return { corrected_by: by, reason, void: true };
  const out: StepCorrectionRequest = { corrected_by: by, reason };
  const station = (form.station ?? '').trim();
  if (station) out.station = station;
  if (kind === 'arrived' || kind === 'done') {
    if (form.at) {
      const when = new Date(form.at);
      if (Number.isNaN(when.getTime())) return 'The time does not read as a time.';
      out.at = when.toISOString();
    }
    if (form.person.trim()) out.person = form.person.trim();
    if (!out.at && !out.person && !out.station) return 'Give the right time or the right person, or mark it void.';
  } else {
    const note = form.note.trim();
    if (note || !out.station) {
      if (note.length < MIN_REASON) return 'Give the right words, or mark it void.';
      out.note = note;
    }
  }
  return out;
}
