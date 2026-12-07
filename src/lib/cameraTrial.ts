/** F17 (bead 8hfm). Clayton, 7 Dec 2026 11:16: the new camera (zoom, native
 * when the camera track offers it, otherwise digital) passed his test on a
 * printed ticket and is the default on every phone from Deploy 4. The
 * previous camera (48.4's zxing loop, as shipped) stays as a fallback, chosen
 * on this device only under Camera → Details, until after cutover (16 Dec),
 * then it is removed. Storage that is missing, blocked or throws reads as the
 * default: the new camera. */

/** This device chose the previous camera ("on"). Absent means the new one. */
export const PREVIOUS_CAMERA_KEY = 'teaky.floor.previousCamera';

/** F17 step 1's opt-in key (4-6 Dec). A phone that opted in stays on the new
 * camera, which is now everyone's default; the key is no longer read and is
 * removed when this device's choice is next stored. */
export const NEW_CAMERA_KEY = 'teaky.floor.newCamera';

/** Whether this device has chosen the previous camera. */
export function previousCameraOn(storage: Pick<Storage, 'getItem'> | undefined = safeStorage()): boolean {
  try {
    return storage?.getItem(PREVIOUS_CAMERA_KEY) === 'on';
  } catch {
    return false;
  }
}

/** Whether this device uses the new camera: the default, unless it chose the previous one. */
export function newCameraOn(storage: Pick<Storage, 'getItem'> | undefined = safeStorage()): boolean {
  return !previousCameraOn(storage);
}

/** Stores this device's choice; returns what is actually in force afterwards
 * (false = the new camera, when storage refuses, so the screen never claims a
 * setting it lost). */
export function setPreviousCamera(on: boolean, storage: Pick<Storage, 'setItem' | 'removeItem'> | undefined = safeStorage()): boolean {
  try {
    if (!storage) return false;
    storage.removeItem(NEW_CAMERA_KEY);
    if (on) storage.setItem(PREVIOUS_CAMERA_KEY, 'on');
    else storage.removeItem(PREVIOUS_CAMERA_KEY);
    return on;
  } catch {
    return false;
  }
}

/** F17 step 1's setter, kept for its callers: the new camera on is the previous camera off. */
export function setNewCamera(on: boolean, storage: Pick<Storage, 'setItem' | 'removeItem'> | undefined = safeStorage()): boolean {
  return !setPreviousCamera(!on, storage);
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
