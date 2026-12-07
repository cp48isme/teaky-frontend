import { useEffect, useRef, useState } from 'react';
import { colors } from './ProductionLayout';
import { isNewRead, keepScanningOn, setKeepScanning } from '../../lib/keepScanning';
import { CAMERA_CONSTRAINTS, DECODER_NAME, grantedResolution, ticketHints, torchControl, type CameraDiagnostics, type TorchSwitch } from '../../lib/cameraConfig';
import { previousCameraOn, setPreviousCamera, toLuma, zoomControl, zoomWords, type ZoomControl, type ZoomState } from '../../lib/cameraTrial';

/** The phone's camera as the scanner (rev 49, 30 Nov 2026, item 6). One big
 * button opens the camera; the decoder reads the ticket's Code 128 (and a QR
 * code, should the ticket ever carry one) and hands the text to the same
 * handler the typed and keyboard-wedge paths use. The decoder is loaded only
 * when the button is pressed, so the floor bundle stays what it was. A browser
 * with no camera access says so in words and leaves the typed path. */

export type CameraState = 'idle' | 'starting' | 'scanning' | 'unavailable' | 'denied';

type Controls = {
  stop: () => void;
  /** Present only when the camera reports a light (torch) it can switch. */
  setTorch?: TorchSwitch;
  /** F16: what the decoder has done so far, for the "Details" line. */
  diagnostics?: () => CameraDiagnostics;
  /** F17 step 1: present only on the new camera. */
  zoom?: ZoomControl;
};

export interface Decoder {
  /** Starts decoding from the chosen camera into `video`; `onText` fires once per read. */
  start(video: HTMLVideoElement, onText: (text: string) => void): Promise<Controls>;
}

/** The decoder behind the button: zxing's browser reader, limited to the
 * ticket's symbology. Separated so a test can hand in a fake. */
export async function loadZxingDecoder(): Promise<Decoder> {
  const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')]);
  const reader = new BrowserMultiFormatReader(ticketHints(BarcodeFormat as unknown as Record<string, number>, DecodeHintType), { delayBetweenScanAttempts: 150 });
  return {
    async start(video, onText) {
      let frames = 0;
      let lastError: string | null = null;
      const controls = await reader.decodeFromConstraints(CAMERA_CONSTRAINTS, video, (result, error) => {
        frames += 1;
        // NotFoundException is "no barcode in this frame", the usual case; the
        // name says it all. Anything else is worth seeing.
        if (error) lastError = error.name || error.message || 'error';
        if (result) onText(result.getText());
      });
      return {
        stop: () => controls.stop(),
        setTorch: torchControl(video),
        diagnostics: () => ({ decoder: DECODER_NAME, resolution: grantedResolution(video), frames, lastError }),
      };
    },
  };
}

/** F17 step 1 (bead 8hfm): the new camera, behind "Try the new camera" in
 * Details. ONE change from the shipped camera: zoom. The request
 * (CAMERA_CONSTRAINTS), the reader and its hints are the shipped ones; each
 * frame is drawn, cropped by the digital zoom factor (1 when the camera zooms
 * natively) and decoded every 150 ms, as the shipped loop paces it. */
export async function loadNewCameraDecoder(): Promise<Decoder> {
  const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }, { decodeLuma }] = await Promise.all([import('@zxing/browser'), import('@zxing/library'), import('../../lib/cameraTrialDecode')]);
  const reader = new BrowserMultiFormatReader(ticketHints(BarcodeFormat as unknown as Record<string, number>, DecodeHintType));
  return {
    async start(video, onText) {
      const stream = await navigator.mediaDevices.getUserMedia(CAMERA_CONSTRAINTS);
      video.srcObject = stream;
      await video.play().catch(() => undefined);
      const zoom = zoomControl(stream.getVideoTracks()[0]);
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d', { willReadFrequently: true });
      let frames = 0;
      let lastError: string | null = null;
      let stopped = false;
      let timer = 0;
      const tick = () => {
        if (stopped) return;
        const width = video.videoWidth;
        const height = video.videoHeight;
        if (context && width && height) {
          canvas.width = width;
          canvas.height = height;
          context.drawImage(video, 0, 0, width, height);
          frames += 1;
          try {
            onText(decodeLuma(reader, toLuma(context.getImageData(0, 0, width, height).data, width, height), width, height, zoom.digitalFactor()));
          } catch (e: unknown) {
            lastError = e instanceof Error ? e.name || e.message || 'error' : 'error';
          }
        }
        if (!stopped) timer = window.setTimeout(tick, 150);
      };
      timer = window.setTimeout(tick, 150);
      return {
        stop: () => {
          stopped = true;
          window.clearTimeout(timer);
          stream.getTracks().forEach((track) => track.stop());
          video.srcObject = null;
        },
        setTorch: torchControl(video),
        zoom,
        diagnostics: () => ({ decoder: `${DECODER_NAME}, new camera`, resolution: grantedResolution(video), frames, lastError, zoom: zoomWords(zoom.state()) }),
      };
    },
  };
}

