import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import FloorPage from '../FloorPage';
import { lineHoldSentence } from '../../../lib/held';
import type { LineHoldWarning, StationView } from '../../../types/production';

/** Guardian 20:25 (1 Dec 2026), the readers of StationView.held: after
 * backend #363, `held` is the batch's own hold only. The card's "HELD" keeps
 * that meaning (a scan is refused), and a hold on one of the batch's lines —
 * which used to show as HELD — is said on the card as a warning instead of
 * being dropped. */

const step = (position: number, name: string) => ({
  id: `s${position}`, production_unit_id: 'u-101', position, name, owner_kind: 'station' as const, owner_id: null, state: 'pending' as const, entered_at: null, left_at: null, note: null,
});
const hold = (reason: string): LineHoldWarning => ({
  hold_id: `h-${reason}`, line_item_id: `l-${reason}`, reason, detail: null, opened_at: '2026-12-01T19:00:00Z',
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

const base = (): StationView => ({
  unit_id: 'u-101', batch_number: 101, stock: '120#', docket_number: null,
  steps: [step(1, 'Prepress'), step(2, 'Pack')], expected: step(1, 'Prepress'), expected_scan: 'arrived', held: false,
});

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
  await userEvent.type(await screen.findByLabelText('Scan the batch ticket'), 'u-101{enter}');
  await screen.findByTestId('station-card');
}

describe('line holds on the station card', () => {
  it('a line-only hold shows as a warning, not as HELD', async () => {
    card = { ...base(), line_holds: [hold('art_missing')] };
    await lookUp();
    expect(screen.getByTestId('station-line-holds')).toHaveTextContent(
      'Heads up: 1 line of this batch is on hold (No art file yet). The scan still counts; Held has the detail.',
    );
    expect(screen.getByTestId('station-card-meta').textContent).not.toMatch(/HELD/);
  });

  it("the batch's own hold shows HELD; no line holds, no warning", async () => {
    card = { ...base(), held: true, line_holds: [] };
    await lookUp();
    expect(screen.getByTestId('station-card-meta').textContent).toMatch(/ · HELD$/);
    expect(screen.queryByTestId('station-line-holds')).toBeNull();
  });

  it('a backend older than #363 (no line_holds) shows no warning', async () => {
    card = base();
    await lookUp();
    expect(screen.queryByTestId('station-line-holds')).toBeNull();
  });

  it('lineHoldSentence counts lines and names each reason once', () => {
    expect(lineHoldSentence([hold('art_missing'), { ...hold('art_missing'), hold_id: 'h2' }, hold('awaiting_proof')])).toBe(
      'Heads up: 3 lines of this batch are on hold (No art file yet, Proof not approved). The scan still counts; Held has the detail.',
    );
    expect(lineHoldSentence([hold('some_new_reason')])).toBe(
      'Heads up: 1 line of this batch is on hold (some new reason). The scan still counts; Held has the detail.',
    );
  });
});
