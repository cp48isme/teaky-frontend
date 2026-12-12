import { useState } from 'react';
import { changeLineArt } from '../../api/lineArt';
import { useShopTimezone } from '../../contexts/ShopTimezoneContext';
import { shopLocale } from '../../lib/shopTime';
import { lineArtSentence } from '../../lib/lineArt';
import { canActOnProduction, currentRoles } from '../../lib/roles';
import type { LineItem } from '../../types/order';
import AuthedDownloadLink from '../ui/AuthedDownloadLink';

const ART_ACCEPT = 'application/pdf,image/png,image/jpeg';

/** Art on every line (Clayton, 7 Dec 2026: "staff has to be able to add or
 * replace art on every line"). The server's art_change decides: allowed → a
 * file and a reason; not allowed → its refusal in words. Production roles
 * only; a read-only sign-in never sees the control. The proof note and the
 * line's earlier files are shown to anyone reading the staff page. */
export default function LineArtControl({
  orderId,
  item,
  cancelled = false,
  roles = currentRoles(),
  onChanged,
}: {
  orderId: string;
  item: LineItem;
  cancelled?: boolean;
  roles?: string[];
  onChanged: () => void | Promise<void>;
}) {
  const change = item.art_change;
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const shopTimezone = useShopTimezone();
  if (!change) return null;
  const mayAct = canActOnProduction(roles) && !cancelled;
  const history = change.history ?? [];
  const verb = change.has_art ? 'Replace art' : 'Add art';
  const ready = Boolean(file) && reason.trim().length >= 3 && !busy;

  async function save() {
    if (!file) return;
    setBusy(true);
    setSaid(null);
    try {
      const result = await changeLineArt(orderId, item.id, file, reason.trim());
      setSaid(lineArtSentence(result.outcome));
      setOpen(false);
      await onChanged();
    } catch (e: unknown) {
      setSaid(e instanceof TypeError ? 'No connection. Nothing was saved; try again.' : `Not saved: ${e instanceof Error ? e.message : 'refused'}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2 space-y-1 text-xs" data-testid={`line-art-${item.id}`}>
      {change.proof_note ? (
        <p className="text-amber-700" data-testid="line-art-proof-note">
          {change.proof_note}
        </p>
      ) : null}
      {mayAct ? (
        change.allowed ? (
          open ? (
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1">
                The art file (PDF, PNG or JPEG)
                <input type="file" accept={ART_ACCEPT} onChange={(e) => setFile(e.target.files?.[0] ?? null)} data-testid="line-art-file" />
              </label>
              <label className="flex min-w-[200px] flex-1 flex-col gap-1">
                Why
                <input value={reason} onChange={(e) => setReason(e.target.value)} className="rounded border px-2 py-1" data-testid="line-art-reason" />
              </label>
              <button type="button" disabled={!ready} onClick={() => void save()} className="rounded bg-teak-dark px-3 py-1 font-medium text-white disabled:opacity-50" data-testid="line-art-save">
                {busy ? 'Saving…' : verb}
              </button>
              <button type="button" onClick={() => setOpen(false)} className="px-2 py-1 underline">
                Cancel
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setOpen(true)} className="font-medium text-teak-dark underline underline-offset-4" data-testid="line-art-open">
              {verb}
            </button>
          )
        ) : (
          <p className="text-gray-600" data-testid="line-art-refusal">
            {change.refusal}
          </p>
        )
      ) : null}
      {said ? (
        <p data-testid="line-art-result">{said}</p>
      ) : null}
      {history.length ? (
        <details data-testid="line-art-history">
          <summary className="cursor-pointer">Earlier art ({history.length})</summary>
          <ul className="mt-1 space-y-1">
            {history.map((entry, i) => (
              <li key={`${entry.at}-${i}`}>
                {[shopLocale(entry.at, shopTimezone, 'dateTime'), entry.by_name || 'someone'].filter(Boolean).join(' · ')}
                {entry.reason ? ` · ${entry.reason}` : ''}
                {entry.before_url ? (
                  <>
                    {' · '}
                    <AuthedDownloadLink href={entry.before_url} className="text-teak-dark">
                      file before
                    </AuthedDownloadLink>
                  </>
                ) : (
                  ' · no file before'
                )}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
