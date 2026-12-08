import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DeskHold from '../DeskHold';
import type { StationHoldResult } from '../../../types/production';

/** A second Hold from the desk on a batch a person already holds (Fable,
 * 8 Dec 2026): the desk reads the answer and names the first hold, its step
 * and its person, and says the note is kept in Last scans. A first press is
 * unchanged. */

const holdFromStation = vi.fn();
const getStationView = vi.fn();
vi.mock('../../../api/production', () => ({
  getStationView: (...a: unknown[]) => getStationView(...(a as [])),
  holdFromStation: (...a: unknown[]) => holdFromStation(...(a as [])),
}));
vi.mock('../../../lib/currentUser', () => ({
  loadCurrentUser: () => Promise.resolve({ display_name: 'Clayton Pummill', email: 'c@example.test' }),
  resetCurrentUser: vi.fn(),
}));

afterEach(() => {
  holdFromStation.mockReset();
  getStationView.mockReset();
});

const step = { id: 's2', production_unit_id: 'u-101', position: 2, name: 'Press', owner_kind: 'station', owner_id: null, state: 'pending', entered_at: null, left_at: null, note: null };
const first = { unit_id: 'u-101', batch_number: 101, hold_id: 'h-1', step, opened_by: 'Clayton Pummill', detail: '' } as StationHoldResult;

async function pressHold(answer: StationHoldResult) {
  getStationView.mockResolvedValue({ expected: { position: 2, name: 'Press' } });
  holdFromStation.mockResolvedValue(answer);
  render(<DeskHold unitId="u-101" name="Batch 101" onHeld={vi.fn()} buttonStyle={{}} />);
  await userEvent.click(screen.getByTestId('desk-hold-open'));
  await userEvent.type(screen.getByLabelText('What is wrong'), 'wrong stock');
  await userEvent.click(screen.getByTestId('desk-hold'));
  return (await screen.findByTestId('desk-hold-result')).textContent;
}

describe("the desk's Hold when the batch is already held", () => {
  it('names the first hold, its step and its person, and where the note went', async () => {
    expect(await pressHold({ ...first, opened_by: 'Dee', already_held: true })).toBe(
      'Batch 101 was already held at Press by Dee; your note is kept in Last scans.',
    );
  });

  it('drops the step when the answer carries none', async () => {
    expect(await pressHold({ ...first, step: null, opened_by: 'Dee', already_held: true })).toBe(
      'Batch 101 was already held by Dee; your note is kept in Last scans.',
    );
  });

  it('a first press prints the sentence it always has', async () => {
    expect(await pressHold({ ...first, already_held: false })).toBe('Batch 101 is held at Press — it shows on Held with the note.');
  });
});