export function cameraAvailable(nav: Navigator = navigator): boolean {
  return typeof nav.mediaDevices?.getUserMedia === 'function';
}

/** Clayton's condition (5 Dec, kept 7 Dec 11:16): the one sentence shown when
 * the new camera could not start and the phone went back to the previous one. */
export const NEW_CAMERA_FELL_BACK = "The new camera didn't start on this phone, so the previous camera is in use.";

const big: React.CSSProperties = { minHeight: 64, width: '100%', borderRadius: 12, border: 'none', background: colors.vein, color: 'var(--sg-paper)', fontSize: 20, fontWeight: 700, font: 'inherit', cursor: 'pointer', padding: '14px 18px' };
const quiet: React.CSSProperties = { minHeight: 48, borderRadius: 10, border: '1px solid var(--sg-muted-2)', background: 'transparent', color: 'var(--sg-paper)', fontSize: 16, fontWeight: 600, font: 'inherit', cursor: 'pointer', padding: '10px 16px' };

export default function CameraScan({
  onScanned,
  disabled = false,
  loadDecoder = loadZxingDecoder,
  loadNewDecoder = loadNewCameraDecoder,
}: {
  onScanned: (text: string) => void;
  disabled?: boolean;
  loadDecoder?: () => Promise<Decoder>;
  loadNewDecoder?: () => Promise<Decoder>;
}) {
  const [state, setState] = useState<CameraState>(() => (cameraAvailable() ? 'idle' : 'unavailable'));
  const [problem, setProblem] = useState<string | null>(null);
  const [torch, setTorch] = useState<{ available: boolean; on: boolean }>({ available: false, on: false });
  const [details, setDetails] = useState<CameraDiagnostics | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  // Clayton, 7 Dec 11:16: the new camera is the default; this device may
  // choose the previous one under Details (until after cutover).
  const [previousCamera, setPreviousCameraState] = useState<boolean>(() => previousCameraOn());
  const [zoom, setZoom] = useState<ZoomState | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<Controls | null>(null);
  const onScannedRef = useRef(onScanned);
  const [keepScanning, setKeepScanningState] = useState<boolean>(() => keepScanningOn());
  const keepScanningRef = useRef(keepScanning);
  keepScanningRef.current = keepScanning;
  function toggleKeepScanning(on: boolean) {
    setKeepScanningState(setKeepScanning(on));
  }
  onScannedRef.current = onScanned;

  function stop() {
    controlsRef.current?.stop();
    controlsRef.current = null;
    setTorch({ available: false, on: false });
    setZoom(null);
    setState((s) => (s === 'unavailable' ? s : 'idle'));
  }

  useEffect(() => () => controlsRef.current?.stop(), []);

  // F16: the Details line refreshes once a second while it is open.
  useEffect(() => {
    if (!showDetails) return;
    const read = () => setDetails(controlsRef.current?.diagnostics?.() ?? null);
    read();
    const id = window.setInterval(read, 1000);
    return () => window.clearInterval(id);
  }, [showDetails, state]);

  async function open(usePrevious: boolean = previousCamera) {
    if (!usePrevious) {
      // Clayton's condition (5 Dec): if the new camera cannot start, the
      // phone goes back to today's camera and says so in one sentence. A
      // refusal of the camera itself is today's message, from today's path.
      try {
        await start(loadNewDecoder);
        return;
      } catch (e: unknown) {
        controlsRef.current?.stop();
        controlsRef.current = null;
        const name = e instanceof Error ? e.name : '';
        if (name !== 'NotAllowedError' && name !== 'SecurityError') {
          if (await openShipped()) setProblem(NEW_CAMERA_FELL_BACK);
          return;
        }
      }
    }
    await openShipped();
  }

  async function start(load: () => Promise<Decoder>) {
    setProblem(null);
    setState('starting');
    const decoder = await load();
    const video = videoRef.current;
    if (!video) throw new Error('no video element');
    let handed = false;
    controlsRef.current = await decoder.start(video, (text) => {
      if (handed) return;
      handed = true;
      controlsRef.current?.stop();
      controlsRef.current = null;
      setTorch({ available: false, on: false });
      setZoom(null);
      setState('idle');
      onScannedRef.current(text);
    });
    setTorch({ available: Boolean(controlsRef.current?.setTorch), on: false });
    setZoom(controlsRef.current?.zoom?.state() ?? null);
    setState('scanning');
  }

  /** Today's camera (48.4), unchanged; true when it started. */
  async function openShipped(): Promise<boolean> {
    setProblem(null);
    setState('starting');
    try {
      const decoder = await loadDecoder();
      const video = videoRef.current;
      if (!video) throw new Error('no video element');
      let handed = false;
      let lastRead: { text: string; at: number } | null = null;
      controlsRef.current = await decoder.start(video, (text) => {
        // M5: with "Keep scanning" on, the camera stays open; each new ticket
        // is handed on, and the same one still in view is not read twice.
        if (keepScanningRef.current) {
          const now = Date.now();
          if (!isNewRead(lastRead, text, now)) return;
          lastRead = { text, at: now };
          onScannedRef.current(text);
          return;
        }
        if (handed) return;
        handed = true;
        controlsRef.current?.stop();
        controlsRef.current = null;
        setTorch({ available: false, on: false });
        setZoom(null);
        setState('idle');
        onScannedRef.current(text);
      });
      setTorch({ available: Boolean(controlsRef.current?.setTorch), on: false });
      setZoom(controlsRef.current?.zoom?.state() ?? null);
      setState('scanning');
      return true;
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
      return false;
    }
  }

  async function toggleTorch() {
    const set = controlsRef.current?.setTorch;
    if (!set) return;
    const on = !torch.on;
    try {
      await set(on);
      setTorch({ available: true, on });
    } catch {
      // The browser said it had a light and then refused it: stop offering it.
      setTorch({ available: false, on: false });
    }
  }

  async function changeZoom(direction: 'in' | 'out') {
    const control = controlsRef.current?.zoom;
    if (!control) return;
    try {
      setZoom(await (direction === 'in' ? control.zoomIn() : control.zoomOut()));
    } catch {
      // The camera refused the zoom it offered: keep the zoom it has.
      setZoom(control.state());
    }
  }

  /** The choice, from Details: stored on this device, and the open camera
   * restarts as the chosen one. */
  function switchPreviousCamera(on: boolean) {
    const stored = setPreviousCamera(on);
    setPreviousCameraState(stored);
    if (controlsRef.current) {
      stop();
      open(stored).catch(() => undefined);
    }
  }

  const scanning = state === 'scanning' || state === 'starting';
  const digitalScale = zoom?.kind === 'digital' && zoom.value > 1 ? zoom.value : null;
  return (
    <div data-testid="camera-scan" data-state={state} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {state === 'unavailable' && !problem ? (
        <div style={{ fontSize: 15, color: 'var(--sg-paper-muted)' }} data-testid="camera-unavailable">
          This browser has no camera access; scan with the scanner or type the ticket code below.
        </div>
      ) : null}
      {!scanning ? (
        <button type="button" data-testid="camera-open" onClick={() => open().catch(() => undefined)} disabled={disabled || state === 'unavailable'} style={{ ...big, opacity: disabled || state === 'unavailable' ? 0.5 : 1 }}>
          Scan with the camera
        </button>
      ) : null}
      <div style={{ display: scanning ? 'flex' : 'none', flexDirection: 'column', gap: 10 }}>
        <div style={{ position: 'relative', width: '100%', overflow: 'hidden', borderRadius: 12 }}>
          <video
            ref={videoRef}
            data-testid="camera-video"
            playsInline
            muted
            autoPlay
            style={{ display: 'block', width: '100%', maxHeight: '55vh', borderRadius: 12, background: '#000', objectFit: 'cover', ...(digitalScale ? { transform: `scale(${digitalScale})`, transformOrigin: 'center' } : {}) }}
          />
          {/* The framing guide (ruling A, 1 Dec 2026): a wide box where the
              ticket's barcode goes, white with a dark halo so it reads on any
              feed; it takes no taps. */}
          <div
            data-testid="camera-guide"
            aria-hidden="true"
            style={{ position: 'absolute', left: '4%', right: '4%', top: '50%', height: '60%', transform: 'translateY(-50%)', border: '3px solid #fff', borderRadius: 10, boxShadow: '0 0 0 2px rgba(0,0,0,0.55), 0 0 0 9999px rgba(0,0,0,0.18)', pointerEvents: 'none' }}
          />
          <div aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: 10, textAlign: 'center', color: '#fff', fontSize: 15, fontWeight: 600, textShadow: '0 1px 3px rgba(0,0,0,0.9)', pointerEvents: 'none' }}>
            Barcode anywhere in the frame
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: 16, color: 'var(--sg-paper-line)' }} aria-live="polite">
            {state === 'starting' ? 'Starting the camera…' : 'Point at the ticket’s barcode; it reads on its own.'}
          </span>
          {torch.available ? (
            <button type="button" data-testid="camera-torch" aria-pressed={torch.on} onClick={() => toggleTorch().catch(() => undefined)} style={{ ...quiet, marginLeft: 'auto' }}>
              {torch.on ? 'Light off' : 'Light on'}
            </button>
          ) : null}
          {zoom ? (
            <span style={{ display: 'flex', gap: 6, alignItems: 'center' }} data-testid="camera-zoom" data-kind={zoom.kind}>
              <button type="button" data-testid="camera-zoom-out" aria-label="Zoom out" disabled={!zoom.canOut} onClick={() => changeZoom('out').catch(() => undefined)} style={{ ...quiet, minWidth: 48, opacity: zoom.canOut ? 1 : 0.5 }}>
                −
              </button>
              <span data-testid="camera-zoom-value" style={{ fontSize: 15, color: 'var(--sg-paper)', minWidth: 36, textAlign: 'center' }}>
                ×{zoom.value}
              </span>
              <button type="button" data-testid="camera-zoom-in" aria-label="Zoom in" disabled={!zoom.canIn} onClick={() => changeZoom('in').catch(() => undefined)} style={{ ...quiet, minWidth: 48, opacity: zoom.canIn ? 1 : 0.5 }}>
                +
              </button>
            </span>
          ) : null}
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, color: 'var(--sg-paper)' }}>
            <input type="checkbox" data-testid="camera-keep-scanning" checked={keepScanning} onChange={(e) => toggleKeepScanning(e.target.checked)} />
            Keep scanning
          </label>
          <button type="button" data-testid="camera-details-toggle" aria-expanded={showDetails} onClick={() => setShowDetails((v) => !v)} style={{ ...quiet, minHeight: 40, fontSize: 14, fontWeight: 500 }}>
            Details
          </button>
          <button type="button" data-testid="camera-close" onClick={stop} style={{ ...quiet, marginLeft: torch.available ? undefined : 'auto' }}>
            Close camera
          </button>
        </div>
      </div>
      {scanning && showDetails ? (
        <div data-testid="camera-details" style={{ fontSize: 12, color: 'var(--sg-paper-muted)', fontFamily: 'ui-monospace, Menlo, monospace' }}>
          {details
            ? `${details.decoder} · ${details.resolution ?? 'size not known yet'} · ${details.frames} frame${details.frames === 1 ? '' : 's'} tried · last error ${details.lastError ?? 'none'}${details.zoom ? ` · ${details.zoom}` : ''}`
            : 'The camera has not reported yet.'}
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8, fontFamily: 'inherit', fontSize: 14, color: 'var(--sg-paper)' }}>
            <input type="checkbox" data-testid="camera-previous-switch" checked={previousCamera} onChange={(e) => switchPreviousCamera(e.target.checked)} />
            Use the previous camera (this phone only)
          </label>
        </div>
      ) : null}
      {problem ? (
        <div role="status" data-testid="camera-problem" style={{ fontSize: 15, color: 'var(--sg-paper-line)' }}>
          {problem}
        </div>
      ) : null}
    </div>
  );
}
