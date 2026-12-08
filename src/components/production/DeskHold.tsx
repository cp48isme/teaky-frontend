import { useState } from 'react';
import { getStationView, holdFromStation } from '../../api/production';
import { loadCurrentUser } from '../../lib/currentUser';
import type { StationHoldResult } from '../../types/production';

/** Fix 4 (Clayton's word, 6 Dec 2026): when the signed-in person's name
 * cannot be read, nothing is held. */
export const NAME_UNREAD = 'Your name could not be read, so nothing was held. Sign in again, then try once more.';

/** A second press on a batch already held by a person (Fable, 8 Dec 2026):
 * the answer is the first hold, so the sentence names it and says where this
 * press's note went. The step is dropped when the answer carries none. */
export function alreadyHeldSentence(batch: string, result: Pick<StationHoldResult, 'step' | 'opened_by'>): string {
  return `${batch} was already held${result.step ? ` at ${result.step.name}` : ''} by ${result.opened_by}; your note is kept in Last scans.`;
}

/** The signed-in person as Held names them: their display name, else their
 * email; null when neither can be read. */
async function signedInName(): Promise<string | null> {
  const pending = loadCurrentUser();
  if (pending === null) return null;
  try {
    const me = await pending;
    return me.display_name?.trim() || me.email?.trim() || null;
  } catch {
    return null;
  }
}

/** W3 (Clayton's walk, 5 Dec 2026): the desk holds a batch from its page, with
 * a note, by the same rule as the floor's Hold: it holds at the batch's next
 * step, shows on Held with the person and the step, and a note of 3 or more
 * characters is required. The person is the one signed in, never "the desk"
 * (fix 4, Clayton's word, 6 Dec 2026); the station stays "Desk". */
export default function DeskHold({ unitId, name, onHeld, buttonStyle }: { unitId: string; name: string; onHeld: () => void; buttonStyle: React.CSSProperties }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  async function hold() {
    setBusy(true);
    setResult(null);
    try {
      const person = await signedInName();
      if (!person) {
        setResult(NAME_UNREAD);
        return;
      }
      const view = await getStationView(unitId);
      if (!view.expected) {
        setResult(`${name} has nothing left on its route to hold it at.`);
        return;
      }
      const answer = await holdFromStation(unitId, view.expected.position, person, 'Desk', note.trim());
      setResult(answer.already_held ? alreadyHeldSentence(name, answer) : `${name} is held at ${view.expected.name} — it shows on Held with the note.`);
      setOpen(false);
      setNote('');
      onHeld();
    } catch (e: unknown) {
      setResult(e instanceof Error ? e.message : 'The hold was refused.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <button type="button" data-testid="desk-hold-open" onClick={() => setOpen((o) => !o)} disabled={busy} style={buttonStyle}>
        Hold this batch
      </button>
      {open ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <input aria-label="What is wrong" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What is wrong (shows on Held)" style={{ flex: '1 1 240px', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--sg-line)', font: 'inherit' }} />
          <button type="button" data-testid="desk-hold" onClick={() => hold().catch(() => undefined)} disabled={busy || note.trim().length < 3} style={buttonStyle}>
            Hold {name}
          </button>
          {note.trim().length < 3 ? <span data-testid="desk-hold-why" style={{ fontSize: 13, color: 'var(--sg-muted)' }}>Add a short note about what is wrong (3 characters or more).</span> : null}
        </div>
      ) : null}
      {result ? <span data-testid="desk-hold-result" role="status" style={{ fontSize: 13 }}>{result}</span> : null}
    </div>
  );
}
