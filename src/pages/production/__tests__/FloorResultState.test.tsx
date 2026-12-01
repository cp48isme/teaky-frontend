import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../api/client';
import FloorPage, { buzz, clockTime, noRouteSentence, refusedSentence, routeStanding } from '../FloorPage';
import CameraScan, { type Decoder } from '../../../components/production/CameraScan';
import type { StationView } from '../../../types/production';

/** Ruling A (1 Dec 2026, Clayton's phone walk of rev 48.3): the station
 * screen's result is unmistakable — green with batch, step, time and initials
 * and a buzz where the phone has one; red with the reason; a batch with no
 * route says in plain words that nothing was recorded and never reads like a
 * finished route; one intro sentence; the batch number once; a framing guide
 * over the camera. */

const step = (position: number, name: string, state: 'pending' | 'at' | 'done') => ({
  id: `s${position}`, production_unit_id: 'u-101', position, name, owner_kind: 'station' as const, owner_id: null, state, entered_at: null, left_at: null, note: null,
});
let card: StationView;
const getStationView = vi.fn(() => Promise.resolve(card));
const scanArrived = vi.fn();
const scanDone = vi.fn();
vi.mock('../../../api/production', () => ({
  getStationView: (...args: unknown[]) => getStationView(...(args as [])),
  resolveBarcode: vi.fn(),
  listStationScans: vi.fn(() => Promise.resolve([])),
  scanArrived: (...args: unknown[]) => scanArrived(...(args as [])),
  scanDone: (...args: unknown[]) => scanDone(...(args as [])),
  holdFromStation: vi.fn(),
}));

const openRoute = (): StationView => ({
  unit_id: 'u-101', batch_number: 101, stock: '120#', docket_number: null,
  steps: [step(1, 'Prepress', 'pending'), step(2, 'Press', 'pending'), step(3, 'Cut', 'pending'), step(4, 'Pack', 'pending')],
  expected: step(1, 'Prepress', 'pending'), expected_scan: 'arrived', held: false,
});

beforeEach(() => {
  window.localStorage.setItem('teaky.floor.station', 'Prepress');
  window.localStorage.setItem('teaky.floor.person', 'CP');
  card = openRoute();
  getStationView.mockClear();
  scanArrived.mockReset();
  scanDone.mockReset();
});

afterEach(() => {
  Object.defineProperty(window.navigator, 'vibrate', { value: undefined, configurable: true });
});

async function lookUp101() {
  render(
    <MemoryRouter>
      <FloorPage />
    </MemoryRouter>,
  );
  const field = await screen.findByLabelText('Scan the batch ticket');
  await userEvent.type(field, 'u-101{enter}');
  await screen.findByTestId('station-card');
}

describe('a batch with no route', () => {
  it('says in plain words that nothing was recorded, never that the route is finished', async () => {
    card = { ...openRoute(), steps: [], expected: null, expected_scan: null };
    await lookUp101();
    const result = screen.getByTestId('last-scan');
    expect(result).toHaveAttribute('data-outcome', 'found');
    expect(result).toHaveTextContent('Batch 101 has no route yet, so nothing was recorded.');
    expect(screen.queryByText(/route is finished/i)).toBeNull();
    expect(screen.queryByText(/0 steps/)).toBeNull();
    expect(screen.getByTestId('station-card-meta').textContent).not.toMatch(/steps/);
    expect(screen.queryByTestId('scan-arrived')).toBeNull();
  });

  it('routeStanding: none for no steps, finished only when every step is done', () => {
    expect(routeStanding({ steps: [] })).toBe('none');
    expect(routeStanding({ steps: [step(1, 'Pick', 'done'), step(2, 'Pack', 'done')] })).toBe('finished');
    expect(routeStanding({ steps: [step(1, 'Pick', 'done'), step(2, 'Pack', 'at')] })).toBe('open');
    expect(noRouteSentence(101)).toBe('Batch 101 has no route yet, so nothing was recorded.');
  });
});

describe('a finished route', () => {
  it('reads as finished only when there are steps and all are done', async () => {
    card = { ...openRoute(), steps: [step(1, 'Pick', 'done'), step(2, 'Pack', 'done')], expected: null, expected_scan: null };
    await lookUp101();
    expect(screen.getByTestId('last-scan')).toHaveTextContent('Batch 101 · the route is finished, nothing is expected.');
    expect(screen.getByTestId('station-finished')).toHaveTextContent('The route is finished');
    expect(screen.getByTestId('station-card-meta')).toHaveTextContent('2 steps');
  });
});

