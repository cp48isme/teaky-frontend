import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import FloorPage from '../FloorPage';
import CameraScan, { cameraAvailable, type Decoder } from '../../../components/production/CameraScan';
import { isScanCode, normaliseScanCode } from '../../../lib/scanCode';
import type { StationView } from '../../../types/production';

/** Rev 49 (30 Nov 2026), item 6 — phones are the scanners. The camera hands
 * its text to the same handler the typed path uses; a ticket code is resolved
 * to its unit before the station view is read; the last scan is shown large;
 * station and initials survive a remount and a lock/unlock; targets ≥ 48 px. */

const step = (position: number, name: string, state: 'pending' | 'at' | 'done') => ({
  id: `s${position}`, production_unit_id: 'u-139', position, name, owner_kind: 'station' as const, owner_id: null, state, entered_at: null, left_at: null, note: null,
});
let card: StationView;
const getStationView = vi.fn(() => Promise.resolve(card));
const resolveBarcode = vi.fn(() => Promise.resolve({ kind: 'unit' as const, scan_code: 'K7M2Q9XA', unit_id: 'u-139', batch_label: 'Batch 139', line_item_id: null, order_number: null, reference: null }));
const scanArrived = vi.fn();
vi.mock('../../../api/production', () => ({
  getStationView: (...args: unknown[]) => getStationView(...(args as [])),
  resolveBarcode: (...args: unknown[]) => resolveBarcode(...(args as [])),
  listStationScans: vi.fn(() => Promise.resolve([])),
  scanArrived: (...args: unknown[]) => scanArrived(...(args as [])),
  scanDone: vi.fn(),
  holdFromStation: vi.fn(),
}));

beforeEach(() => {
  window.localStorage.setItem('teaky.floor.station', 'Cutter');
  window.localStorage.setItem('teaky.floor.person', 'D.');
  card = {
    unit_id: 'u-139', batch_number: 139, stock: '120#', docket_number: '86993',
    steps: [step(1, 'Prepress', 'done'), step(2, 'Press', 'done'), step(3, 'Cut', 'pending'), step(4, 'Pack', 'pending')],
    expected: step(3, 'Cut', 'pending'), expected_scan: 'arrived', held: false,
  };
  getStationView.mockClear();
  resolveBarcode.mockClear();
  scanArrived.mockReset();
});

function mount() {
  return render(
    <MemoryRouter>
      <FloorPage />
    </MemoryRouter>,
  );
}

describe('the scan code', () => {
  it('is eight Crockford characters, read the way the server reads it', () => {
    expect(normaliseScanCode('k7m2q9xa')).toBe('K7M2Q9XA');
    expect(normaliseScanCode('K7M2Q9XI')).toBe('K7M2Q9X1');
    expect(normaliseScanCode('KLM2Q9XO')).toBe('K1M2Q9X0');
    expect(isScanCode('u-139')).toBe(false);
    expect(isScanCode('4bd1e2f0-1c2a-4d3e-9f10-abcdefabcdef')).toBe(false);
    expect(isScanCode('K7M2Q9X')).toBe(false);
  });
});

