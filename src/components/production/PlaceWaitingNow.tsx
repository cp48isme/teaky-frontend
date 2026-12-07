import { useState } from 'react';
import { placeWaitingLines } from '../../api/production';
import type { PlacePoolResult } from '../../types/production';

/** M11 (usability read, 5 Dec 2026): the fill advice says positions "can be
 * filled now"; this is the button that does it — one run of the placer over
 * the shop's waiting lines, then the batches re-read. */
export function placedSentence(result: PlacePoolResult): string {
  if (!result.changed || result.lines_placed === 0) return 'Nothing new to place: every waiting line is already where it can go.';
  const lines = `${result.lines_placed} waiting line${result.lines_placed === 1 ? '' : 's'} placed`;
  const full = result.full_units ? ` · ${result.full_units} batch${result.full_units === 1 ? '' : 'es'} now full` : '';
  return `${lines}${full}.`;
}

export default function PlaceWaitingNow({ onPlaced }: { onPlaced: () => void | Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  async function place() {
    setBusy(true);
    setSaid(null);
    try {
      const result = await placeWaitingLines();
      setSaid(placedSentence(result));
      await onPlaced();
    } catch (e: unknown) {
      setSaid(e instanceof TypeError ? 'No connection. Nothing was placed; try again.' : `Not placed: ${e instanceof Error ? e.message : 'the request was refused'}`);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
      <button type="button" onClick={() => void place()} disabled={busy} data-testid="place-waiting-now" style={{ minHeight: 40, padding: '6px 14px', borderRadius: 6, border: '1px solid var(--sg-warn-line)', background: 'var(--sg-surface)', fontWeight: 600, cursor: 'pointer', font: 'inherit' }}>
        {busy ? 'Placing…' : 'Place waiting lines now'}
      </button>
      {said ? <span data-testid="place-waiting-result" style={{ fontSize: 14 }}>{said}</span> : null}
    </div>
  );
}
