import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, BinaryBitmap, DecodeHintType, HybridBinarizer, RGBLuminanceSource } from '@zxing/library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CameraScan, { type Decoder } from '../CameraScan';
import { CAMERA_CONSTRAINTS, ticketHints } from '../../../lib/cameraConfig';
import { TICKET_CODE, TICKET_ROW } from './fixtures/ticketRow';

/** F16 (4 Dec 2026): the camera that read on 48.4 stopped reading on DEPLOY 1.
 * The ticket the backend renders (fixtures/ticketRow.ts: job_ticket.barcode_png,
 * Code 128) must decode through the SHIPPED path — the same hints the loader
 * builds, through BrowserMultiFormatReader.decodeBitmap (decodeWithState, as
 * the live loop calls it) — with no native BarcodeDetector. It decodes through
 * 48.4's configuration (Code 128 + QR) and DEPLOY 1's (Code 128 alone) alike:
 * the format filter and the decoder are not what broke on the phone. */

function bitmap(rows = 40): BinaryBitmap {
  const w = TICKET_ROW.length;
  const data = new Uint8ClampedArray(w * rows);
  for (let y = 0; y < rows; y += 1) data.set(TICKET_ROW, y * w);
  return new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(data, w, rows)));
}

let savedDetector: unknown;
beforeEach(() => {
  savedDetector = (globalThis as { BarcodeDetector?: unknown }).BarcodeDetector;
  delete (globalThis as { BarcodeDetector?: unknown }).BarcodeDetector;
});
afterEach(() => {
  if (savedDetector !== undefined) (globalThis as { BarcodeDetector?: unknown }).BarcodeDetector = savedDetector;
  Object.defineProperty(window.navigator, 'mediaDevices', { value: undefined, configurable: true });
});

describe('the rendered ticket decodes through the shipped path', () => {
  it('with the hints the loader ships', () => {
    expect((globalThis as { BarcodeDetector?: unknown }).BarcodeDetector).toBeUndefined();
    const reader = new BrowserMultiFormatReader(ticketHints(BarcodeFormat as unknown as Record<string, number>, DecodeHintType));
    expect(reader.decodeBitmap(bitmap()).getText()).toBe(TICKET_CODE);
  });

  it("with 48.4's hints (Code 128 + QR), which read on the phone", () => {
    const hints = new Map();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_128, BarcodeFormat.QR_CODE]);
    hints.set(DecodeHintType.TRY_HARDER, true);
    expect(new BrowserMultiFormatReader(hints).decodeBitmap(bitmap()).getText()).toBe(TICKET_CODE);
  });

  it("the camera request is 48.4's", () => {
    expect(CAMERA_CONSTRAINTS).toEqual({ video: { facingMode: { ideal: 'environment' } } });
  });
});

describe('Details (F16)', () => {
  it('hidden until tapped; then decoder, granted size, frames tried, last error', async () => {
    Object.defineProperty(window.navigator, 'mediaDevices', { value: { getUserMedia: vi.fn() }, configurable: true });
    const decoder: Decoder = {
      start: vi.fn(async () => ({ stop: vi.fn(), diagnostics: () => ({ decoder: 'zxing 0.1.5, Code 128', resolution: '640×480', frames: 12, lastError: 'NotFoundException' }) })),
    };
    render(<CameraScan onScanned={() => undefined} loadDecoder={() => Promise.resolve(decoder)} />);
    await userEvent.click(screen.getByTestId('camera-open'));
    await waitFor(() => expect(screen.getByTestId('camera-scan')).toHaveAttribute('data-state', 'scanning'));
    expect(screen.queryByTestId('camera-details')).toBeNull();
    await userEvent.click(screen.getByTestId('camera-details-toggle'));
    expect(await screen.findByTestId('camera-details')).toHaveTextContent('zxing 0.1.5, Code 128 · 640×480 · 12 frames tried · last error NotFoundException');
  });
});
