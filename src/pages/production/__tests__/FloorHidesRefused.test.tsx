import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import FloorPage from '../FloorPage';
import type { StationView } from '../../../types/production';

/** Clayton's walk on Deploy 3 (7 Dec 2026), item 4: a button the server would
 * refuse is not shown. The server takes "arrived" only while the expected step
 * is pending and "done" only while it is arrived (floor_service._check); a
 * batch with nothing left on its route takes no hold at a step; a batch whose
 * every order is cancelled takes no scan and no hold (item 2). */

const step = (position: number, name: string, state: 'pending' | 'at' | 'done') => ({
  id: `s${position}`, production_unit_id: 'u-113', position, name, owner_kind: 'station' as const, owner_id: null, state, entered_at: null, left_at: null, note: null,
});
let card: StationView;
vi.mock('../../../api/production', () => ({
  getStationView: vi.fn(() => Promise.resolve(card)),
  listStationScans: vi.fn(() => Promise.resolve([])),
  scanArrived: vi.fn(),
  scanDone: vi.fn(),
  holdFromStation: vi.fn(),
}));

beforeEach(() => {
  window.localStorage.setItem('teaky.floor.station', 'Press');
  window.localStorage.setItem('teaky.floor.person', 'CP');
});

async function scanTicket() {
  render(
    <MemoryRouter>
      <FloorPage />
    </MemoryRouter>,
  );
  await userEvent.type(await screen.findByLabelText('Scan the batch ticket'), 'u-113{enter}');
  await screen.findByTestId('station-card');
}

const base = (over: Partial<StationView>): StationView => ({
  unit_id: 'u-113', batch_number: 113, stock: '120#', docket_number: null,
  steps: [step(1, 'Prepress', 'done'), step(2, 'Press', 'pending')], expected: step(2, 'Press', 'pending'), expected_scan: 'arrived', held: false, ...over,
});

describe('the floor shows only the scan the server will take', () => {
  it('pending at Press: "Arrived at Press" shown, no Done button', async () => {
    card = base({});
    await scanTicket();
    expect(screen.getByTestId('scan-arrived')).toHaveTextContent('Arrived at Press');
    expect(screen.queryByTestId('scan-done')).toBeNull();
  });

  it('already arrived at Press: no "Arrived at Press", only Done', async () => {
    card = base({ steps: [step(1, 'Prepress', 'done'), step(2, 'Press', 'at')], expected: step(2, 'Press', 'at'), expected_scan: 'done' });
    await scanTicket();
    expect(screen.queryByTestId('scan-arrived')).toBeNull();
    expect(screen.queryByText(/Arrived at Press/)).toBeNull();
    expect(screen.getByTestId('scan-done')).toHaveTextContent('Done — route finished');
  });

  it('route finished: no scan and no Hold this batch', async () => {
    card = base({ steps: [step(1, 'Prepress', 'done'), step(2, 'Press', 'done')], expected: null, expected_scan: null });
    await scanTicket();
    expect(screen.queryByTestId('scan-arrived')).toBeNull();
    expect(screen.queryByTestId('scan-done')).toBeNull();
    expect(screen.queryByTestId('station-hold-open')).toBeNull();
    expect(screen.getByTestId('station-hold-none')).toHaveTextContent('Nothing is left on its route to hold it at.');
  });

  it('every order on it cancelled: no scan, no hold, and the sentence says why', async () => {
    card = base({ all_lines_cancelled: true });
    await scanTicket();
    expect(screen.queryByTestId('scan-arrived')).toBeNull();
    expect(screen.queryByTestId('scan-done')).toBeNull();
    expect(screen.queryByTestId('station-hold-open')).toBeNull();
    expect(screen.queryByTestId('station-hold-none')).toBeNull();
    expect(screen.getByTestId('station-all-cancelled')).toHaveTextContent('Every order on Batch 113 is cancelled, so nothing is recorded here.');
  });
  it('held and every order cancelled: the hold is said, but no Release form (the server refuses it)', async () => {
    card = base({
      all_lines_cancelled: true, held: true,
      batch_holds: [{ hold_id: 'h-1', reason: 'person_hold', why: 'Wrong stock', detail: 'held at step 2 Press by CP: Wrong stock', opened_by: 'CP', opened_at: '2026-12-07T14:00:00Z', step: 'step 2 Press' }],
    });
    await scanTicket();
    expect(screen.getByTestId('station-held-reason')).toHaveTextContent('Wrong stock');
    expect(screen.queryByTestId('station-release')).toBeNull();
    expect(screen.queryByLabelText('Release note')).toBeNull();
    expect(screen.queryByTestId('station-held-next')).toBeNull();
  });
});

describe('a line placed on a note (W12, backend #430)', () => {
  it('the station card names it in the server\'s sentence', async () => {
    card = base({
      note_placed: [
        { line_item_id: 'l1', order_number: 'W7001', reason: 'art_missing', what: 'no art file yet', note: 'Art is on the shared drive', cleared_by: 'CP', cleared_at: '2026-12-07T18:00:00Z', no_art_file: true, sentence: 'Placed on a note: no art file yet (W7001) — cleared by CP: Art is on the shared drive' },
      ],
    });
    await scanTicket();
    expect(screen.getByTestId('note-placed')).toHaveTextContent('Placed on a note: no art file yet (W7001) — cleared by CP: Art is on the shared drive');
  });
  it('shows nothing when the backend sends none', async () => {
    card = base({});
    await scanTicket();
    expect(screen.queryByTestId('note-placed')).toBeNull();
  });
});
