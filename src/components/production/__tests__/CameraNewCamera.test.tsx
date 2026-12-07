import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CameraScan, { NEW_CAMERA_FELL_BACK, type Decoder } from '../CameraScan';
import { ticketHints } from '../../../lib/cameraConfig';
import { NEW_CAMERA_KEY, PREVIOUS_CAMERA_KEY, centreCrop, newCameraOn, setNewCamera, toLuma, zoomControl, type ZoomControl } from '../../../lib/cameraTrial';
import { decodeLuma } from '../../../lib/cameraTrialDecode';
import { TICKET_CODE, TICKET_ROW } from './fixtures/ticketRow';

/** F17 step 1 (bead 8hfm, Clayton 4 Dec 2026): "Try the new camera", a switch
 * on this device only, default off = 48.4's camera; behind it, zoom (native
 * when the track offers it, else digital). The rendered ticket
 * (fixtures/ticketRow.ts: job_ticket.barcode_png("7K3M9QXZ"), Code 128) must
 * decode through the new camera's frame path with no native BarcodeDetector,
 * at native zoom (the full frame) and at digital zoom (a centre crop); the
 * switch-off path is the shipped loader, which CameraRegression.test.tsx
 * holds to the same ticket. */

function shippedReader(): BrowserMultiFormatReader {
  return new BrowserMultiFormatReader(ticketHints(BarcodeFormat as unknown as Record<string, number>, DecodeHintType));
}

/** The rendered ticket as a camera frame: RGBA, the ticket's rows centred on
 * white `pad` times the ticket's own size (pad 1 = the ticket fills it). */
function ticketFrame(pad: number, rows = 40): { rgba: Uint8ClampedArray; width: number; height: number } {
  const w = TICKET_ROW.length;
  const width = w * pad;
  const height = rows * pad;
  const left = Math.floor((width - w) / 2);
  const top = Math.floor((height - rows) / 2);
  const rgba = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const p = ((top + y) * width + left + x) * 4;
      rgba[p] = rgba[p + 1] = rgba[p + 2] = TICKET_ROW[x];
    }
  }
  return { rgba, width, height };
}

function memoryStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
    items,
  };
}

let savedDetector: unknown;
beforeEach(() => {
  savedDetector = (globalThis as { BarcodeDetector?: unknown }).BarcodeDetector;
  delete (globalThis as { BarcodeDetector?: unknown }).BarcodeDetector;
});
afterEach(() => {
  if (savedDetector !== undefined) (globalThis as { BarcodeDetector?: unknown }).BarcodeDetector = savedDetector;
  Object.defineProperty(window.navigator, 'mediaDevices', { value: undefined, configurable: true });
  try {
    window.localStorage.removeItem(NEW_CAMERA_KEY);
    window.localStorage.removeItem(PREVIOUS_CAMERA_KEY);
  } catch {
    // no storage in this environment
  }
});

