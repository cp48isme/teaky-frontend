import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import StepTimeline from '../StepTimeline';
import type { StationEvent, StepTimeline as Timeline } from '../../../types/production';

/** Correct any recorded step (ruling 3 Dec 2026), on the batch page and the
 * floor: each recorded step has Correct; the original stays, marked, with
 * the correction under it; the server's refusal is shown in its words. */

const getStepEvents = vi.fn();
const correctStepEvent = vi.fn();
const undoBackToStepEvent = vi.fn();
vi.mock('../../../api/stepEvents', () => ({
  getStepEvents: (...a: unknown[]) => getStepEvents(...a),
  correctStepEvent: (...a: unknown[]) => correctStepEvent(...a),
  undoBackToStepEvent: (...a: unknown[]) => undoBackToStepEvent(...a),
}));

function event(over: Partial<StationEvent> = {}): StationEvent {
  return {
    event_id: 'e1', kind: 'done', recorded_at: '2026-12-03T15:40:00Z', happened_at: '2026-12-03T15:40:00Z', recorded_by: 'CP', station: 'Prepress',
    position: 1, step: 'Prepress', to_state: 'done', note: null, hold_id: null, undone: false, corrections: [], voided: false,
    effective_at: '2026-12-03T15:40:00Z', effective_by: 'CP', effective_note: null, ...over,
  };
}

const timeline = (events: StationEvent[]): Timeline => ({ unit_id: 'u-7', batch_number: 7, held: false, events });

beforeEach(() => {
  getStepEvents.mockReset();
  correctStepEvent.mockReset();
  undoBackToStepEvent.mockReset();
});

