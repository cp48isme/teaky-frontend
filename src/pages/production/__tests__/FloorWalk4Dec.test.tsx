import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import FloorPage from '../FloorPage';
import { UNDO_SECONDS } from '../../../lib/floorFeedback';
import * as production from '../../../api/production';
import type { RouteStep, StationView } from '../../../types/production';

/** Floor walks 2 and 3 (4 Dec 2026): F6 no silent buttons — Release and Hold
 * say what they need next to the button until it is given; F8 after a lookup
 * the box reads as ready for the next ticket; F9 Undo sits in the Recorded
 * box with a countdown over the server's 30-second window. */

const step = (position: number, name: string, state: RouteStep['state'] = 'pending'): RouteStep => ({
  id: `s${position}`, production_unit_id: 'u-101', position, name, owner_kind: 'station', owner_id: null, state, entered_at: null, left_at: null, note: null,
} as RouteStep);
let card: StationView;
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

const open = (): StationView => ({
  unit_id: 'u-101', batch_number: 101, stock: '120#', docket_number: null,
  steps: [step(1, 'Prepress'), step(2, 'Press')], expected: step(1, 'Prepress'), expected_scan: 'arrived', held: false, batch_holds: [], line_holds: [],
} as StationView);
const held = (): StationView => ({
  ...open(),
  held: true,
  batch_holds: [{ hold_id: 'h-1', reason: 'person_hold', why: 'Something', detail: "held at step 2 'Press' by Cp at Prepress: Something", opened_by: 'Cp', opened_at: '2026-12-03T16:49:23Z', step: 'step 2 Press' }],
});

beforeEach(() => {
  window.localStorage.setItem('teaky.floor.station', 'Prepress');
  window.localStorage.setItem('teaky.floor.person', 'CP');
  vi.mocked(production.scanArrived).mockReset();
});

async function lookUp() {
  render(
    <MemoryRouter>
      <FloorPage />
    </MemoryRouter>,
  );
  await userEvent.type(await screen.findByLabelText('Scan the batch ticket'), 'u-101{enter}');
  await screen.findByTestId('station-card');
}

describe('F6: no silent buttons on the floor', () => {
  it('Release says it needs a short note until one is typed', async () => {
    card = held();
    await lookUp();
    expect(screen.getByTestId('station-release')).toBeDisabled();
    expect(screen.getByTestId('station-release-why')).toHaveTextContent('Add a short note about what was done');
    await userEvent.type(screen.getByLabelText('Release note'), 'ab');
    expect(screen.getByTestId('station-release-why')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Release note'), 'c');
    expect(screen.queryByTestId('station-release-why')).toBeNull();
    expect(screen.getByTestId('station-release')).toBeEnabled();
  });

  it('Hold says it needs a short note about what is wrong until one is typed', async () => {
    card = open();
    await lookUp();
    await userEvent.click(screen.getByText('Hold this batch')); // W3: renamed (declared)
    const hold = screen.getByText('Hold batch 101');
    expect(hold).toBeDisabled();
    expect(screen.getByTestId('station-hold-why')).toHaveTextContent('Add a short note about what is wrong');
    await userEvent.type(screen.getByLabelText('Why'), 'plate scratched');
    expect(screen.queryByTestId('station-hold-why')).toBeNull();
    expect(hold).toBeEnabled();
  });
});

describe('F8: after a lookup the box is ready for the next ticket', () => {
  it('reads "Scan or type the next ticket" and stays in place', async () => {
    card = open();
    await lookUp();
    const field = screen.getByLabelText('Scan the batch ticket');
    expect(field).toHaveAttribute('placeholder', 'Scan or type the next ticket');
    expect(field).toHaveValue('');
    expect(field).toHaveAccessibleDescription(/Found\. Scan or type the next ticket here when it comes\./);
    expect(screen.getByTestId('floor-scan-next')).toBeInTheDocument();
  });
});

describe('F9: Undo inside the Recorded box, 20 seconds (Clayton, 4 Dec 16:42)', () => {
  it('the window is 20 s, and the countdown follows the server window the scan carries', async () => {
    expect(UNDO_SECONDS).toBe(20);
    card = open();
    await lookUp();
    vi.mocked(production.scanArrived).mockResolvedValue({ unit_id: 'u-101', batch_number: 101, step: step(1, 'Prepress', 'at'), scanned_at: new Date().toISOString(), scanned_by: 'CP', station: 'Prepress', next_expected: step(1, 'Prepress', 'at'), line_holds: [], undo_seconds: 20 } as never);
    await userEvent.click(screen.getByTestId('scan-arrived'));
    const box = await screen.findByTestId('last-scan');
    expect(box).toHaveTextContent('Recorded');
    const undo = within(box).getByTestId('floor-undo');
    expect(undo).toHaveTextContent('Undo (20 s)');
    expect(within(box).getByTestId('floor-undo-countdown')).toBeInTheDocument();
  });

  it('uses the window the server sends when it differs from the constant', async () => {
    card = open();
    await lookUp();
    vi.mocked(production.scanArrived).mockResolvedValue({ unit_id: 'u-101', batch_number: 101, step: step(1, 'Prepress', 'at'), scanned_at: new Date().toISOString(), scanned_by: 'CP', station: 'Prepress', next_expected: null, line_holds: [], undo_seconds: 12 } as never);
    await userEvent.click(screen.getByTestId('scan-arrived'));
    expect(await screen.findByTestId('floor-undo')).toHaveTextContent('Undo (12 s)');
  });
});
