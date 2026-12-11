import { useState } from 'react';
import RequiredHint from '../ui/RequiredHint';
import { Link } from 'react-router-dom';
import { clearUnitHold } from '../../api/releaseUnits';
import { ASK_ADMIN_NEXT_STEP, RELEASE_NEXT_STEP, holdFix, holdReasonWords, holdWhat, holdWhoWhenWhere } from '../../lib/holds';
import type { OpenHold } from '../../types/production';
import { useShopTimezone } from '../../contexts/ShopTimezoneContext';

/** A held batch, in words, with the way out (floor walk 4 Dec 2026, F2/F5):
 * a "Held" badge; each hold's what, who, when and step; a line hold's fix
 * and where it is made; and for the batch's own holds either the Release
 * action (a short note, the floor's rule: three characters at least) or,
 * for someone who cannot release, who can. Never a code, never a dead end.
 * The Batches list, the batch page and Held all render this one. */

export const RELEASE_NOTE_MIN = 3;

export default function HeldNotice({
  unitId,
  name,
  holds,
  canRelease,
  onReleased,
  testId = 'held-notice',
}: {
  unitId: string;
  /** "Batch 101": what Release names. */
  name: string;
  holds: OpenHold[];
  canRelease: boolean;
  onReleased?: () => void | Promise<void>;
  testId?: string;
}) {
  const shopTimezone = useShopTimezone();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  if (!holds.length) return null;
  const own = holds.filter((h) => !h.line_item_id);
  const lines = holds.filter((h) => h.line_item_id);

  async function release() {
    if (note.trim().length < RELEASE_NOTE_MIN) return;
    setBusy(true);
    setRefusal(null);
    try {
      for (const h of own) {
        await clearUnitHold(unitId, h.hold_id, { evidence_kind: 'in_person', evidence_note: note.trim() });
      }
      setNote('');
      await onReleased?.();
    } catch (e) {
      setRefusal(e instanceof Error ? e.message : 'The release was refused.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="note"
      data-testid={testId}
      onClick={(e) => e.stopPropagation()}
      style={{ display: 'flex', flexDirection: 'column', gap: 8, borderLeft: '4px solid var(--sg-danger)', paddingLeft: 12, fontSize: 14, minWidth: 0 }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'baseline' }}>
        <span data-testid="held-badge" style={{ display: 'inline-block', padding: '1px 10px', borderRadius: 999, background: 'var(--sg-danger)', color: 'var(--sg-surface)', fontWeight: 700, letterSpacing: '.02em' }}>
          Held
        </span>
        <span style={{ fontWeight: 600 }}>{own.length ? `${name} is held` : `${lines.length === 1 ? 'A line' : `${lines.length} lines`} of ${name} ${lines.length === 1 ? 'is' : 'are'} held`}</span>
      </div>
      <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 6 }}>
        {holds.map((h) => {
          const fix = holdFix(h);
          return (
            <li key={h.hold_id} data-testid="held-reason" style={{ overflowWrap: 'anywhere' }}>
              <span style={{ fontWeight: 600 }}>{h.reason === 'person_hold' ? `“${holdWhat(h)}”` : holdWhat(h)}</span>
              {h.reason !== 'person_hold' && holdWhat(h) !== holdReasonWords(h.reason) ? <span> ({holdReasonWords(h.reason)})</span> : null}
              <span style={{ color: 'var(--sg-muted)' }}>
                {' · '}
                {holdWhoWhenWhere(h, shopTimezone)}
                {h.order_ref ? ` · order ${h.order_ref}` : ''}
              </span>
              {fix ? (
                <div data-testid="held-fix">
                  {fix.text}{' '}
                  {fix.href ? (
                    <Link to={fix.href} style={{ color: 'var(--sg-stem, #2f6f4e)', fontWeight: 500 }}>
                      Open it →
                    </Link>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {own.length ? (
        canRelease ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span data-testid="held-next-step">{RELEASE_NEXT_STEP}</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <input
                aria-label={`Release note for ${name}`}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="What was done (shows with your name)"
                style={{ flex: '1 1 200px', minWidth: 0, padding: '9px 10px', borderRadius: 6, border: '1px solid var(--sg-line-2)', font: 'inherit', minHeight: 44 }}
              />
              <button
                type="button"
                data-testid="held-release"
                onClick={() => void release()}
                disabled={busy || note.trim().length < RELEASE_NOTE_MIN}
                style={{ padding: '9px 14px', borderRadius: 6, border: '1px solid var(--sg-danger)', background: 'var(--sg-surface)', fontWeight: 600, minHeight: 44, font: 'inherit', cursor: 'pointer' }}
              >
                Release {name}
              </button>
              <RequiredHint when={!busy && note.trim().length < RELEASE_NOTE_MIN} testId="held-release-hint">Add a short note about what was done (3 characters or more).</RequiredHint>
            </div>
          </div>
        ) : (
          <span data-testid="held-next-step">{ASK_ADMIN_NEXT_STEP}</span>
        )
      ) : null}
      {refusal ? <span role="alert" style={{ color: 'var(--sg-danger)' }}>Refused: {refusal}</span> : null}
    </div>
  );
}
