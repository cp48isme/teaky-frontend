import { useEffect, useRef, useState } from 'react';
import { colors } from './ProductionLayout';

/** The phone's camera as the scanner (rev 49, 30 Nov 2026, item 6). One big
 * button opens the camera; the decoder reads the ticket's Code 128 (and a QR
 * code, should the ticket ever carry one) and hands the text to the same
 * handler the typed and keyboard-wedge paths use. The decoder is loaded only
 * when the button is pressed, so the floor bundle stays what it was. A browser
 * with no camera access says so in words and leaves the typed path. */

export type CameraState = 'idle' | 'starting' | 'scanning' | 'unavailable' | 'denied';

type Controls = { stop: () => void };

export interface Decoder {
  /** Starts decoding from the chosen camera into `video`; `onText` fires once per read. */
  start(video: HTMLVideoElement, onText: (text: string) => void): Promise<Controls>;
}

/** The decoder behind the button: zxing's browser reader, limited to the two
 * symbologies a ticket could carry. Separated so a test can hand in a fake. */
export async function loadZxingDecoder(): Promise<Decoder> {
  const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')]);
  const hints = new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_128, BarcodeFormat.QR_CODE]);
  hints.set(DecodeHintType.TRY_HARDER, true);
  const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 150 });
  return {
    async start(video, onText) {
      const controls = await reader.decodeFromConstraints({ video: { facingMode: { ideal: 'environment' } } }, video, (result) => {
        if (result) onText(result.getText());
      });
      return { stop: () => controls.stop() };
    },
  };
}

export function cameraAvailable(nav: Navigator = navigator): boolean {
  return typeof nav.mediaDevices?.getUserMedia === 'function';
}

const big: React.CSSProperties = { minHeight: 64, width: '100%', borderRadius: 12, border: 'none', background: colors.vein, color: 'var(--sg-paper)', fontSize: 20, fontWeight: 700, font: 'inherit', cursor: 'pointer', padding: '14px 18px' };
const quiet: React.CSSProperties = { minHeight: 48, borderRadius: 10, border: '1px solid var(--sg-muted-2)', background: 'transparent', color: 'var(--sg-paper)', fontSize: 16, fontWeight: 600, font: 'inherit', cursor: 'pointer', padding: '10px 16px' };

export default function CameraScan({ onScanned, disabled = false, loadDecoder = loadZxingDecoder }: { onScanned: (text: string) => void; disabled?: boolean; loadDecoder?: () => Promise<Decoder> }) {
  const [state, setState] = useState<CameraState>(() => (cameraAvailable() ? 'idle' : 'unavailable'));
  const [problem, setProblem] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<Controls | null>(null);
  const onScannedRef = useRef(onScanned);
  onScannedRef.current = onScanned;

  function stop() {
    controlsRef.current?.stop();
    controlsRef.current = null;
    setState((s) => (s === 'unavailable' ? s : 'idle'));
  }

  useEffect(() => () => controlsRef.current?.stop(), []);

  async function open() {
    setProblem(null);
    setState('starting');
    try {
      const decoder = await loadDecoder();
      const video = videoRef.current;
      if (!video) throw new Error('no video element');
      let handed = false;
      controlsRef.current = await decoder.start(video, (text) => {
        if (handed) return;
        handed = true;
        controlsRef.current?.stop();
        controlsRef.current = null;
        setState('idle');
        onScannedRef.current(text);
      });
      setState('scanning');
    } catch (e: unknown) {
      controlsRef.current = null;
      const name = e instanceof Error ? e.name : '';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        setState('denied');
        setProblem('The camera was refused. Allow it for this site in the browser, or scan with the scanner below.');
      } else if (name === 'NotFoundError' || name === 'OverconstrainedError') {
        setState('unavailable');
        setProblem('No camera on this device. Use the scanner or type the ticket code below.');
      } else {
        setState('idle');
        setProblem(`The camera could not start: ${e instanceof Error ? e.message : 'unknown'}. Use the scanner or type the ticket code below.`);
      }
    }
  }

  const scanning = state === 'scanning' || state === 'starting';
  return (
    <div data-testid="camera-scan" data-state={state} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {state === 'unavailable' && !problem ? (
        <div style={{ fontSize: 15, color: 'var(--sg-paper-muted)' }} data-testid="camera-unavailable">
          This browser has no camera access; scan with the scanner or type the ticket code below.
        </div>
      ) : null}
      {!scanning ? (
        <button type="button" data-testid="camera-open" onClick={open} disabled={disabled || state === 'unavailable'} style={{ ...big, opacity: disabled || state === 'unavailable' ? 0.5 : 1 }}>
          Scan with the camera
        </button>
      ) : null}
      <div style={{ display: scanning ? 'flex' : 'none', flexDirection: 'column', gap: 10 }}>
        <div style={{ position: 'relative', width: '100%', overflow: 'hidden', borderRadius: 12 }}>
          <video ref={videoRef} data-testid="camera-video" playsInline muted autoPlay style={{ display: 'block', width: '100%', maxHeight: '55vh', borderRadius: 12, background: '#000', objectFit: 'cover' }} />
          {/* The framing guide (ruling A, 1 Dec 2026): a wide box where the
              ticket's barcode goes, white with a dark halo so it reads on any
              feed; it takes no taps. */}
          <div
            data-testid="camera-guide"
            aria-hidden="true"
            style={{ position: 'absolute', left: '10%', right: '10%', top: '50%', height: '32%', transform: 'translateY(-50%)', border: '3px solid #fff', borderRadius: 10, boxShadow: '0 0 0 2px rgba(0,0,0,0.55), 0 0 0 9999px rgba(0,0,0,0.28)', pointerEvents: 'none' }}
          />
          <div aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: 10, textAlign: 'center', color: '#fff', fontSize: 15, fontWeight: 600, textShadow: '0 1px 3px rgba(0,0,0,0.9)', pointerEvents: 'none' }}>
            Barcode inside the box
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: 16, color: 'var(--sg-paper-line)' }} aria-live="polite">
            {state === 'starting' ? 'Starting the camera…' : 'Point at the ticket’s barcode; it reads on its own.'}
          </span>
          <button type="button" data-testid="camera-close" onClick={stop} style={{ ...quiet, marginLeft: 'auto' }}>
            Close camera
          </button>
        </div>
      </div>
      {problem ? (
        <div role="status" data-testid="camera-problem" style={{ fontSize: 15, color: 'var(--sg-paper-line)' }}>
          {problem}
        </div>
      ) : null}
    </div>
  );
}
