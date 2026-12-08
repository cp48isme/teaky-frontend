import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FloorPage, { clockTime } from '../FloorPage';
import * as production from '../../../api/production';
import type { RouteStep, StationHoldResult, StationView } from '../../../types/production';

/** A second Hold on a batch a person already holds (Fable, 8 Dec 2026): the
 * answer is the first hold, so the floor says who held it and at which step,
 * and that this press's note is kept in Last scans — never that this
 * person's name and note are on the hold. A first press is unchanged. */

const step = (position: number, name: string): RouteStep => ({
  id: `s${position}`, production_unit_id: 'u-101', position, name, owner_kind: 'station', owner_id: null, state: 'pending', entered_at: null, left_at: null, note: null,
} as RouteStep);
const card: StationView = {
  unit_id: 'u-101', batch_number: 101, stock: '120#', docket_number: null,
  steps: [step(1, 'Prepress'), step(2, 'Press')], expected: step(1, 'Prepress'), expected_scan: 'arrived', held: false, batch_holds: [], line_holds: [],
};
vi.mock('../../../api/production', () => ({
  getStationView: vi.fn(() => Promise.resolve(card)),
  resolveBarcode: vi.fn(),
  listStationScans: vi.fn(() => Promise.resolve([])),
  scanArrived: vi.fn(),
  scanDone: vi.fn(),
  holdFromStation: vi.fn(),
  undoScan: vi.fn(),
}));
vi.mock('../../../api/releaseUnits', () => ({ clearUnitHold: vi.fn() }));

const NOW = new Date('2026-12-08T15:04:00Z');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  window.localStorage.setItem('teaky.floor.station', 'Prepress');
  window.localStorage.setItem('teaky.floor.person', 'CP');
  vi.mocked(production.holdFromStation).mockReset();
});
afterEach(() => vi.useRealTimers());

async function pressHold(answer: StationHoldResult) {
  vi.mocked(production.holdFromStation).mockResolvedValue(answer);
  render(
    <MemoryRouter>
      <FloorPage />
    </MemoryRouter>,
  );
  await userEvent.type(await screen.findByLabelText('Scan the batch ticket'), 'u-101{enter}');
  await screen.findByTestId('station-card');
  await userEvent.click(screen.getByText('Hold this batch'));
  await userEvent.type(screen.getByLabelText('Why'), 'plate scratched');
  await userEvent.click(screen.getByText('Hold batch 101'));
  return (await screen.findByTestId('result-sentence')).textContent;
}

const first: StationHoldResult = { unit_id: 'u-101', batch_number: 101, hold_id: 'h-1', step: step(1, 'Prepress'), opened_by: 'CP', detail: '' };

describe('Hold on the floor when the batch is already held', () => {
  it('names the first hold, its step and its person, and where the note went', async () => {
    expect(await pressHold({ ...first, step: step(2, 'Press'), opened_by: 'Dee', already_held: true })).toBe(
      'Batch 101 was already held at Press by Dee; your note is kept in Last scans.',
    );
  });

  it('drops the step when the answer carries none', async () => {
    expect(await pressHold({ ...first, step: null, opened_by: 'Dee', already_held: true })).toBe(
      'Batch 101 was already held by Dee; your note is kept in Last scans.',
    );
  });

  it('a first press prints the sentence it always has', async () => {
    expect(await pressHold({ ...first, already_held: false })).toBe(
      `Batch 101 held at Prepress · ${clockTime(undefined, () => NOW)} · CP — “plate scratched” — it shows on Held with your name and the step.`,
    );
  });
});
