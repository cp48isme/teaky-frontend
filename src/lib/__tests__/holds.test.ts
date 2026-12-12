import { describe, expect, it } from 'vitest';
import { holdAuditWords, holdFix, holdWhat, holdWhoWhenWhere, isHeld, parseStationDetail } from '../holds';
import { stateText } from '../batchesList';
import { forbiddenWordsIn } from '../plainWords';
import type { BatchSummary, OpenHold } from '../../types/production';
import { serverHeld, serverOpen } from '../../__tests__/fixtures/batchState';

// Shop-local dates (9 Dec 2026): these expectations were written on the test
// runner's clock; the zone is passed so they read exactly as before.
const RUNNER_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;


/** Floor walk 4 Dec 2026 (F2/F4/F5): holds in words, pure. */

const base: OpenHold = { hold_id: 'h', reason: 'person_hold', why: 'Something', opened_by: 'Cp', opened_at: '2026-12-03T16:49:23Z', step: 'step 2 Press', line_item_id: null, order_id: null, order_ref: null };

describe('holds in words', () => {
  it('a code never shows: a bare reason becomes words', () => {
    expect(holdWhat({ reason: 'art_missing', why: 'art_missing' })).toBe('No art file yet');
    expect(holdWhat({ reason: 'person_hold', why: 'Something' })).toBe('Something');
    expect(forbiddenWordsIn('person_hold').length).toBe(1);
  });

  it('who, when and the step', () => {
    expect(holdWhoWhenWhere(base, RUNNER_ZONE)).toMatch(/^held by Cp · 3 Dec \d\d:\d\d · at step 2 Press$/);
    expect(holdWhoWhenWhere({ ...base, opened_by: null, step: null }, RUNNER_ZONE)).toMatch(/^held · 3 Dec \d\d:\d\d$/);
  });

  it('a hold that waits on something says what to fix and where', () => {
    expect(holdFix({ reason: 'art_missing', order_id: 'o1' })).toEqual({ text: "Add or pick the art in the order's files.", href: '/production/orders/o1#order-files' });
    expect(holdFix({ reason: 'needs_price', order_id: 'o1' })?.href).toBe('/production/held');
    expect(holdFix({ reason: 'ship_to_incomplete', order_id: 'o1' })?.href).toBe('/production/orders/o1');
    expect(holdFix({ reason: 'person_hold', order_id: null })).toBeNull();
  });

  it('State never says open while a hold is open', () => {
    const b = { cancelled: false, marked_done_at: null, docket_number: null, release_state: null, ...serverOpen(0, 24) } as unknown as BatchSummary;
    expect(stateText(b)).toBe('Open: 0 of 24.');
    expect(isHeld({ holds: [base] })).toBe(true);
    // The server says held, in its words (Fable, 8 Dec: row 10): a batch-level hold, then a line-level one.
    const batchHeld = { ...b, holds: [base], ...serverHeld('Held: held by a person (Something).') } as BatchSummary;
    expect(stateText(batchHeld)).toBe('Held: held by a person (Something).');
    const lineHeld = { ...b, holds: [{ ...base, line_item_id: 'l1', reason: 'channel_stopped' }], ...serverHeld('Held: the channel shows it cancelled or shipped.') } as BatchSummary;
    expect(stateText(lineHeld)).toBe('Held: the channel shows it cancelled or shipped.');
  });

  it("reads a station hold's detail", () => {
    expect(parseStationDetail("held at step 2 'Press' by Cp at Prepress: Something: more")).toEqual({ step: 'step 2 Press', by: 'Cp at Prepress', why: 'Something: more' });
    expect(parseStationDetail('stock unknown')).toBeNull();
  });

  it('the Audit Trail words for a hold and its release', () => {
    expect(holdAuditWords('release_unit_held_from_station', { position: 2, step: 'Press', scanned_by: 'Cp', station: 'Prepress', note: 'Something' })).toEqual({ action: 'Batch held', details: 'Held at step 2 Press by Cp (Prepress): “Something”' });
    expect(holdAuditWords('release_unit_hold_cleared', { reason: 'person_hold', case_key: 'station:u-101:2', evidence_note: 'new plate made' })).toEqual({ action: 'Hold released', details: 'Released at step 2 (Held by a person): “new plate made”' });
    expect(holdAuditWords('note_added', {})).toBeNull();
  });
});