describe('the green state', () => {
  it('names batch, step, time and initials, and buzzes where the phone can', async () => {
    const vibrate = vi.fn(() => true);
    Object.defineProperty(window.navigator, 'vibrate', { value: vibrate, configurable: true });
    scanArrived.mockResolvedValue({ unit_id: 'u-101', batch_number: 101, step: step(1, 'Prepress', 'at'), scanned_at: '2026-12-01T19:31:00Z', scanned_by: 'CP', station: 'Prepress', next_expected: step(1, 'Prepress', 'at') });
    await lookUp101();
    await userEvent.click(screen.getByTestId('scan-arrived'));
    await waitFor(() => expect(screen.getByTestId('last-scan')).toHaveAttribute('data-outcome', 'arrived'));
    const sentence = screen.getByTestId('result-sentence').textContent ?? '';
    expect(sentence).toBe(`Batch 101 arrived at Prepress · ${clockTime('2026-12-01T19:31:00Z')} · CP`);
    expect(sentence).toMatch(/^Batch 101 arrived at Prepress · \d{1,2}:\d{2}( (am|pm))? · CP$/);
    expect(vibrate).toHaveBeenCalledWith(120);
  });

  it('Done names the next step', async () => {
    card = { ...openRoute(), steps: [step(1, 'Prepress', 'done'), step(2, 'Press', 'at'), step(3, 'Cut', 'pending')], expected: step(2, 'Press', 'at'), expected_scan: 'done' };
    scanDone.mockResolvedValue({ unit_id: 'u-101', batch_number: 101, step: step(2, 'Press', 'done'), scanned_at: '2026-12-01T19:31:00Z', scanned_by: 'CP', station: 'Press 1', next_expected: step(3, 'Cut', 'pending') });
    await lookUp101();
    await userEvent.click(screen.getByTestId('scan-done'));
    await waitFor(() => expect(screen.getByTestId('last-scan')).toHaveAttribute('data-outcome', 'done'));
    expect(screen.getByTestId('result-sentence')).toHaveTextContent(/^Batch 101 done with Press · .+ · CP · next Cut$/);
  });

  it('a phone without vibrate records the scan all the same', async () => {
    Object.defineProperty(window.navigator, 'vibrate', { value: undefined, configurable: true });
    scanArrived.mockResolvedValue({ unit_id: 'u-101', batch_number: 101, step: step(1, 'Prepress', 'at'), scanned_at: 'now', scanned_by: 'CP', station: 'Prepress', next_expected: step(1, 'Prepress', 'at') });
    await lookUp101();
    await userEvent.click(screen.getByTestId('scan-arrived'));
    await waitFor(() => expect(screen.getByTestId('last-scan')).toHaveAttribute('data-outcome', 'arrived'));
    expect(screen.getByTestId('result-sentence')).toHaveTextContent(/^Batch 101 arrived at Prepress · \d{1,2}:\d{2}.* · CP$/);
  });

  it('buzz never throws: no navigator, no vibrate, a vibrate that throws', () => {
    expect(() => buzz(undefined)).not.toThrow();
    expect(() => buzz({} as Navigator)).not.toThrow();
    expect(() => buzz({ vibrate: () => { throw new Error('blocked'); } } as unknown as Navigator)).not.toThrow();
  });
});

describe('the red state', () => {
  it('carries the server\'s reason, worded once', async () => {
    scanArrived.mockRejectedValue(new ApiError(409, "Refused: scanned arrived at step 1, but the expected step is 1 'Prepress' (at)."));
    await lookUp101();
    await userEvent.click(screen.getByTestId('scan-arrived'));
    const result = await screen.findByTestId('floor-refusal');
    expect(result.textContent).toBe("Refused: scanned arrived at step 1, but the expected step is 1 'Prepress' (at).");
    expect(screen.getByTestId('last-scan')).toHaveAttribute('data-outcome', 'refused');
    expect(screen.getByTestId('last-scan')).toHaveAttribute('role', 'alert');
  });

  it('a reason without its own "Refused" gets one', () => {
    expect(refusedSentence('No batch answers to "X" in this shop.')).toBe('Refused — No batch answers to "X" in this shop.');
    expect(refusedSentence('Refused: out of order.')).toBe('Refused: out of order.');
  });
});

describe('one sentence, one batch number', () => {
  it('the page carries the Guide\'s sentence only, and 101 appears once in the station', async () => {
    await lookUp101();
    expect(screen.queryByTestId('floor-sentence')).toBeNull();
    expect(screen.getAllByTestId('page-sentence')).toHaveLength(1);
    const section = screen.getByRole('region', { name: 'Station Prepress' });
    expect((within(section).getByTestId('last-scan').textContent ?? '').match(/\b101\b/g)).toHaveLength(1);
    expect((section.textContent ?? '').match(/\b101\b/g)).toHaveLength(1);
  });
});

describe('the camera', () => {
  it('draws a framing guide over the video that takes no taps', async () => {
    Object.defineProperty(window.navigator, 'mediaDevices', { value: { getUserMedia: vi.fn() }, configurable: true });
    const decoder: Decoder = { start: vi.fn(async () => ({ stop: vi.fn() })) };
    render(<CameraScan onScanned={() => undefined} loadDecoder={() => Promise.resolve(decoder)} />);
    await userEvent.click(screen.getByTestId('camera-open'));
    await waitFor(() => expect(screen.getByTestId('camera-scan')).toHaveAttribute('data-state', 'scanning'));
    const guide = screen.getByTestId('camera-guide');
    expect(guide.style.pointerEvents).toBe('none');
    expect(guide).toHaveAttribute('aria-hidden', 'true');
    expect(guide.parentElement?.contains(screen.getByTestId('camera-video'))).toBe(true);
    Object.defineProperty(window.navigator, 'mediaDevices', { value: undefined, configurable: true });
  });
});