describe('the switch is per device and the new camera is the default (Clayton, 7 Dec 11:16)', () => {
  it('reads the new camera when nothing is stored, when storage is missing, and when it throws', () => {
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

  it('stores on and off on this device; a storage that refuses reports off', () => {
    const storage = memoryStorage();
    expect(setNewCamera(true, storage)).toBe(true);
    expect(newCameraOn(storage)).toBe(true);
    expect(setNewCamera(false, storage)).toBe(false);
    expect(storage.items.has(NEW_CAMERA_KEY)).toBe(false);
    const refusing = {
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => undefined,
    };
    // A storage that refuses keeps the default, the new camera: the previous
    // camera could not be stored, and the screen never claims a setting it lost.
    expect(setNewCamera(true, refusing)).toBe(true);
    expect(setNewCamera(false, refusing)).toBe(true);
  });
});

describe('the rendered ticket decodes through the new camera (no BarcodeDetector)', () => {
  it('native zoom: the camera magnifies, the decoder reads the whole frame (factor 1)', () => {
    expect((globalThis as { BarcodeDetector?: unknown }).BarcodeDetector).toBeUndefined();
    const frame = ticketFrame(1);
    expect(decodeLuma(shippedReader(), toLuma(frame.rgba, frame.width, frame.height), frame.width, frame.height, 1)).toBe(TICKET_CODE);
  });

  it('digital zoom ×2: the decoder reads the centre half, which is the ticket', () => {
    const frame = ticketFrame(2);
    const luma = toLuma(frame.rgba, frame.width, frame.height);
    const crop = centreCrop(luma, frame.width, frame.height, 2);
    expect([crop.width, crop.height]).toEqual([TICKET_ROW.length, 40]);
    expect(decodeLuma(shippedReader(), luma, frame.width, frame.height, 2)).toBe(TICKET_CODE);
  });

  it('digital zoom ×1 (the starting level) reads the same ticket in a larger frame', () => {
    const frame = ticketFrame(2);
    expect(decodeLuma(shippedReader(), toLuma(frame.rgba, frame.width, frame.height), frame.width, frame.height, 1)).toBe(TICKET_CODE);
  });
});

describe('zoom: native where the camera offers it, else digital', () => {
  it('a track with a zoom range zooms natively, and the decoder does not crop', async () => {
    const applyConstraints = vi.fn(() => Promise.resolve());
    const track = { getCapabilities: () => ({ zoom: { min: 1, max: 3, step: 0.1 } }), applyConstraints } as unknown as MediaStreamTrack;
    const zoom = zoomControl(track);
    expect(zoom.state()).toEqual({ kind: 'native', value: 1, canIn: true, canOut: false });
    expect(await zoom.zoomIn()).toEqual({ kind: 'native', value: 1.5, canIn: true, canOut: true });
    expect(applyConstraints).toHaveBeenCalledWith({ advanced: [{ zoom: 1.5 }] });
    await zoom.zoomIn();
    expect((await zoom.zoomIn()).value).toBe(3);
    expect(zoom.state().canIn).toBe(false);
    expect(zoom.digitalFactor()).toBe(1);
  });

  it('a track with no zoom (or a range of one value) zooms digitally, and the decoder crops by the factor', async () => {
    for (const track of [{ getCapabilities: () => ({}) }, { getCapabilities: () => ({ zoom: { min: 1, max: 1 } }) }, undefined]) {
      const zoom = zoomControl(track as unknown as MediaStreamTrack | undefined);
      expect(zoom.state().kind).toBe('digital');
      expect(zoom.digitalFactor()).toBe(1);
      await zoom.zoomIn();
      expect(zoom.digitalFactor()).toBe(1.5);
      await zoom.zoomIn();
      expect(zoom.digitalFactor()).toBe(2);
      await zoom.zoomOut();
      expect(zoom.digitalFactor()).toBe(1.5);
    }
  });
});

function fakeDecoder(zoom?: ZoomControl): Decoder {
  return {
    start: vi.fn(async () => ({
      stop: vi.fn(),
      zoom,
      diagnostics: () => ({ decoder: 'zxing 0.1.5, Code 128, new camera', resolution: '640×480', frames: 3, lastError: null, zoom: zoom ? `zoom: ${zoom.state().kind} ×${zoom.state().value}` : undefined }),
    })),
  };
}

describe('the camera screen', () => {
  beforeEach(() => {
    Object.defineProperty(window.navigator, 'mediaDevices', { value: { getUserMedia: vi.fn() }, configurable: true });
  });

  it('the previous camera chosen on this phone: opens the shipped camera, no zoom buttons, the choice ticked', async () => {
    window.localStorage.setItem(PREVIOUS_CAMERA_KEY, 'on');
    const shipped = fakeDecoder();
    const loadNew = vi.fn(() => Promise.resolve(fakeDecoder(zoomControl(undefined))));
    render(<CameraScan onScanned={() => undefined} loadDecoder={() => Promise.resolve(shipped)} loadNewDecoder={loadNew} />);
    await userEvent.click(screen.getByTestId('camera-open'));
    await waitFor(() => expect(screen.getByTestId('camera-scan')).toHaveAttribute('data-state', 'scanning'));
    expect(shipped.start).toHaveBeenCalledTimes(1);
    expect(loadNew).not.toHaveBeenCalled();
    expect(screen.queryByTestId('camera-zoom')).toBeNull();
    await userEvent.click(screen.getByTestId('camera-details-toggle'));
    expect(screen.getByTestId('camera-previous-switch')).toBeChecked();
    expect(screen.getByTestId('camera-video').style.transform).toBe('');
  });

  it('unticking the previous camera stores it on this device and reopens as the new camera, with zoom', async () => {
    window.localStorage.setItem(PREVIOUS_CAMERA_KEY, 'on');
    const shipped = fakeDecoder();
    const fresh = fakeDecoder(zoomControl(undefined));
    const loadNew = vi.fn(() => Promise.resolve(fresh));
    render(<CameraScan onScanned={() => undefined} loadDecoder={() => Promise.resolve(shipped)} loadNewDecoder={loadNew} />);
    await userEvent.click(screen.getByTestId('camera-open'));
    await userEvent.click(await screen.findByTestId('camera-details-toggle'));
    await userEvent.click(screen.getByTestId('camera-previous-switch'));
    await waitFor(() => expect(loadNew).toHaveBeenCalledTimes(1));
    expect(window.localStorage.getItem(PREVIOUS_CAMERA_KEY)).toBeNull();
    expect(await screen.findByTestId('camera-zoom')).toHaveAttribute('data-kind', 'digital');
    expect(screen.getByTestId('camera-previous-switch')).not.toBeChecked();
  });

  it('switch on, the new camera fails to start: today\'s camera opens and one sentence says so, no raw error', async () => {
    window.localStorage.setItem(NEW_CAMERA_KEY, 'on');
    const shipped = fakeDecoder();
    const broken: Decoder = { start: vi.fn(() => Promise.reject(new Error('zxing exploded: canvas 0x0'))) };
    const loadNew = vi.fn(() => Promise.resolve(broken));
    render(<CameraScan onScanned={() => undefined} loadDecoder={() => Promise.resolve(shipped)} loadNewDecoder={loadNew} />);
    await userEvent.click(screen.getByTestId('camera-open'));
    await waitFor(() => expect(screen.getByTestId('camera-scan')).toHaveAttribute('data-state', 'scanning'));
    expect(loadNew).toHaveBeenCalledTimes(1);
    expect(shipped.start).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('camera-problem')).toHaveTextContent(NEW_CAMERA_FELL_BACK);
    expect(NEW_CAMERA_FELL_BACK).toBe("The new camera didn't start on this phone, so the previous camera is in use.");
    expect(screen.queryByText(/exploded/)).toBeNull();
    expect(screen.queryByTestId('camera-zoom')).toBeNull();
  });

  it('switch on, the new camera\'s loader itself fails: today\'s camera opens with the same sentence', async () => {
    window.localStorage.setItem(NEW_CAMERA_KEY, 'on');
    const shipped = fakeDecoder();
    render(<CameraScan onScanned={() => undefined} loadDecoder={() => Promise.resolve(shipped)} loadNewDecoder={() => Promise.reject(new Error('chunk load failed'))} />);
    await userEvent.click(screen.getByTestId('camera-open'));
    await waitFor(() => expect(screen.getByTestId('camera-scan')).toHaveAttribute('data-state', 'scanning'));
    expect(screen.getByTestId('camera-problem')).toHaveTextContent(NEW_CAMERA_FELL_BACK);
    expect(screen.queryByText(/chunk load failed/)).toBeNull();
  });

  it('switch on, the camera is refused: today\'s refusal message, never the fall-back sentence', async () => {
    window.localStorage.setItem(NEW_CAMERA_KEY, 'on');
    const refused = Object.assign(new Error('denied'), { name: 'NotAllowedError' });
    const shipped: Decoder = { start: vi.fn(() => Promise.reject(refused)) };
    const broken: Decoder = { start: vi.fn(() => Promise.reject(refused)) };
    render(<CameraScan onScanned={() => undefined} loadDecoder={() => Promise.resolve(shipped)} loadNewDecoder={() => Promise.resolve(broken)} />);
    await userEvent.click(screen.getByTestId('camera-open'));
    await waitFor(() => expect(screen.getByTestId('camera-scan')).toHaveAttribute('data-state', 'denied'));
    expect(screen.getByTestId('camera-problem')).toHaveTextContent('The camera was refused.');
    expect(screen.queryByText(NEW_CAMERA_FELL_BACK)).toBeNull();
  });

  it('switch on: digital zoom + and − change the factor, the preview scales, and Details names it', async () => {
    window.localStorage.setItem(NEW_CAMERA_KEY, 'on');
    const zoom = zoomControl(undefined);
    const shipped = fakeDecoder();
    render(<CameraScan onScanned={() => undefined} loadDecoder={() => Promise.resolve(shipped)} loadNewDecoder={() => Promise.resolve(fakeDecoder(zoom))} />);
    await userEvent.click(screen.getByTestId('camera-open'));
    expect(await screen.findByTestId('camera-zoom-value')).toHaveTextContent('×1');
    expect(shipped.start).not.toHaveBeenCalled();
    expect(screen.getByTestId('camera-zoom-out')).toBeDisabled();
    await userEvent.click(screen.getByTestId('camera-zoom-in'));
    await userEvent.click(screen.getByTestId('camera-zoom-in'));
    expect(screen.getByTestId('camera-zoom-value')).toHaveTextContent('×2');
    expect(zoom.digitalFactor()).toBe(2);
    expect(screen.getByTestId('camera-video').style.transform).toBe('scale(2)');
    await userEvent.click(screen.getByTestId('camera-details-toggle'));
    expect(await screen.findByTestId('camera-details')).toHaveTextContent('zoom: digital ×2');
    await userEvent.click(screen.getByTestId('camera-zoom-out'));
    expect(screen.getByTestId('camera-zoom-value')).toHaveTextContent('×1.5');
  });

  it('switch on with a native zoom: the buttons drive the camera, the preview is not scaled', async () => {
    window.localStorage.setItem(NEW_CAMERA_KEY, 'on');
    const applyConstraints = vi.fn(() => Promise.resolve());
    const zoom = zoomControl({ getCapabilities: () => ({ zoom: { min: 1, max: 5 } }), applyConstraints } as unknown as MediaStreamTrack);
    render(<CameraScan onScanned={() => undefined} loadDecoder={() => Promise.resolve(fakeDecoder())} loadNewDecoder={() => Promise.resolve(fakeDecoder(zoom))} />);
    await userEvent.click(screen.getByTestId('camera-open'));
    expect(await screen.findByTestId('camera-zoom')).toHaveAttribute('data-kind', 'native');
    await userEvent.click(screen.getByTestId('camera-zoom-in'));
    await waitFor(() => expect(applyConstraints).toHaveBeenCalledWith({ advanced: [{ zoom: 1.5 }] }));
    expect(screen.getByTestId('camera-video').style.transform).toBe('');
  });
});