describe('Floor, phone first', () => {
  it('a typed ticket code is resolved to its unit, the station view is read by the id, and the last scan is shown large', async () => {
    mount();
    const field = await screen.findByLabelText('Scan the batch ticket');
    expect(field).toHaveAttribute('placeholder', 'Ticket code');
    expect(screen.getByTestId('floor-scan-help')).toHaveTextContent('Scan the batch ticket\'s barcode when it arrives and when it leaves');
    await userEvent.type(field, 'k7m2q9xa{enter}');
    await screen.findByTestId('station-card');
    expect(resolveBarcode).toHaveBeenCalledWith('k7m2q9xa');
    expect(getStationView).toHaveBeenCalledWith('u-139');
    const last = screen.getByTestId('last-scan');
    expect(last).toHaveAttribute('data-outcome', 'found');
    expect(last).toHaveTextContent('Batch 139');
    expect(last).toHaveTextContent('Nothing recorded yet. Tap Arrived at Cut to record it.'); // W2 (declared)
  });

  it('a camera read reaches the same handler as the typed path', async () => {
    const stop = vi.fn();
    const decoder: Decoder = {
      start: vi.fn(async (_video: HTMLVideoElement, onText: (text: string) => void) => {
        setTimeout(() => onText('K7M2Q9XA'), 0);
        return { stop };
      }),
    };
    const onScanned = vi.fn();
    Object.defineProperty(window.navigator, 'mediaDevices', { value: { getUserMedia: vi.fn() }, configurable: true });
    render(<CameraScan onScanned={onScanned} loadDecoder={() => Promise.resolve(decoder)} />);
    expect(cameraAvailable()).toBe(true);
    const open = screen.getByTestId('camera-open');
    expect(open).toHaveTextContent('Scan with the camera');
    await userEvent.click(open);
    await waitFor(() => expect(onScanned).toHaveBeenCalledWith('K7M2Q9XA'));
    expect(stop).toHaveBeenCalled();
    expect(screen.getByTestId('camera-scan')).toHaveAttribute('data-state', 'idle');
    Object.defineProperty(window.navigator, 'mediaDevices', { value: undefined, configurable: true });
  });

  it('with no camera access the button is out of the way and the typed path stands', () => {
    Object.defineProperty(window.navigator, 'mediaDevices', { value: undefined, configurable: true });
    render(<CameraScan onScanned={() => undefined} />);
    expect(screen.getByTestId('camera-unavailable')).toHaveTextContent('no camera access');
    expect(screen.getByTestId('camera-open')).toBeDisabled();
  });

  it('a refused camera says so in words and leaves the typed path', async () => {
    Object.defineProperty(window.navigator, 'mediaDevices', { value: { getUserMedia: vi.fn() }, configurable: true });
    const denied = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' });
    render(<CameraScan onScanned={() => undefined} loadDecoder={() => Promise.reject(denied)} />);
    await userEvent.click(screen.getByTestId('camera-open'));
    expect(await screen.findByTestId('camera-problem')).toHaveTextContent('The camera was refused');
    expect(screen.getByTestId('camera-scan')).toHaveAttribute('data-state', 'denied');
    Object.defineProperty(window.navigator, 'mediaDevices', { value: undefined, configurable: true });
  });

  it('station and initials survive a remount and are re-read when the page comes back', async () => {
    const first = mount();
    expect(await screen.findByText('Station: Cutter · you: D. — change')).toBeInTheDocument();
    first.unmount();
    mount();
    expect(await screen.findByText('Station: Cutter · you: D. — change')).toBeInTheDocument();
    expect(screen.queryByTestId('choose-station')).toBeNull();
    // Another tab (or a lock/unlock after a change elsewhere) rewrote the choice: the page re-reads it on return.
    window.localStorage.setItem('teaky.floor.station', 'Press 1');
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(await screen.findByText('Station: Press 1 · you: D. — change')).toBeInTheDocument();
  });

  it('the targets are at least 48 px tall', async () => {
    scanArrived.mockImplementation(() => {
      card = { ...card, steps: [step(1, 'Prepress', 'done'), step(2, 'Press', 'done'), step(3, 'Cut', 'at'), step(4, 'Pack', 'pending')], expected: step(3, 'Cut', 'at'), expected_scan: 'done' };
      return Promise.resolve({ unit_id: 'u-139', batch_number: 139, step: step(3, 'Cut', 'at'), scanned_at: 'now', scanned_by: 'D.', station: 'Cutter', next_expected: step(3, 'Cut', 'at') });
    });
    mount();
    const field = await screen.findByLabelText('Scan the batch ticket');
    await userEvent.type(field, 'u-139{enter}');
    await screen.findByTestId('station-card');
    for (const id of ['camera-open', 'scan-arrived']) {
      const px = parseInt(screen.getByTestId(id).style.minHeight, 10);
      expect(px, id).toBeGreaterThanOrEqual(48);
    }
    // 7 Dec (item 4 / D3): Done is hidden until the arrival; measured once it shows.
    await userEvent.click(screen.getByTestId('scan-arrived'));
    const done = await screen.findByTestId('scan-done');
    expect(parseInt(done.style.minHeight, 10), 'scan-done').toBeGreaterThanOrEqual(48);
    expect(parseInt(screen.getByRole('button', { name: 'Look up' }).style.minHeight, 10)).toBeGreaterThanOrEqual(48);
    expect(parseInt(field.style.minHeight, 10)).toBeGreaterThanOrEqual(48);
  });

  it('after Arrived the last scan reads the outcome at arm\'s length', async () => {
    // Guardian, 1 Dec 2026: the clock frozen at 1:31 pm local (only Date faked).
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 1, 13, 31, 0));
    try {
    scanArrived.mockResolvedValue({ unit_id: 'u-139', batch_number: 139, step: step(3, 'Cut', 'at'), scanned_at: 'now', scanned_by: 'D.', station: 'Cutter', next_expected: step(4, 'Pack', 'pending') });
    mount();
    const field = await screen.findByLabelText('Scan the batch ticket');
    await userEvent.type(field, 'u-139{enter}');
    await screen.findByTestId('station-card');
    await userEvent.click(screen.getByTestId('scan-arrived'));
    await waitFor(() => expect(screen.getByTestId('last-scan')).toHaveAttribute('data-outcome', 'arrived'));
    expect(screen.getByTestId('result-sentence')).toHaveTextContent(/^Batch 139 arrived at Cut · 1:31 pm · D\.$/);
    } finally {
      vi.useRealTimers();
    }
  });
});
