import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import FloorPage, { NO_CONNECTION, failedResult, isNoConnection } from '../FloorPage';
import { ApiError } from '../../../api/client';
import * as production from '../../../api/production';
import type { RouteStep, StationScan, StationView } from '../../../types/production';

/** MONDAY items on the floor (usability read, 5 Dec 2026).
 * M2: a request that never got an answer reads "No connection. Check Last
 * scans before trying again." — not a red refusal.
 * M6: scanning the next ticket keeps the last scan's Undo until its time runs
 * out, and the Undo names its batch. */

const step = (position: number, name: string, state: RouteStep['state'] = 'pending'): RouteStep =>
  ({ id: `s${position}`, production_unit_id: 'u-101', position, name, owner_kind: 'station', owner_id: null, state, entered_at: null, left_at: null, note: null }) as RouteStep;
let card: StationView;
const scans: StationScan[] = [];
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

const view = (unitId: string, batch: number): StationView => ({
  unit_id: unitId, batch_number: batch, stock: '120#', docket_number: null,
  steps: [step(1, 'Prepress'), step(2, 'Press')], expected: step(1, 'Prepress'), expected_scan: 'arrived', held: false, batch_holds: [], line_holds: [],
});

beforeEach(() => {
  window.localStorage.setItem('teaky.floor.station', 'Prepress');
  window.localStorage.setItem('teaky.floor.person', 'CP');
  vi.mocked(production.scanArrived).mockReset();
  vi.mocked(production.getStationView).mockReset();
  vi.mocked(production.getStationView).mockImplementation(() => Promise.resolve(card));
});

async function mountAndLookUp(id: string) {
  render(
    <MemoryRouter>
      <FloorPage />
    </MemoryRouter>,
  );
  await userEvent.type(await screen.findByLabelText('Scan the batch ticket'), `${id}{enter}`);
  await screen.findByTestId('station-card');
}

describe('M2: no connection is not a refusal', () => {
  it('a fetch that failed reads as no connection; a server answer stays a refusal', () => {
    expect(isNoConnection(new TypeError('Load failed'))).toBe(true);
    expect(isNoConnection(new ApiError(409, 'Refused: expected Press'))).toBe(false);
    expect(failedResult(new TypeError('Load failed'), 'x')).toEqual({ outcome: 'offline', sentence: NO_CONNECTION });
    expect(failedResult(new ApiError(409, 'Refused: expected Press'), 'x')).toEqual({ outcome: 'refused', sentence: 'Refused: expected Press' });
    expect(NO_CONNECTION).toBe('No connection. Check Last scans before trying again.');
  });

  it('a dropped Arrived shows "No connection…", not "Refused — Load failed"', async () => {
    card = view('u-101', 101);
    await mountAndLookUp('u-101');
    vi.mocked(production.scanArrived).mockRejectedValue(new TypeError('Load failed'));
    await userEvent.click(screen.getByTestId('scan-arrived'));
    const box = await screen.findByTestId('last-scan');
    expect(box).toHaveAttribute('data-outcome', 'offline');
    expect(box).toHaveTextContent(NO_CONNECTION);
    expect(box).not.toHaveTextContent(/Refused/);
    expect(box).not.toHaveTextContent(/Load failed/);
  });
});

describe('M6: the Undo stays through the next lookup and names its batch', () => {
  it('scanning the next ticket keeps "Undo (… s) · batch 101"', async () => {
    card = view('u-101', 101);
    await mountAndLookUp('u-101');
    vi.mocked(production.scanArrived).mockResolvedValue({ unit_id: 'u-101', batch_number: 101, step: step(1, 'Prepress', 'at'), scanned_at: new Date().toISOString(), scanned_by: 'CP', station: 'Prepress', next_expected: step(1, 'Prepress', 'at'), line_holds: [], undo_seconds: 20 } as never);
    await userEvent.click(screen.getByTestId('scan-arrived'));
    expect(await screen.findByTestId('floor-undo')).toHaveTextContent(/^Undo \(\d+ s\) · batch 101$/);
    // the next ticket
    card = view('u-102', 102);
    await userEvent.type(screen.getByLabelText('Scan the batch ticket'), 'u-102{enter}');
    await screen.findByText(/Batch 102/);
    const box = screen.getByTestId('last-scan');
    expect(within(box).getByTestId('floor-undo')).toHaveTextContent(/· batch 101$/);
  });
});
