import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CameraScan, { NEW_CAMERA_FELL_BACK, type Decoder } from '../CameraScan';
import { NEW_CAMERA_KEY, PREVIOUS_CAMERA_KEY, newCameraOn, previousCameraOn, setPreviousCamera, zoomControl, type ZoomControl } from '../../../lib/cameraTrial';

/** Clayton, 7 Dec 2026 11:16: fe #179's new camera is the default for every
 * phone from Deploy 4. The previous camera stays a fallback under Camera →
 * Details, "Use the previous camera (this phone only)", until after cutover
 * (16 Dec). If the new camera fails to start, the phone falls back to the
 * previous one and says so in one sentence. */

function memoryStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
    items,
  };
}

function fakeDecoder(zoom?: ZoomControl): Decoder {
  return {
    start: vi.fn(async () => ({
      stop: vi.fn(),
      zoom,
      diagnostics: () => ({ decoder: 'zxing 0.1.5, Code 128', resolution: '640×480', frames: 1, lastError: null }),
    })),
  };
}

function clearStorage() {
  try {
    window.localStorage.removeItem(PREVIOUS_CAMERA_KEY);
    window.localStorage.removeItem(NEW_CAMERA_KEY);
  } catch {
    // no storage in this environment
  }
}

beforeEach(() => {
  clearStorage();
  Object.defineProperty(window.navigator, 'mediaDevices', { value: { getUserMedia: vi.fn() }, configurable: true });
});
afterEach(() => {
  clearStorage();
  Object.defineProperty(window.navigator, 'mediaDevices', { value: undefined, configurable: true });
});

describe('the choice is per device; the new camera is the default', () => {
  it('reads the new camera when nothing is stored, when storage is missing, and when it throws', () => {
    expect(previousCameraOn(memoryStorage())).toBe(false);
    expect(newCameraOn(memoryStorage())).toBe(true);
    expect(newCameraOn(undefined)).toBe(true);
    expect(
      newCameraOn({
        getItem: () => {
          throw new Error('blocked');
        },
      }),
    ).toBe(true);
  });

  it('a phone that opted in to the new camera (4-6 Dec) stays on it', () => {
    expect(newCameraOn(memoryStorage({ [NEW_CAMERA_KEY]: 'on' }))).toBe(true);
  });

  it('stores the previous camera on this device and clears it; a storage that refuses leaves the new camera', () => {
    const storage = memoryStorage({ [NEW_CAMERA_KEY]: 'on' });
    expect(setPreviousCamera(true, storage)).toBe(true);
    expect(storage.items.get(PREVIOUS_CAMERA_KEY)).toBe('on');
    expect(storage.items.has(NEW_CAMERA_KEY)).toBe(false);
    expect(previousCameraOn(storage)).toBe(true);
    expect(setPreviousCamera(false, storage)).toBe(false);
    expect(storage.items.has(PREVIOUS_CAMERA_KEY)).toBe(false);
    const refusing = {
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => undefined,
    };
    expect(setPreviousCamera(true, refusing)).toBe(false);
  });
});

describe('the camera screen', () => {
  it('by default opens the new camera, with zoom, and Details offers the previous camera unticked', async () => {
    const shipped = fakeDecoder();
    const loadNew = vi.fn(() => Promise.resolve(fakeDecoder(zoomControl(undefined))));
    render(<CameraScan onScanned={() => undefined} loadDecoder={() => Promise.resolve(shipped)} loadNewDecoder={loadNew} />);
    await userEvent.click(screen.getByTestId('camera-open'));
    expect(await screen.findByTestId('camera-zoom')).toHaveAttribute('data-kind', 'digital');
    expect(loadNew).toHaveBeenCalledTimes(1);
    expect(shipped.start).not.toHaveBeenCalled();
    expect(screen.queryByTestId('camera-problem')).toBeNull();
    await userEvent.click(screen.getByTestId('camera-details-toggle'));
    const choice = screen.getByTestId('camera-previous-switch');
    expect(choice).not.toBeChecked();
    expect(choice.closest('label')).toHaveTextContent('Use the previous camera (this phone only)');
  });

  it('choosing the previous camera stores it on this phone, reopens as the previous camera, and holds on the next visit', async () => {
    const shipped = fakeDecoder();
    const loadNew = vi.fn(() => Promise.resolve(fakeDecoder(zoomControl(undefined))));
    const first = render(<CameraScan onScanned={() => undefined} loadDecoder={() => Promise.resolve(shipped)} loadNewDecoder={loadNew} />);
    await userEvent.click(screen.getByTestId('camera-open'));
    await screen.findByTestId('camera-zoom');
    await userEvent.click(screen.getByTestId('camera-details-toggle'));
    await userEvent.click(screen.getByTestId('camera-previous-switch'));
    await waitFor(() => expect(shipped.start).toHaveBeenCalledTimes(1));
    expect(window.localStorage.getItem(PREVIOUS_CAMERA_KEY)).toBe('on');
    expect(screen.queryByTestId('camera-zoom')).toBeNull();
    expect(screen.getByTestId('camera-previous-switch')).toBeChecked();
    first.unmount();

    const shippedAgain = fakeDecoder();
    const loadNewAgain = vi.fn(() => Promise.resolve(fakeDecoder(zoomControl(undefined))));
    render(<CameraScan onScanned={() => undefined} loadDecoder={() => Promise.resolve(shippedAgain)} loadNewDecoder={loadNewAgain} />);
    await userEvent.click(screen.getByTestId('camera-open'));
    await waitFor(() => expect(shippedAgain.start).toHaveBeenCalledTimes(1));
    expect(loadNewAgain).not.toHaveBeenCalled();
  });

  it('the new camera fails to start: the previous camera opens and one sentence says so, no raw error', async () => {
    const shipped = fakeDecoder();
    const broken: Decoder = { start: vi.fn(() => Promise.reject(new Error('zxing exploded: canvas 0x0'))) };
    render(<CameraScan onScanned={() => undefined} loadDecoder={() => Promise.resolve(shipped)} loadNewDecoder={() => Promise.resolve(broken)} />);
    await userEvent.click(screen.getByTestId('camera-open'));
    await waitFor(() => expect(screen.getByTestId('camera-scan')).toHaveAttribute('data-state', 'scanning'));
    expect(shipped.start).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('camera-problem')).toHaveTextContent(
      "The new camera didn't start on this phone, so the previous camera is in use.",
    );
    expect(NEW_CAMERA_FELL_BACK).toBe("The new camera didn't start on this phone, so the previous camera is in use.");
    expect(screen.queryByText(/exploded/)).toBeNull();
    expect(screen.queryByTestId('camera-zoom')).toBeNull();
  });

  it("the new camera's loader fails: the previous camera opens with the same sentence", async () => {
    const shipped = fakeDecoder();
    render(<CameraScan onScanned={() => undefined} loadDecoder={() => Promise.resolve(shipped)} loadNewDecoder={() => Promise.reject(new Error('chunk load failed'))} />);
    await userEvent.click(screen.getByTestId('camera-open'));
    await waitFor(() => expect(screen.getByTestId('camera-scan')).toHaveAttribute('data-state', 'scanning'));
    expect(screen.getByTestId('camera-problem')).toHaveTextContent(NEW_CAMERA_FELL_BACK);
    expect(screen.queryByText(/chunk load failed/)).toBeNull();
  });
});
