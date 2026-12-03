import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BarcodeFormat, BinaryBitmap, DecodeHintType, HybridBinarizer, MultiFormatReader, RGBLuminanceSource } from '@zxing/library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CameraScan, { type Decoder } from '../CameraScan';
import { CAMERA_CONSTRAINTS, TICKET_FORMATS } from '../../../lib/cameraConfig';
import { TICKET_CODE, TICKET_ROW } from './fixtures/ticketRow';

/** The scanner after the 3 Dec walk (R6), checked against the ticket's own
 * barcode: `fixtures/ticketRow.ts` is a row of job_ticket.barcode_png("7K3M9QXZ")
 * (Code 128 of the scan code) as the backend renders it. */

/** The rendered row, repeated: a Code 128 is read along one row. */
function ticketImage(rows = 40): { w: number; h: number; data: Uint8ClampedArray } {
  const w = TICKET_ROW.length;
  const data = new Uint8ClampedArray(w * rows);
  for (let y = 0; y < rows; y += 1) data.set(TICKET_ROW, y * w);
  return { w, h: rows, data };
}

function decode(formats: BarcodeFormat[]): string {
  const img = ticketImage();
  const hints = new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, formats);
  hints.set(DecodeHintType.TRY_HARDER, true);
  const reader = new MultiFormatReader();
  reader.setHints(hints);
  return reader.decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(img.data, img.w, img.h)))).getText();
}

afterEach(() => {
  Object.defineProperty(window.navigator, 'mediaDevices', { value: undefined, configurable: true });
});

describe('the scanner reads the ticket the backend prints', () => {
  it('the ticket formats are Code 128 alone, and they read the rendered ticket barcode', () => {
    expect([...TICKET_FORMATS]).toEqual(['CODE_128']);
    expect(decode(TICKET_FORMATS.map((f) => BarcodeFormat[f]))).toBe(TICKET_CODE);
  });

  it('asks for the back camera at full HD with continuous focus', () => {
    const video = CAMERA_CONSTRAINTS.video as MediaTrackConstraints;
    expect(video.facingMode).toEqual({ ideal: 'environment' });
    expect(video.width).toEqual({ ideal: 1920 });
    expect(video.height).toEqual({ ideal: 1080 });
    expect(video.advanced).toEqual([{ focusMode: 'continuous' }]);
  });
});

describe('the light', () => {
  it('is offered only when the camera has one, and switches it', async () => {
    Object.defineProperty(window.navigator, 'mediaDevices', { value: { getUserMedia: vi.fn() }, configurable: true });
    const setTorch = vi.fn(() => Promise.resolve());
    const decoder: Decoder = { start: vi.fn(async () => ({ stop: vi.fn(), setTorch })) };
    render(<CameraScan onScanned={() => undefined} loadDecoder={() => Promise.resolve(decoder)} />);
    await userEvent.click(screen.getByTestId('camera-open'));
    const light = await screen.findByTestId('camera-torch');
    expect(light).toHaveTextContent('Light on');
    await userEvent.click(light);
    await waitFor(() => expect(setTorch).toHaveBeenCalledWith(true));
    expect(screen.getByTestId('camera-torch')).toHaveTextContent('Light off');
  });

  it('is not offered when the camera has none', async () => {
    Object.defineProperty(window.navigator, 'mediaDevices', { value: { getUserMedia: vi.fn() }, configurable: true });
    const decoder: Decoder = { start: vi.fn(async () => ({ stop: vi.fn() })) };
    render(<CameraScan onScanned={() => undefined} loadDecoder={() => Promise.resolve(decoder)} />);
    await userEvent.click(screen.getByTestId('camera-open'));
    await waitFor(() => expect(screen.getByTestId('camera-scan')).toHaveAttribute('data-state', 'scanning'));
    expect(screen.queryByTestId('camera-torch')).toBeNull();
  });
});
