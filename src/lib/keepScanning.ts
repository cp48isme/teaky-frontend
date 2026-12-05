/** M5 (usability read, 5 Dec 2026): "Keep scanning" on this phone keeps the
 * camera open after a read, so one ticket is one tap fewer. Kept on this
 * device only; storage that is missing, blocked or throws reads as off. A
 * ticket read again within REPEAT_MS is the same ticket still in view, not a
 * second scan. */

export const KEEP_SCANNING_KEY = 'teaky.floor.keepScanning';
export const REPEAT_MS = 3000;

export function keepScanningOn(storage: Pick<Storage, 'getItem'> | undefined = safeStorage()): boolean {
  try {
    return storage?.getItem(KEEP_SCANNING_KEY) === 'on';
  } catch {
    return false;
  }
}

export function setKeepScanning(on: boolean, storage: Pick<Storage, 'setItem' | 'removeItem'> | undefined = safeStorage()): boolean {
  try {
    if (!storage) return false;
    if (on) storage.setItem(KEEP_SCANNING_KEY, 'on');
    else storage.removeItem(KEEP_SCANNING_KEY);
    return on;
  } catch {
    return false;
  }
}

/** Whether a read is new: a different text, or the same after REPEAT_MS. */
export function isNewRead(last: { text: string; at: number } | null, text: string, now: number): boolean {
  return !last || last.text !== text || now - last.at >= REPEAT_MS;
}

function safeStorage(): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window.localStorage : undefined;
  } catch {
    return undefined;
  }
}
