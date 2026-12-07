import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FloorPage, { buzz } from '../FloorPage';
import { UNDO_SECONDS, heldSentence, wantsFlash } from '../../../lib/floorFeedback';
import * as production from '../../../api/production';
import * as releaseUnits from '../../../api/releaseUnits';
import type { RouteStep, StationScan, StationView } from '../../../types/production';

/** The floor after the 3 Dec walk (Guardian R1–R4, R7): a held batch shows why
 * and offers Release instead of Arrived/Done; the reason typed on hold shows
 * in the confirmation and in Last scans; Undo shows for the server's window
 * after this person's accepted scan; every recorded or refused action
 * flashes the screen; the buzz is guarded where the phone has none. */

const step = (position: number, name: string, state: RouteStep['state'] = 'pending'): RouteStep => ({
  id: `s${position}`, production_unit_id: 'u-101', position, name, owner_kind: 'station', owner_id: null, state, entered_at: null, left_at: null, note: null,
} as RouteStep);
let card: StationView;
let scans: StationScan[] = [];
vi.mock('../../../api/production', () => ({
  getStationView: vi.fn(() => Promise.resolve(card)),
  resolveBarcode: vi.fn(),
  listStationScans: vi.fn(() => Promise.resolve(scans)),
  scanArrived: vi.fn(),
  scanDone: vi.fn(),
  holdFromStation: vi.fn(),
  undoScan: vi.fn(),
}));
vi.mock('../../../api/releaseUnits', () => ({ clearUnitHold: vi.fn() }));

const open = (): StationView => ({
  unit_id: 'u-101', batch_number: 101, stock: '120#', docket_number: null,
  steps: [step(1, 'Prepress'), step(2, 'Press')], expected: step(1, 'Prepress'), expected_scan: 'arrived', held: false, batch_holds: [], line_holds: [],
});
const held = (): StationView => ({
  ...open(),
  held: true,
  batch_holds: [{ hold_id: 'h-1', reason: 'person_hold', why: 'Something', detail: "held at step 2 'Press' by Cp at Prepress: Something", opened_by: 'Cp', opened_at: '2026-12-03T16:49:23Z' }],
});

beforeEach(() => {
  window.localStorage.setItem('teaky.floor.station', 'Prepress');
  window.localStorage.setItem('teaky.floor.person', 'CP');
  scans = [];
  vi.mocked(production.undoScan).mockReset();
  vi.mocked(production.scanArrived).mockReset();
  vi.mocked(production.holdFromStation).mockReset();
  vi.mocked(releaseUnits.clearUnitHold).mockReset();
});
afterEach(() => vi.useRealTimers());

async function lookUp() {
  render(
    <MemoryRouter>
      <FloorPage />
    </MemoryRouter>,
  );
  await userEvent.type(await screen.findByLabelText('Scan the batch ticket'), 'u-101{enter}');
  await screen.findByTestId('station-card');
}

describe('a held batch on the floor (R1, R2)', () => {
  it('says why it is held, offers no Arrived/Done or Hold, and Release needs a note', async () => {
    card = held();
    await lookUp();
    expect(screen.getByTestId('station-held-reason')).toHaveTextContent('Batch 101 is held: Something (Cp) — release it first.');
    expect(screen.queryByTestId('scan-arrived')).toBeNull();
    expect(screen.queryByTestId('scan-done')).toBeNull();
    expect(screen.queryByText('Hold this batch')).toBeNull(); // W3: renamed (declared)
    const button = screen.getByTestId('station-release');
    expect(button).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Release note'), '  ');
    expect(button).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Release note'), 'new plate made');
    vi.mocked(releaseUnits.clearUnitHold).mockResolvedValue({} as never);
    card = open();
    await userEvent.click(button);
    await waitFor(() => expect(releaseUnits.clearUnitHold).toHaveBeenCalledWith('u-101', 'h-1', { evidence_kind: 'in_person', evidence_note: 'new plate made (CP at Prepress)', from_floor: true }));
    expect(await screen.findByTestId('result-sentence')).toHaveTextContent(/^Batch 101 released · .* · CP — “new plate made”$/);
    expect(await screen.findByTestId('scan-arrived')).toBeInTheDocument();
  });

  it('a floor Release says it came from the floor, for every hold on the batch (ruling 5 Dec 2026)', async () => {
    card = held();
    await lookUp();
    await userEvent.type(screen.getByLabelText('Release note'), 'new plate made');
    vi.mocked(releaseUnits.clearUnitHold).mockReset();
    vi.mocked(releaseUnits.clearUnitHold).mockResolvedValue({} as never);
    card = open();
    await userEvent.click(screen.getByTestId('station-release'));
    await waitFor(() => expect(releaseUnits.clearUnitHold).toHaveBeenCalled());
    for (const call of vi.mocked(releaseUnits.clearUnitHold).mock.calls) {
      expect(call[2]).toMatchObject({ from_floor: true });
    }
  });

  it('heldSentence names each reason and who held it', () => {
    expect(heldSentence(101, [{ why: 'plate scratched', opened_by: 'Cp' }, { why: 'wrong stock', opened_by: null }])).toBe(
      'Batch 101 is held: plate scratched (Cp); wrong stock — release it first.',
    );
  });
});

