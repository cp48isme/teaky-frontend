import { useState, type ReactNode } from 'react';
import ActionResult from '../production/ActionResult';

/** C3 in-place edits (1 Dec 2026): one fact on an order, edited where it is
 * shown. The value stands with an "Edit <what>" button; the button opens the
 * fact's own fields under it with a required reason, "Save <what>" and
 * "Cancel"; what happened is said in words beside the button, and the page
 * re-reads the trail so the audit row shows newest first with its author.
 * Nothing is offered to a reader. */
export default function InPlaceEdit({
  what,
  testId,
  readOnly = false,
  fields,
  save,
  onSaved,
}: {
  what: string;
  testId: string;
  readOnly?: boolean;
  /** The fact's own inputs. */
  fields: ReactNode;
  /** Sends the edit with the reason; throws with the server's words on a refusal. */
  save: (why: string) => Promise<void>;
  onSaved?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ kind: 'done' | 'refused'; text: string } | null>(null);

  if (readOnly) return null;

  const submit = async () => {
    if (!why.trim()) {
      setResult({ kind: 'refused', text: 'Say why — the reason goes on the record with the change.' });
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      await save(why.trim());
      const at = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
      setResult({ kind: 'done', text: `${what} changed ${at} by you — the reason is on the trail.` });
      setOpen(false);
      setWhy('');
      onSaved?.();
    } catch (e: unknown) {
      setResult({ kind: 'refused', text: e instanceof Error ? e.message : `${what} was not changed` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid={`${testId}-edit`} className="mt-2 space-y-2">
      {!open ? (
        <button type="button" onClick={() => { setOpen(true); setResult(null); }} className="rounded border border-gray-300 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50" data-testid={`${testId}-open`}>
          Edit {what.toLowerCase()}
        </button>
      ) : (
        <div className="space-y-2 rounded border border-gray-200 bg-gray-50 p-3" data-testid={`${testId}-form`}>
          {fields}
          <label className="block text-xs font-medium text-gray-500">
            Why
            <input type="text" value={why} onChange={(e) => setWhy(e.target.value)} maxLength={500} placeholder="goes on the record with the change" className="mt-1 block w-full rounded border border-gray-300 px-2 py-1.5 text-sm" data-testid={`${testId}-why`} />
          </label>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => void submit()} disabled={busy} className="rounded bg-teak-dark px-3 py-1.5 text-xs font-medium text-white hover:bg-teak disabled:opacity-60" data-testid={`${testId}-save`}>
              Save {what.toLowerCase()}
            </button>
            <button type="button" onClick={() => { setOpen(false); setWhy(''); setResult(null); }} className="rounded border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700" data-testid={`${testId}-cancel`}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {result ? (
        <ActionResult kind={result.kind} testId={`${testId}-result`} compact>
          {result.text}
        </ActionResult>
      ) : null}
    </div>
  );
}
