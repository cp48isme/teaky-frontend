/** The floor camera's settings (3 Dec 2026 walk, R6), kept out of the
 * component so the component file exports components only. */

export type TorchSwitch = (on: boolean) => Promise<void>;

/** The camera the floor asks for (3 Dec 2026 walk, R6): the back camera at
 * a full-HD frame where the phone has one, focusing continuously. Measured on
 * the ticket's own rendered barcode (Code 128 of the scan code, 70 mm wide):
 * at 640×480 it reads only when the barcode fills about half the frame; at
 * 1920×1080 it reads at 15% of the frame, so the ticket need not be lined up
 * close to the lens. A browser that cannot give full HD gives what it has. */
export const CAMERA_CONSTRAINTS: MediaStreamConstraints = {
  video: {
    facingMode: { ideal: 'environment' },
    width: { ideal: 1920 },
    height: { ideal: 1080 },
    // focusMode is not in TypeScript's DOM types; browsers that do not know it ignore it.
    advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
  },
};

/** The ticket prints Code 128 and nothing else (job_ticket.py, ruling 14 Nov
 * 2026), so the decoder looks for Code 128 alone. */
export const TICKET_FORMATS = ['CODE_128'] as const;

/** The light on the camera track, when the browser says it has one. */
export function torchControl(video: HTMLVideoElement): TorchSwitch | undefined {
  const stream = video.srcObject;
  const track = stream instanceof MediaStream ? stream.getVideoTracks()[0] : undefined;
  if (!track || typeof track.getCapabilities !== 'function') return undefined;
  const capabilities = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
  if (!capabilities.torch) return undefined;
  return (on: boolean) => track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
}