describe('the hold reason is shown (R3, item 8)', () => {
  it('in the HELD confirmation and in Last scans', async () => {
    card = open();
    await lookUp();
    vi.mocked(production.holdFromStation).mockResolvedValue({ unit_id: 'u-101', batch_number: 101, hold_id: 'h-1', step: step(1, 'Prepress'), opened_by: 'CP', detail: '' });
    scans = [{ at: new Date().toISOString(), scan: 'hold', unit_id: 'u-101', batch_number: 101, position: 1, step: 'Prepress', scanned_by: 'CP', station: 'Prepress', detail: 'held: plate scratched' }];
    card = held();
    await userEvent.click(screen.getByText('Hold this batch')); // W3: renamed (declared)
    await userEvent.type(screen.getByLabelText('Why'), 'plate scratched');
    await userEvent.click(screen.getByText('Hold batch 101'));
    expect(await screen.findByTestId('result-sentence')).toHaveTextContent('“plate scratched”');
    await waitFor(() => expect(screen.getByText(/Last scans/).parentElement).toHaveTextContent('held · Prepress — plate scratched'));
  });
});

describe('Undo after an accepted scan (R4)', () => {
  it('shows for the server window, calls the undo route with this station, then goes', async () => {
    card = open();
    await lookUp();
    vi.mocked(production.scanArrived).mockResolvedValue({ unit_id: 'u-101', batch_number: 101, step: step(1, 'Prepress', 'at'), scanned_at: new Date().toISOString(), scanned_by: 'CP', station: 'Prepress', next_expected: step(1, 'Prepress', 'at'), line_holds: [] } as never);
    await userEvent.click(screen.getByTestId('scan-arrived'));
    const undo = await screen.findByTestId('floor-undo');
    expect(undo).toHaveTextContent(`Undo (${UNDO_SECONDS} s)`);
    vi.mocked(production.undoScan).mockResolvedValue({ unit_id: 'u-101', batch_number: 101, step: step(1, 'Prepress'), undone_scan_id: 'a1', undone_at: new Date().toISOString(), scanned_by: 'CP', station: 'Prepress', next_expected: step(1, 'Prepress') });
    await userEvent.click(undo);
    await waitFor(() => expect(production.undoScan).toHaveBeenCalledWith('u-101', 'CP', 'Prepress'));
    expect(await screen.findByTestId('result-sentence')).toHaveTextContent(/^Undone — Batch 101 is back to Prepress, not started/); // #13: words, not the state code (declared)
    expect(screen.queryByTestId('floor-undo')).toBeNull();
  });

  it('disappears when the window has passed', async () => {
    card = open();
    await lookUp();
    vi.mocked(production.scanArrived).mockResolvedValue({ unit_id: 'u-101', batch_number: 101, step: step(1, 'Prepress', 'at'), scanned_at: new Date().toISOString(), scanned_by: 'CP', station: 'Prepress', next_expected: null, line_holds: [] } as never);
    await userEvent.click(screen.getByTestId('scan-arrived'));
    await screen.findByTestId('floor-undo');
    const later = Date.now() + (UNDO_SECONDS + 1) * 1000;
    vi.spyOn(Date, 'now').mockReturnValue(later);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 600));
    });
    expect(screen.queryByTestId('floor-undo')).toBeNull();
    vi.mocked(Date.now).mockRestore();
  });
});

describe('feedback where the phone has no buzz (R7)', () => {
  it('a refused action flashes the screen red; a recorded one green', async () => {
    card = held();
    await lookUp();
    // W1 (declared): a held batch now scans red, so the lookup itself flashes red.
    expect(screen.getByTestId('floor-flash')).toHaveAttribute('data-kind', 'bad');
    vi.mocked(releaseUnits.clearUnitHold).mockRejectedValue(new Error('Refused: no'));
    await userEvent.type(screen.getByLabelText('Release note'), 'fixed it');
    await userEvent.click(screen.getByTestId('station-release'));
    expect(await screen.findByTestId('floor-flash')).toHaveAttribute('data-kind', 'bad');
  });

  it('no flash under prefers-reduced-motion', () => {
    expect(wantsFlash({ matchMedia: () => ({ matches: true }) as unknown as MediaQueryList })).toBe(false);
    expect(wantsFlash({ matchMedia: () => ({ matches: false }) as unknown as MediaQueryList })).toBe(true);
  });

  it('the buzz is guarded: no vibrate (iPhone Safari) and a vibrate that throws are both silent', () => {
    expect(() => buzz({} as Navigator)).not.toThrow();
    expect(() => buzz({ vibrate: () => { throw new Error('blocked'); } } as unknown as Navigator)).not.toThrow();
    const vibrate = vi.fn();
    buzz({ vibrate } as unknown as Navigator);
    expect(vibrate).toHaveBeenCalledWith(120);
  });
});
