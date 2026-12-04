import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import FloorPage from '../FloorPage';
import type { RouteStep, StationView } from '../../../types/production';

/** W9 (3 Dec 2026): a renamed station on the station card. A step already
 * recorded keeps the name it was recorded under and shows the current one
 * beside it; the next step reads as the station's current name. */

const step = (position: number, name: string, state: RouteStep['state']): RouteStep => ({
  id: `s${position}`, production_unit_id: 'u-7', position, name, owner_kind: 'station', owner_id: null, state, entered_at: null, left_at: null, note: null,
});
let card: StationView;
vi.mock('../../../api/production', () => ({
  getStationView: vi.fn(() => Promise.resolve(card)),
  resolveBarcode: vi.fn(),
  listStationScans: vi.fn(() => Promise.resolve([])),
  scanArrived: vi.fn(),
  scanDone: vi.fn(),
  holdFromStation: vi.fn(),
}));

beforeEach(() => {
  window.localStorage.setItem('teaky.floor.station', 'Prepress');
  window.localStorage.setItem('teaky.floor.person', 'CP');
});

async function lookUp() {
  render(
    <MemoryRouter>
      <FloorPage />
    </MemoryRouter>,
  );
  await userEvent.type(await screen.findByLabelText('Scan the batch ticket'), 'u-7{enter}');
  await screen.findByTestId('station-card');
}

describe('renamed stations on the station card', () => {
  it("a recorded step reads \"Press (now 'Offset 1')\"; the next step its current name", async () => {
    card = {
      unit_id: 'u-7', batch_number: 7, stock: null, docket_number: null,
      steps: [step(1, 'Press', 'done'), step(2, 'Cut', 'pending')],
      expected: step(2, 'Cut', 'pending'), expected_scan: 'arrived', held: false,
      station_names: [{ station: 'Press', name: 'Offset 1' }, { station: 'Cut', name: 'Guillotine' }],
    };
    await lookUp();
    const card_ = screen.getByTestId('station-card');
    expect(card_).toHaveTextContent("1 · Press (now 'Offset 1') ✓");
    expect(card_).toHaveTextContent('2 · Guillotine');
    expect(screen.getByTestId('scan-arrived')).toHaveTextContent('Arrived at Guillotine');
  });

  it('no names from the server (an older backend): the steps read as recorded', async () => {
    card = {
      unit_id: 'u-7', batch_number: 7, stock: null, docket_number: null,
      steps: [step(1, 'Press', 'done'), step(2, 'Cut', 'pending')],
      expected: step(2, 'Cut', 'pending'), expected_scan: 'arrived', held: false,
    };
    await lookUp();
    expect(screen.getByTestId('station-card')).toHaveTextContent('1 · Press ✓');
    expect(screen.getByTestId('scan-arrived')).toHaveTextContent('Arrived at Cut');
  });
});
