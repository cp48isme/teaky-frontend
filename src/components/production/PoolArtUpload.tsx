import { useState } from 'react';
import { changeLineArt } from '../../api/lineArt';
import { lineArtSentence } from '../../lib/lineArt';
import { canActOnProduction, currentRoles } from '../../lib/roles';

const ART_ACCEPT = 'application/pdf,image/png,image/jpeg';

/** Clayton, 11 Dec 2026 (17:07): a Taylor pool row on Held whose art no pull
 * can bring takes staff's file here. It is staff's line art on the row's
 * written order line (POST /orders/{order}/line-items/{line}/art): the same
 * permission, the file kept staff-side, a reason required, and the same words
 * as the line-art control. The answer goes to ``onAdded``; the row then leaves
 * Held (its art is in), so the page shows the sentence. Production roles only. */
export default function PoolArtUpload({
  orderId,
  lineItemId,
  roles = currentRoles(),
  onAdded,
}: {
  orderId: string;
  lineItemId: string;
  roles?: string[];
  onAdded: (sentence: string) => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  if (!canActOnProduction(roles)) return null;
  const ready = Boolean(file) && reason.trim().length >= 3 && !busy;

  async function save() {
    if (!file) return;
    setBusy(true);
    setSaid(null);
    try {
      const result = await changeLineArt(orderId, lineItemId, file, reason.trim());
      const sentence = lineArtSentence(result.outcome);
      setSaid(sentence);
      setOpen(false);
      await onAdded(sentence);
    } catch (e: unknown) {
      setSaid(e instanceof TypeError ? 'No connection. Nothing was saved; try again.' : `Not saved: ${e instanceof Error ? e.message : 'refused'}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2 space-y-1 text-xs" data-testid="pool-art-upload">
      {open ? (
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1">
            The art file (PDF, PNG or JPEG)
            <input type="file" accept={ART_ACCEPT} onChange={(e) => setFile(e.target.files?.[0] ?? null)} data-testid="pool-art-file" />
          </label>
          <label className="flex min-w-[200px] flex-1 flex-col gap-1">
            Why
            <input value={reason} onChange={(e) => setReason(e.target.value)} className="rounded border px-2 py-1" data-testid="pool-art-reason" />
          </label>
          <button type="button" disabled={!ready} onClick={() => void save()} className="rounded bg-teak-dark px-3 py-1 font-medium text-white disabled:opacity-50" data-testid="pool-art-save">
            {busy ? 'Saving…' : 'Add art'}
          </button>
          <button type="button" onClick={() => setOpen(false)} className="px-2 py-1 underline">
            Cancel
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="font-medium text-teak-dark underline underline-offset-4" data-testid="pool-art-open">
          Add art
        </button>
      )}
      {said ? <p data-testid="pool-art-result">{said}</p> : null}
    </div>
  );
}
