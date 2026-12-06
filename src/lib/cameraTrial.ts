/** F17 step 1 (bead 8hfm, Clayton 4 Dec 2026): "Try the new camera", a switch
 * kept on this device only. Off — the default, and the answer whenever storage
 * cannot be read — is 48.4's camera exactly as shipped (CameraScan's zxing
 * loop). On, the camera adds ONE change: zoom, native when the camera track
 * offers it, otherwise digital (a magnified centre crop of each frame is what
 * the decoder reads). Nothing changes for any other phone until Clayton
 * promotes it. */

export const NEW_CAMERA_KEY = 'teaky.floor.newCamera';

/** Whether this device has switched the new camera on. Storage that is
 * missing, blocked or throws reads as off. */
export function newCameraOn(storage: Pick<Storage, 'getItem'> | undefined = safeStorage()): boolean {
  try {
    return storage?.getItem(NEW_CAMERA_KEY) === 'on';
  } catch {
    return false;
  }
}

/** Stores the switch on this device; returns what was actually stored (false
 * when storage refuses, so the screen never claims a setting it lost). */
export function setNewCamera(on: boolean, storage: Pick<Storage, 'setItem' | 'removeItem'> | undefined = safeStorage()): boolean {
  try {
    if (!storage) return false;
    if (on) storage.setItem(NEW_CAMERA_KEY, 'on');
    else storage.removeItem(NEW_CAMERA_KEY);
    return on;
  } catch {
    return false;
  }
}

function safeStorage(): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window.localStorage : undefined;
  } catch {
    return undefined;
  }
}

/** The zoom steps offered by the +/- buttons. */
export const ZOOM_LEVELS = [1, 1.5, 2, 3, 4] as const;

export type ZoomKind = 'native' | 'digital';

export interface ZoomState {
  kind: ZoomKind;
  value: number;
  canIn: boolean;
  canOut: boolean;
}

/** One zoom control for either kind: native asks the camera track to zoom;
 * digital only changes the factor the decoder crops by (and the preview's
 * scale). */
export interface ZoomControl {
  state(): ZoomState;
  zoomIn(): Promise<ZoomState>;
  zoomOut(): Promise<ZoomState>;
  /** The factor the decoder crops each frame by: 1 for native zoom (the camera
   * already magnified the frame), the zoom value for digital. */
  digitalFactor(): number;
}

type ZoomRange = { min: number; max: number; step?: number };

/** The camera's own zoom range, when the track reports one wider than 1×. */
export function nativeZoomRange(track: MediaStreamTrack | undefined): ZoomRange | null {
  if (!track || typeof track.getCapabilities !== 'function') return null;
  const capabilities = track.getCapabilities() as MediaTrackCapabilities & { zoom?: ZoomRange };
  const zoom = capabilities.zoom;
  if (!zoom || typeof zoom.min !== 'number' || typeof zoom.max !== 'number' || !(zoom.max > zoom.min)) return null;
  return zoom;
}

/** Native zoom when the track offers it, else digital. */
export function zoomControl(track: MediaStreamTrack | undefined): ZoomControl {
  const range = nativeZoomRange(track);
  if (range && track) {
    const levels = [range.min, ...ZOOM_LEVELS.filter((z) => z > range.min && z <= range.max)];
    let index = 0;
    const state = (): ZoomState => ({ kind: 'native', value: levels[index], canIn: index < levels.length - 1, canOut: index > 0 });
    const go = async (next: number): Promise<ZoomState> => {
      const clamped = Math.max(0, Math.min(levels.length - 1, next));
      await track.applyConstraints({ advanced: [{ zoom: levels[clamped] } as MediaTrackConstraintSet] });
      index = clamped;
      return state();
    };
    return { state, zoomIn: () => go(index + 1), zoomOut: () => go(index - 1), digitalFactor: () => 1 };
  }
  let index = 0;
  const state = (): ZoomState => ({ kind: 'digital', value: ZOOM_LEVELS[index], canIn: index < ZOOM_LEVELS.length - 1, canOut: index > 0 });
  return {
    state,
    zoomIn: async () => {
      index = Math.min(ZOOM_LEVELS.length - 1, index + 1);
      return state();
    },
    zoomOut: async () => {
      index = Math.max(0, index - 1);
      return state();
    },
    digitalFactor: () => ZOOM_LEVELS[index],
  };
}

/** How Details names the zoom: "zoom: native ×2" or "zoom: digital ×1.5". */
export function zoomWords(state: ZoomState): string {
  return `zoom: ${state.kind} ×${state.value}`;
}

/** RGBA pixels → one luminance byte per pixel (the weights zxing uses). */
export function toLuma(rgba: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const luma = new Uint8ClampedArray(width * height);
  for (let i = 0, p = 0; i < luma.length; i += 1, p += 4) {
    luma[i] = (rgba[p] * 306 + rgba[p + 1] * 601 + rgba[p + 2] * 117) >> 10;
  }
  return luma;
}

/** The centre 1/factor of a luminance frame: what a digital zoom of `factor`
 * shows, and what the decoder reads. factor 1 returns the frame as it is. */
export function centreCrop(luma: Uint8ClampedArray, width: number, height: number, factor: number): { data: Uint8ClampedArray; width: number; height: number } {
  if (!(factor > 1)) return { data: luma, width, height };
  const w = Math.max(1, Math.round(width / factor));
  const h = Math.max(1, Math.round(height / factor));
  const left = Math.floor((width - w) / 2);
  const top = Math.floor((height - h) / 2);
  const data = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y += 1) data.set(luma.subarray((top + y) * width + left, (top + y) * width + left + w), y * w);
  return { data, width: w, height: h };
}