describe('StepTimeline', () => {
  it('voids a step with a reason and shows the original marked void with the correction under it', async () => {
    const original = event();
    const voided = event({
      voided: true,
      corrections: [{ correction_id: 'c1', event_id: 'e1', void: true, at: null, person: null, note: null, reason: 'wrong ticket', corrected_by: 'D.', corrected_by_user_id: 'u', corrected_at: '2026-12-03T17:00:00Z' }],
    });
    getStepEvents.mockResolvedValueOnce(timeline([original, event({ event_id: 'e0', kind: 'arrived', undone: true })])).mockResolvedValueOnce(timeline([voided]));
    correctStepEvent.mockResolvedValue({ correction: voided.corrections[0], event: voided, steps: [], next_expected: null, reopened_hold_id: null });
    const onCorrected = vi.fn();
    render(<StepTimeline unitId="u-7" person="D." onCorrected={onCorrected} />);

    const rows = await screen.findAllByTestId('step-event');
    // An undone scan has nothing to correct.
    expect(within(rows[1]!).queryByTestId('step-correct')).toBeNull();
    expect(within(rows[1]!).getByTestId('step-event-mark')).toHaveTextContent('undone at the station');

    await userEvent.click(within(rows[0]!).getByTestId('step-correct'));
    await userEvent.click(screen.getByTestId('step-correct-save'));
    // No reason: nothing is sent.
    expect(screen.getByTestId('step-correct-refusal')).toHaveTextContent('Say why');
    expect(correctStepEvent).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText('Why'), 'wrong ticket');
    await userEvent.click(screen.getByTestId('step-correct-save'));
    await waitFor(() => expect(correctStepEvent).toHaveBeenCalledWith('u-7', 'e1', { corrected_by: 'D.', reason: 'wrong ticket', void: true }));
    expect(onCorrected).toHaveBeenCalled();
    const after = await screen.findAllByTestId('step-event');
    expect(within(after[0]!).getByTestId('step-event-original')).toHaveTextContent(/^Done with step 1 Prepress/);
    expect(within(after[0]!).getByTestId('step-event-mark')).toHaveTextContent('void');
    expect(within(after[0]!).getByTestId('step-correction')).toHaveTextContent(/marked void — it did not happen · by D\. · .+ · why: wrong ticket/);
    expect(within(after[0]!).queryByTestId('step-correct')).toBeNull();
  });

  it("shows the server's refusal in its words and changes nothing", async () => {
    getStepEvents.mockResolvedValue(timeline([event()]));
    correctStepEvent.mockRejectedValue(new Error("Refused: later steps have moved since this done — step 2 'Press' (at). Correct those first, newest first; nothing was changed."));
    render(<StepTimeline unitId="u-7" person="D." />);
    await userEvent.click(await screen.findByTestId('step-correct'));
    await userEvent.type(screen.getByLabelText('Why'), 'wrong ticket');
    await userEvent.click(screen.getByTestId('step-correct-save'));
    expect(await screen.findByTestId('step-correct-refusal')).toHaveTextContent("Refused: later steps have moved since this done — step 2 'Press' (at).");
    expect(screen.getByTestId('step-event-original')).toHaveTextContent(/^Done with step 1 Prepress/);
  });

  it('asks for the right words on a hold, and offers no Correct to a reader', async () => {
    getStepEvents.mockResolvedValue(timeline([event({ kind: 'held', note: 'plate scratched', hold_id: 'h1' })]));
    correctStepEvent.mockResolvedValue({
      correction: { correction_id: 'c1', event_id: 'e1', void: false, at: null, person: null, note: 'plate scratched at the gripper', reason: 'say where', corrected_by: 'AH', corrected_by_user_id: 'u', corrected_at: '2026-12-03T17:00:00Z' },
      event: event({ kind: 'held', note: 'plate scratched' }), steps: [], next_expected: null, reopened_hold_id: null,
    });
    const { unmount } = render(<StepTimeline unitId="u-7" person="AH" />);
    await userEvent.click(await screen.findByTestId('step-correct'));
    await userEvent.click(screen.getByLabelText(/The words are wrong/));
    expect(screen.queryByLabelText('The right time')).toBeNull();
    await userEvent.type(screen.getByLabelText('The right words'), 'plate scratched at the gripper');
    await userEvent.type(screen.getByLabelText('Why'), 'say where');
    await userEvent.click(screen.getByTestId('step-correct-save'));
    await waitFor(() => expect(correctStepEvent).toHaveBeenCalledWith('u-7', 'e1', { corrected_by: 'AH', reason: 'say where', note: 'plate scratched at the gripper' }));
    unmount();
    render(<StepTimeline unitId="u-7" readOnly />);
    await screen.findByTestId('step-event');
    expect(screen.queryByTestId('step-correct')).toBeNull();
  });

  it('offers "Undo back to this step" on an older step: lists the later steps, newest first, and voids them all on one confirm', async () => {
    const a1 = event({ event_id: 'a1', kind: 'arrived', to_state: 'at' });
    const d1 = event({ event_id: 'd1' });
    const a2 = event({ event_id: 'a2', kind: 'arrived', position: 2, step: 'Press', to_state: 'at' });
    const gone = event({ event_id: 'x2', kind: 'arrived', position: 2, step: 'Press', undone: true });
    const d2 = event({ event_id: 'd2', position: 2, step: 'Press' });
    getStepEvents.mockResolvedValue(timeline([a1, d1, a2, gone, d2]));
    undoBackToStepEvent.mockResolvedValue({ corrections: [], voided: [], steps: [], next_expected: null, reopened_hold_ids: [] });
    const onCorrected = vi.fn();
    render(<StepTimeline unitId="u-7" person="AH" onCorrected={onCorrected} />);
    const rows = await screen.findAllByTestId('step-event');
    await userEvent.click(within(rows[1]!).getByTestId('step-correct'));

    expect(screen.getByLabelText(/It did not happen — undo back to this step/)).toBeChecked();
    const listed = within(screen.getByTestId('undo-back-list')).getAllByTestId('undo-back-step');
    // Newest first; the undone scan is not listed.
    expect(listed.map((li) => li.textContent)).toEqual([expect.stringMatching(/^Done with step 2 Press/), expect.stringMatching(/^Arrived at step 2 Press/)]);
    expect(screen.getByTestId('step-correct-save')).toHaveTextContent('Undo back: mark these 3 steps void');

    await userEvent.type(screen.getByLabelText('Why'), 'the whole run was the wrong ticket');
    await userEvent.click(screen.getByTestId('step-correct-save'));
    await waitFor(() => expect(undoBackToStepEvent).toHaveBeenCalledTimes(1));
    expect(undoBackToStepEvent).toHaveBeenCalledWith('u-7', 'd1', { corrected_by: 'AH', reason: 'the whole run was the wrong ticket' });
    expect(correctStepEvent).not.toHaveBeenCalled();
    expect(onCorrected).toHaveBeenCalled();
    expect(await screen.findByTestId('step-correction-result')).toHaveTextContent(/Undone back to: Done with step 1 Prepress .+ 3 steps marked void · by AH · why: the whole run was the wrong ticket/);
  });

  it("shows an undo-back refusal in the server's words", async () => {
    getStepEvents.mockResolvedValue(timeline([event({ event_id: 'd1' }), event({ event_id: 'a2', kind: 'arrived', position: 2, step: 'Press' })]));
    const words = "Refused: undoing back to step 1 'Prepress' (done) stopped at the release — batch 7 is held; nothing was changed.";
    undoBackToStepEvent.mockRejectedValue(new Error(words));
    render(<StepTimeline unitId="u-7" person="AH" />);
    const rows = await screen.findAllByTestId('step-event');
    await userEvent.click(within(rows[0]!).getByTestId('step-correct'));
    await userEvent.type(screen.getByLabelText('Why'), 'wrong ticket');
    await userEvent.click(screen.getByTestId('step-correct-save'));
    expect(await screen.findByTestId('step-correct-refusal')).toHaveTextContent(words);
  });

  it('amends an older step (person and station) whatever was recorded after it', async () => {
    const a1 = event({ event_id: 'a1', kind: 'arrived', to_state: 'at' });
    getStepEvents.mockResolvedValue(timeline([a1, event({ event_id: 'd1' }), event({ event_id: 'a2', kind: 'arrived', position: 2, step: 'Press' })]));
    correctStepEvent.mockResolvedValue({
      correction: { correction_id: 'c1', event_id: 'a1', void: false, at: null, person: 'DB', note: null, station: 'Prepress 2', reason: 'other desk', corrected_by: 'AH', corrected_by_user_id: 'u', corrected_at: '2026-12-03T17:00:00Z' },
      event: a1, steps: [], next_expected: null, reopened_hold_id: null,
    });
    render(<StepTimeline unitId="u-7" person="AH" />);
    const rows = await screen.findAllByTestId('step-event');
    await userEvent.click(within(rows[0]!).getByTestId('step-correct'));
    await userEvent.click(screen.getByLabelText(/The time, person or station is wrong/));
    expect(screen.queryByTestId('undo-back-list')).toBeNull();
    await userEvent.type(screen.getByLabelText('The right person'), 'DB');
    await userEvent.type(screen.getByLabelText('The right station'), 'Prepress 2');
    await userEvent.type(screen.getByLabelText('Why'), 'other desk');
    expect(screen.getByTestId('step-correct-save')).toHaveTextContent('Save correction');
    await userEvent.click(screen.getByTestId('step-correct-save'));
    await waitFor(() => expect(correctStepEvent).toHaveBeenCalledWith('u-7', 'a1', { corrected_by: 'AH', reason: 'other desk', person: 'DB', station: 'Prepress 2' }));
    expect(undoBackToStepEvent).not.toHaveBeenCalled();
    expect(await screen.findByTestId('step-correction-result')).toHaveTextContent(/station → Prepress 2/);
  });

  it("shows a time refused as out of order (ruling 5) in the server's words, naming the step to amend first", async () => {
    const d1 = event({ event_id: 'd1' });
    getStepEvents.mockResolvedValue(timeline([event({ event_id: 'a1', kind: 'arrived', to_state: 'at' }), d1, event({ event_id: 'a2', kind: 'arrived', position: 2, step: 'Press', to_state: 'at' })]));
    const words = "Refused: the corrected time is after step 2 'Press' arrived — amend that arrival first; nothing was changed.";
    correctStepEvent.mockRejectedValue(new Error(words));
    render(<StepTimeline unitId="u-7" person="AH" />);
    const rows = await screen.findAllByTestId('step-event');
    await userEvent.click(within(rows[1]!).getByTestId('step-correct'));
    await userEvent.click(screen.getByLabelText(/The time, person or station is wrong/));
    fireEvent.change(screen.getByLabelText('The right time'), { target: { value: '2026-12-03T16:10' } });
    await userEvent.type(screen.getByLabelText('Why'), 'scanned done too early');
    await userEvent.click(screen.getByTestId('step-correct-save'));
    await waitFor(() => expect(correctStepEvent).toHaveBeenCalledWith('u-7', 'd1', { corrected_by: 'AH', reason: 'scanned done too early', at: new Date('2026-12-03T16:10').toISOString() }));
    expect(await screen.findByTestId('step-correct-refusal')).toHaveTextContent(words);
    // The form stays open with the time as entered, so the person can amend the named step first or change it.
    expect(screen.getByLabelText('The right time')).toHaveValue('2026-12-03T16:10');
  });
});
