import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ReleaseUnitsPanel from '../components/orders/ReleaseUnitsPanel';
import FloorPage from '../pages/production/FloorPage';
import { useOrderRelease } from '../hooks/orders/useOrderRelease';
import type { Order } from '../types/order';
import type { ReleaseUnit } from '../types/releaseUnit';
import type { StationView } from '../types/production';

/** 7 Dec 2026 (functional audit, staff side): D7 a press-run group shows no
 * Release, only "Goes out with its batch"; wording 5 a refused scan says why
 * in Last scans; wording 8 a push the server skipped is not announced as a
 * success. */

vi.mock('../api/releaseUnits', () => ({
  cancelHeldUnits: vi.fn(), clearUnitHold: vi.fn(), linkUnit: vi.fn(), releaseUnit: vi.fn(), unitNotFound: vi.fn(),
}));

const step = (position: number, name: string, state: 'pending' | 'at' | 'done') => ({
  id: `s${position}`, production_unit_id: 'u-113', position, name, owner_kind: 'station' as const, owner_id: null, state, entered_at: null, left_at: null, note: null,
});
const card: StationView = {
  unit_id: 'u-113', batch_number: 113, stock: '120#', docket_number: null,
  steps: [step(1, 'Prepress', 'done'), step(2, 'Press', 'pending')], expected: step(2, 'Press', 'pending'), expected_scan: 'arrived', held: false,
};
const REFUSED = 'Refused: this batch\'s next step is Press (step 2), not step 3.';
vi.mock('../api/production', () => ({
  getStationView: vi.fn(() => Promise.resolve(card)),
  listStationScans: vi.fn(() => Promise.resolve([
    { at: new Date().toISOString(), scan: 'refused', unit_id: 'u-113', batch_number: 113, position: 3, step: 'Cut', scanned_by: 'CP', station: 'Press', detail: REFUSED },
  ])),
  scanArrived: vi.fn(),
  scanDone: vi.fn(),
  holdFromStation: vi.fn(),
}));

const manualPushOrder = vi.fn();
const getOrderSyncStatus = vi.fn(() => Promise.resolve(null));
vi.mock('../api/mis', () => ({
  manualPushOrder: (...a: unknown[]) => manualPushOrder(...a),
  getOrderSyncStatus: () => getOrderSyncStatus(),
}));
const announce = vi.fn();
vi.mock('../hooks/useStatus', () => ({ useStatus: () => ({ announce }) }));

const order = {
  id: 'o1', order_number: 'ORD-1', line_items: [{ id: 'a', product_name: 'BC standard', quantity: 1, needs_proof: false, proof_status: null }],
} as unknown as Order;
const group = {
  id: 'g1', organization_id: 'o', portal_id: null, source_order_id: 'o1', kind: 'shipment', formation: 'single', channel: 'press_run',
  ordinal: 1, partition_key: null, release_state: null, release_attempts: 0, released_at: null, released_by_id: null, frozen_at: null,
  reference: 'W7001', references: [], subtotal: '0', freight: '0', tax: '0', total: '0', cancelled_at: null, cancel_reason: null,
  line_item_ids: ['a'], holds: [], created_at: '2026-12-07', updated_at: '2026-12-07',
} as ReleaseUnit;

beforeEach(() => {
  window.localStorage.setItem('teaky.floor.station', 'Press');
  window.localStorage.setItem('teaky.floor.person', 'CP');
  announce.mockClear();
  manualPushOrder.mockReset();
  getOrderSyncStatus.mockClear();
});

describe('D7: a press-run group', () => {
  it('shows "Goes out with its batch" and no Release button', () => {
    render(
      <MemoryRouter>
        <ReleaseUnitsPanel order={order} units={[group]} onChanged={async () => {}} />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('goes-with-batch')).toHaveTextContent('Goes out with its batch — Batches');
    expect(screen.queryByRole('button', { name: 'Release this group to production' })).toBeNull();
  });
  it('a hotel group still offers Release', () => {
    render(
      <MemoryRouter>
        <ReleaseUnitsPanel order={order} units={[{ ...group, channel: 'hotel_portal' }]} onChanged={async () => {}} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Release this group to production' })).toBeInTheDocument();
    expect(screen.queryByTestId('goes-with-batch')).toBeNull();
  });
});

describe('wording 5: Last scans', () => {
  it('a refused scan says why', async () => {
    render(
      <MemoryRouter>
        <FloorPage />
      </MemoryRouter>,
    );
    await userEvent.type(await screen.findByLabelText('Scan the batch ticket'), 'u-113{enter}');
    await screen.findByTestId('station-card');
    expect(await screen.findByTestId('last-scan-refused-reason')).toHaveTextContent(REFUSED);
  });
});

describe('wording 8: a skipped push', () => {
  it('is said as nothing sent, never as a success', async () => {
    manualPushOrder.mockResolvedValue({ status: 'skipped', sync_log: null });
    const { result } = renderHook(() =>
      useOrderRelease('o1', { order: null, syncStatus: null, setOrder: vi.fn(), setSyncStatus: vi.fn(), reload: vi.fn(async () => {}), refreshSync: vi.fn() }),
    );
    act(() => result.current.handleManualPush());
    await waitFor(() => expect(announce).toHaveBeenCalledWith('error', 'Push to DocketManager: Nothing was sent: DocketManager is not set up for this shop.'));
    expect(announce).not.toHaveBeenCalledWith('success', expect.anything());
    expect(getOrderSyncStatus).not.toHaveBeenCalled();
  });
});
