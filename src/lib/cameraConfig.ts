/** The floor camera's settings (3 Dec 2026 walk, R6), kept out of the
 * component so the component file exports components only. */

export type TorchSwitch = (on: boolean) => Promise<void>;

/** The camera the floor asks for: the back camera, nothing more (F16, 4 Dec
 * 2026). This is 48.4's request (frontend b2cd72b8), which read a ticket on
 * Clayton's iPhone. DEPLOY 1 (fc324fe8, fe #169) also asked for an ideal
 * 1920×1080 frame and `advanced: [{ focusMode: 'continuous' }]`, and the
 * same iPhone then never read a clear, centred ticket. The decoder is the same
 * in both (zxing 0.1.5 / 0.21.3, the same hints but QR), and the ticket's
 * Code 128 decodes through both configurations in the tests, so the request is
 * what changed on the phone. Do not raise it again without a phone walk. */
export const CAMERA_CONSTRAINTS: MediaStreamConstraints = {
  video: { facingMode: { ideal: 'environment' } },
};

/** The ticket prints Code 128 and nothing else (job_ticket.py, ruling 14 Nov
 * 2026), so the decoder looks for Code 128 alone. */
export const TICKET_FORMATS = ['CODE_128'] as const;

/** The decoder's hints, shared by the shipped loader and its regression test:
 * the ticket's format, and TRY_HARDER (every row of the frame, both ways up).
 * The enums are passed in because @zxing/library loads only when the camera
 * opens. */
export function ticketHints<F, H>(BarcodeFormat: Record<string, F>, DecodeHintType: { POSSIBLE_FORMATS: H; TRY_HARDER: H }): Map<H, unknown> {
  const hints = new Map<H, unknown>();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, TICKET_FORMATS.map((f) => BarcodeFormat[f]));
  hints.set(DecodeHintType.TRY_HARDER, true);
  return hints;
}

/** The decoder as the Details line names it. */
export const DECODER_NAME = 'zxing 0.1.5, Code 128';

/** What the camera's "Details" shows (F16): which decoder, the frame size the
 * browser granted, how many frames it tried, and the last error it met. */
export interface CameraDiagnostics {
  decoder: string;
  resolution: string | null;
  frames: number;
  lastError: string | null;
  /** F17 step 1: present only on the new camera ("zoom: digital ×2"). */
  zoom?: string;
}

/** The frame size the browser actually granted, "1920×1080": the track's
 * settings, else the video's own size; null before either is known. */
export function grantedResolution(video: HTMLVideoElement): string | null {
  const stream = video.srcObject;
  const track = typeof MediaStream !== 'undefined' && stream instanceof MediaStream ? stream.getVideoTracks()[0] : undefined;
  const settings = track && typeof track.getSettings === 'function' ? track.getSettings() : undefined;
  const width = settings?.width || video.videoWidth;
  const height = settings?.height || video.videoHeight;
  return width && height ? `${width}×${height}` : null;
}

/** The light on the camera track, when the browser says it has one. */
export function torchControl(video: HTMLVideoElement): TorchSwitch | undefined {
  const stream = video.srcObject;
  const track = stream instanceof MediaStream ? stream.getVideoTracks()[0] : undefined;
  if (!track || typeof track.getCapabilities !== 'function') return undefined;
  const capabilities = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
  if (!capabilities.torch) return undefined;
  return (on: boolean) => track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
}
