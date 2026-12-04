/** The floor's feedback helpers (3 Dec 2026 walk: R1, R4, R7), kept out of
 * the page so the page file exports components only. */

/** The Undo window, seconds (Clayton's word, 4 Dec 2026 16:42: 20, was 10). Matches
 * the server's SCAN_UNDO_SECONDS; each scan result also carries the server's
 * own `undo_seconds`, which the countdown uses when present. Same person, same
 * station, the batch's last scan (backend #363). */
export const UNDO_SECONDS = 20;

/** "Batch 101 is held: <why>" for every open hold on the batch itself. */
export function heldSentence(batchNumber: number, holds: { why: string; opened_by: string | null }[]): string {
  const why = holds.map((h) => `${h.why}${h.opened_by ? ` (${h.opened_by})` : ''}`).join('; ');
  return `Batch ${batchNumber} is held: ${why || 'no reason given'} — release it first.`;
}

/** A brief full-screen colour on every recorded or refused action (3 Dec 2026,
 * R7): the phone's feedback where it has no buzz (iPhone Safari has no
 * navigator.vibrate). Off under prefers-reduced-motion. */
export function wantsFlash(win: Pick<Window, 'matchMedia'> | undefined = typeof window === 'undefined' ? undefined : window): boolean {
  try {
    return !(win && typeof win.matchMedia === 'function' && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return true;
  }
}
