import { useState } from 'react';
import { returnLineToPool } from '../../api/production';
import { isShadowReader } from '../../lib/roles';
import type { NotePlacedLine, ReturnToPoolResult } from '../../types/production';
import ActionResult from './ActionResult';
import { holdReasonWords } from '../../lib/holds';

/** The server's own minimum for the return reason (ReturnToPoolRequest). */
export const RETURN_REASON_MIN = 3;

/** The return's answer in words: the server's own facts (which order, which
 * batch, which holds reopened, which lines left with it), never a rule of the
 * client's. Fable on #430 (d): the hold named is the one the server says it
 * opened (`holds_opened`), not "its art or ship-to" for both. */
export function returnedText(result: ReturnToPoolResult): string {
  const others = (result.lines_returned ?? []).length - 1;
  const mates = others > 0 ? ` ${others} more line${others === 1 ? '' : 's'} of its order went back with it.` : '';
  const holds = (result.holds_opened ?? []).map((reason) => {
    const words = holdReasonWords(reason);
    return words.charAt(0).toLowerCase() + words.slice(1);
  });
  const held = holds.length ? `held again: ${holds.join('; ')}.` : 'held again for what its note had cleared.';
  // Fable, 8 Dec 2026 (tier 2): the server says when the return left the batch empty and closed it.
  const closed = result.batch_closed ? ` Batch ${result.batch_number} is now empty and was closed.` : '';
  return `${result.order_number}'s line is back in the pool from batch ${result.batch_number}, ${held}${mates}${closed}`;
}

/** Fable on #430 (a) and item 1: what the return takes with it, said before
 * the click, from the server's row: the order's other lines on the batch (an
 * order is placed whole), whether the batch empties, and how many other
 * orders on it have a line waiting in the pool (the placer places those
 * again, whole, when the return runs). Empty when the row says nothing (an
 * older backend). */
export function goesWithItText(row: NotePlacedLine, batchNumber?: number | null): string {
  const others = row.other_order_lines_on_batch ?? 0;
  const parts: string[] = [];
  if (others > 0) parts.push(`${others} more line${others === 1 ? '' : 's'} of this order go${others === 1 ? 'es' : ''} back with it.`);
  // Fable, 8 Dec 2026 (tier 2): a batch the return empties is closed (retired),
  // unless the placer's run puts a line waiting in the pool on it (it then stays open).
  if (row.return_empties_batch)
    parts.push(
      batchNumber != null
        ? `This empties batch ${batchNumber}; it is closed unless a line waiting in the pool is placed on it.`
        : 'This empties the batch; it is closed unless a line waiting in the pool is placed on it.',
    );
  const waiting = row.other_orders_waiting_in_pool ?? 0;
  if (waiting > 0) parts.push(`Lines of ${waiting} other order${waiting === 1 ? '' : 's'} are waiting to be placed and may move when the placer runs.`);
  return parts.join(' ');
}

/** W12 (Clayton, 7 Dec 2026; Fable on #426 and #430): a line placed on a batch
 * because a person cleared its art or ship-to hold with a note says so where
 * the floor reads it — the batch page, the station card, push-out's confirm.
 * The sentence is the server's, verbatim. Renders nothing when the backend
 * sends none (or predates #430).
 *
 * Item 4 (a) (Clayton, 8 Dec 2026): "Return to the pool…" with a reason, on a
 * row the server offers it for (`return_to_pool_offered`), on a screen that
 * passes `unitId` and `onReturned`, and never for a read-only sign-in. */
export default function NotePlacedLines({
  rows,
  tone = 'light',
  unitId,
  batchNumber,
  readOnly = isShadowReader(),
  onReturned,
}: {
  rows?: NotePlacedLine[] | null;
  tone?: 'light' | 'dark';
  unitId?: string;
  batchNumber?: number | null;
  readOnly?: boolean;
  onReturned?: () => Promise<unknown> | void;
}) {
  const [openFor, setOpenFor] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ kind: 'done' | 'refused'; text: string } | null>(null);
  if (!rows?.length && !result) return null;
  const reasonOk = reason.trim().length >= RETURN_REASON_MIN;
  const canOffer = !readOnly && Boolean(unitId) && Boolean(onReturned);

  async function returnLine(lineItemId: string) {
    if (!unitId) return;
    setBusy(true);
    setResult(null);
    try {
      const done = await returnLineToPool(unitId, lineItemId, reason.trim());
      setResult({ kind: 'done', text: returnedText(done) });
      setOpenFor(null);
      setReason('');
      await onReturned?.();
    } catch (e) {
      setResult({ kind: 'refused', text: e instanceof Error ? e.message : 'Refused.' });
    } finally {
      setBusy(false);
    }
  }

  const button = { padding: '4px 10px', border: '1px solid var(--sg-line-2)', borderRadius: 6, background: 'var(--sg-surface)', font: 'inherit', fontSize: 13, cursor: 'pointer' } as const;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {rows?.length ? (
        <ul
          data-testid="note-placed"
          role="note"
          style={{
            listStyle: 'none',
            margin: 0,
            padding: '0 0 0 10px',
            borderLeft: '3px solid var(--sg-warn)',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            fontSize: 14,
            color: tone === 'dark' ? 'var(--sg-paper)' : 'inherit',
          }}
        >
          {rows.map((row) => {
            const key = `${row.line_item_id}-${row.reason}`;
            const offered = canOffer && row.return_to_pool_offered === true;
            const formOpen = offered && openFor === key;
            const goesWithIt = formOpen ? goesWithItText(row, batchNumber) : '';
            return (
              <li key={key} data-testid="note-placed-row" data-no-art={row.no_art_file ? 'true' : 'false'}>
                {row.sentence}
                {offered && !formOpen ? (
                  <>
                    {' '}
                    <button type="button" onClick={() => setOpenFor(key)} data-testid="return-to-pool-open" style={button}>
                      Return to the pool…
                    </button>
                  </>
                ) : null}
                {formOpen ? (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginTop: 6 }} data-testid="return-to-pool-form">
                    <input
                      aria-label="Reason for returning the line to the pool"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Why it comes off the batch (shows with your name)"
                      data-testid="return-to-pool-reason"
                      style={{ flex: '1 1 260px', padding: '6px 10px', border: '1px solid var(--sg-line-2)', borderRadius: 6, font: 'inherit' }}
                    />
                    <button type="button" onClick={() => void returnLine(row.line_item_id)} disabled={busy || !reasonOk} data-testid="return-to-pool-confirm" style={button}>
                      Return {row.order_number}'s line to the pool
                    </button>
                    <button type="button" onClick={() => setOpenFor(null)} data-testid="return-to-pool-cancel" style={{ ...button, border: 'none', background: 'none' }}>
                      Cancel
                    </button>
                    {goesWithIt ? (
                      <span style={{ flexBasis: '100%', fontWeight: 600 }} data-testid="return-to-pool-goes-with-it">
                        {goesWithIt}
                      </span>
                    ) : null}
                    {!reasonOk ? (
                      <span style={{ flexBasis: '100%', color: 'var(--sg-muted)' }} data-testid="return-to-pool-reason-hint">
                        Add a reason ({RETURN_REASON_MIN} characters or more).
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {result ? (
        <ActionResult kind={result.kind} testId="return-to-pool-result">
          {result.text}
        </ActionResult>
      ) : null}
    </div>
  );
}
