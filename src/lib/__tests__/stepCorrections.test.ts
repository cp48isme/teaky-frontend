import { describe, expect, it } from 'vitest';
import { correctable, correctionRequest, correctionSentence, eventMark, eventSentence, laterStanding, type CorrectionForm } from '../stepCorrections';
import type { StationEvent, StepCorrection } from '../../types/production';

/** Correct any recorded step (ruling 3 Dec 2026): the words for an original
 * and its corrections, and the request the form makes — only what changed,
 * a reason always, spaces alone blank. */

function event(over: Partial<StationEvent> = {}): StationEvent {
  return {
    event_id: 'e1', kind: 'done', recorded_at: '2026-12-03T15:40:00Z', happened_at: '2026-12-03T15:40:00Z', recorded_by: 'CP', station: 'Prepress',
    position: 1, step: 'Prepress', to_state: 'done', note: null, hold_id: null, undone: false, corrections: [], voided: false,
    effective_at: '2026-12-03T15:40:00Z', effective_by: 'CP', effective_note: null, ...over,
  };
}

const form = (over: Partial<CorrectionForm> = {}): CorrectionForm => ({ mode: 'void', at: '', person: '', note: '', reason: 'wrong ticket', correctedBy: 'AH', ...over });

describe('the timeline words', () => {
  it('shows the original as recorded and marks what happened to it since', () => {
    expect(eventSentence(event())).toMatch(/^Done with step 1 Prepress · .+ · CP at Prepress$/);
    expect(eventSentence(event({ kind: 'held', note: 'plate scratched' }))).toMatch(/^Held at step 1 Prepress — “plate scratched” · /);
    expect(eventMark(event())).toBeNull();
    expect(eventMark(event({ undone: true }))).toBe('undone at the station');
    expect(eventMark(event({ voided: true }))).toBe('void');
    const c: StepCorrection = { correction_id: 'c1', event_id: 'e1', void: false, at: null, person: 'DB', note: null, reason: 'it was DB', corrected_by: 'AH', corrected_by_user_id: 'u', corrected_at: '2026-12-03T17:00:00Z' };
    expect(eventMark(event({ corrections: [c] }))).toBe('corrected');
    expect(correctionSentence(c)).toMatch(/^person → DB · by AH · .+ · why: it was DB$/);
    expect(correctionSentence({ ...c, person: null, void: true })).toMatch(/^marked void — it did not happen · by AH/);
  });

  it('offers Correct only on a step that still stands', () => {
    expect(correctable(event())).toBe(true);
    expect(correctable(event({ undone: true }))).toBe(false);
    expect(correctable(event({ voided: true }))).toBe(false);
  });
});

describe('the request a correction makes', () => {
  it('needs who and why; spaces alone are blank', () => {
    expect(correctionRequest('done', form({ reason: '   ' }))).toBe('Say why — a few words.');
    expect(correctionRequest('done', form({ correctedBy: ' ' }))).toBe('Say who is correcting it.');
  });

  it('sends a void with nothing else', () => {
    expect(correctionRequest('done', form({ person: 'DB' }))).toEqual({ corrected_by: 'AH', reason: 'wrong ticket', void: true });
  });

  it('sends only what changed: the time and person for a scan, the words for a hold', () => {
    const at = correctionRequest('arrived', form({ mode: 'amend', at: '2026-12-03T09:40' }));
    expect(at).toEqual({ corrected_by: 'AH', reason: 'wrong ticket', at: new Date('2026-12-03T09:40').toISOString() });
    expect(correctionRequest('arrived', form({ mode: 'amend', person: ' DB ' }))).toEqual({ corrected_by: 'AH', reason: 'wrong ticket', person: 'DB' });
    expect(correctionRequest('arrived', form({ mode: 'amend' }))).toBe('Give the right time or the right person, or mark it void.');
    expect(correctionRequest('held', form({ mode: 'amend', note: ' plate scratched at the gripper ' }))).toEqual({ corrected_by: 'AH', reason: 'wrong ticket', note: 'plate scratched at the gripper' });
    expect(correctionRequest('released', form({ mode: 'amend', note: '  ' }))).toBe('Give the right words, or mark it void.');
  });
});

describe('human-first (ruling 3 Dec evening)', () => {
  it('lists the steps "Undo back to this step" voids besides this one: every later standing step, newest first', () => {
    const a1 = event({ event_id: 'a1', kind: 'arrived' });
    const d1 = event({ event_id: 'd1' });
    const undone = event({ event_id: 'x', kind: 'arrived', undone: true });
    const a2 = event({ event_id: 'a2', kind: 'arrived', position: 2 });
    const d2void = event({ event_id: 'd2', position: 2, voided: true });
    const all = [a1, d1, undone, a2, d2void];
    expect(laterStanding(all, a1).map((e) => e.event_id)).toEqual(['a2', 'd1']);
    expect(laterStanding(all, a2)).toEqual([]);
  });

  it('amends the station on any kind of step, alone or with the other details', () => {
    expect(correctionRequest('done', form({ mode: 'amend', station: ' Prepress 2 ' }))).toEqual({ corrected_by: 'AH', reason: 'wrong ticket', station: 'Prepress 2' });
    expect(correctionRequest('held', form({ mode: 'amend', station: 'Press' }))).toEqual({ corrected_by: 'AH', reason: 'wrong ticket', station: 'Press' });
    expect(correctionRequest('held', form({ mode: 'amend', station: 'Press', note: 'plate scratched' }))).toEqual({ corrected_by: 'AH', reason: 'wrong ticket', station: 'Press', note: 'plate scratched' });
    const c: StepCorrection = { correction_id: 'c1', event_id: 'e1', void: false, at: null, person: null, note: null, station: 'Prepress 2', reason: 'other desk', corrected_by: 'AH', corrected_by_user_id: 'u', corrected_at: '2026-12-03T17:00:00Z' };
    expect(correctionSentence(c)).toMatch(/^station → Prepress 2 · by AH/);
  });
});
