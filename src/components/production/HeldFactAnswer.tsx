import { useEffect, useState } from 'react';
import { acceptPreflight, listArtFiles, pickArt, supplyShipTo, uploadArt } from '../../api/heldFacts';
import { ART_ACCEPT, shipToIsComplete, type FactReason, type ShipTo, type ZipListing } from '../../lib/heldFacts';

/** Held facts (dispatch 7 Dec 2026, item 5): a hold that waits for a fact is
 * answered here, on its Held card, with the fact itself — the ship-to, the one
 * PDF from the channel's zip, an uploaded art file, or the preflight accepted
 * with a reason. The server closes the hold by the fact (who and when on it)
 * and places the line. */

function failureText(e: unknown): string {
  return e instanceof TypeError ? 'No connection. Nothing was saved; try again.' : `Not saved: ${e instanceof Error ? e.message : 'refused'}`;
}

const field = { display: 'flex', flexDirection: 'column', fontSize: 13, gap: 4 } as const;
const input = { minHeight: 36, padding: '4px 8px' } as const;
const button = { minHeight: 36, padding: '4px 14px', fontWeight: 600 } as const;

function EvidenceFields({ kind, setKind, note, setNote, label }: { kind: string; setKind: (v: string) => void; note: string; setNote: (v: string) => void; label: string }) {
  return (
    <>
      <label style={field}>
        Agreed how
        <select value={kind} onChange={(e) => setKind(e.target.value)} style={{ minHeight: 36 }}>
          <option value="email">by email</option>
          <option value="phone">by phone</option>
          <option value="in_person">in person</option>
          <option value="other">other</option>
        </select>
      </label>
      <label style={{ ...field, flex: 1, minWidth: 180 }}>
        {label}
        <input value={note} onChange={(e) => setNote(e.target.value)} data-testid="fact-note" style={input} />
      </label>
    </>
  );
}

export default function HeldFactAnswer({ reason, unitId, holdId, onAnswered }: { reason: FactReason; unitId: string; holdId: string; onAnswered: () => void | Promise<void> }) {
  const [kind, setKind] = useState('email');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [address, setAddress] = useState<ShipTo>({ name: '', line1: '', line2: '', city: '', state: '', postal_code: '', country: 'US' });
  const [listing, setListing] = useState<ZipListing | null>(null);
  const [picked, setPicked] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [reasonText, setReasonText] = useState('');
  const evidence = { evidence_kind: kind, evidence_note: note.trim() };
  const noted = note.trim().length >= 3;

  useEffect(() => {
    if (reason !== 'art_ambiguous') return;
    let live = true;
    listArtFiles(unitId, holdId)
      .then((l) => {
        if (live) setListing(l);
      })
      .catch((e: unknown) => {
        if (live) setSaid(`The zip could not be read: ${e instanceof Error ? e.message : 'refused'}`);
      });
    return () => {
      live = false;
    };
  }, [reason, unitId, holdId]);

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    setSaid(null);
    try {
      await action();
      setSaid(done);
      await onAnswered();
    } catch (e: unknown) {
      setSaid(failureText(e));
    } finally {
      setBusy(false);
    }
  }

  const result = said ? (
    <span data-testid="fact-result" style={{ fontSize: 14, width: '100%' }}>
      {said}
    </span>
  ) : null;
  const row = { display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' } as const;

  if (reason === 'ship_to_incomplete' || reason === 'ship_to_unparsed') {
    const set = (k: keyof ShipTo) => (e: React.ChangeEvent<HTMLInputElement>) => setAddress({ ...address, [k]: e.target.value });
    const ready = shipToIsComplete(address) && noted && !busy;
    return (
      <div style={row} data-testid="fact-ship-to">
        <label style={field}>Name<input value={address.name} onChange={set('name')} data-testid="ship-name" style={input} /></label>
        <label style={field}>Street<input value={address.line1} onChange={set('line1')} data-testid="ship-line1" style={input} /></label>
        <label style={field}>City<input value={address.city} onChange={set('city')} data-testid="ship-city" style={input} /></label>
        <label style={field}>State<input value={address.state} onChange={set('state')} data-testid="ship-state" style={{ ...input, width: 60 }} /></label>
        <label style={field}>ZIP<input value={address.postal_code} onChange={set('postal_code')} data-testid="ship-zip" style={{ ...input, width: 100 }} /></label>
        <EvidenceFields kind={kind} setKind={setKind} note={note} setNote={setNote} label="Who gave the address, and when" />
        <button type="button" disabled={!ready} onClick={() => void run(() => supplyShipTo(unitId, holdId, { address: { ...address, state: address.state.trim().toUpperCase() }, ...evidence }), 'Ship-to saved. The hold is closed and the line placed.')} data-testid="fact-save" style={button}>
          {busy ? 'Saving…' : 'Save the ship-to'}
        </button>
        {result}
      </div>
    );
  }

  if (reason === 'art_preflight') {
    const ready = reasonText.trim().length >= 3 && !busy;
    return (
      <div style={row} data-testid="fact-preflight">
        <label style={{ ...field, flex: 1, minWidth: 220 }}>
          Why this file is fine as it is
          <input value={reasonText} onChange={(e) => setReasonText(e.target.value)} data-testid="preflight-reason" style={input} />
        </label>
        <button type="button" disabled={!ready} onClick={() => void run(() => acceptPreflight(unitId, holdId, reasonText.trim()), 'File accepted. The hold is closed and the line placed.')} data-testid="fact-save" style={button}>
          {busy ? 'Saving…' : 'Accept the file'}
        </button>
        {result}
      </div>
    );
  }

  const canPick = reason === 'art_ambiguous' && listing?.kept;
  return (
    <div style={row} data-testid="fact-art">
      {canPick ? (
        <label style={field}>
          The PDF that is this line&apos;s art
          <select value={picked} onChange={(e) => setPicked(e.target.value)} data-testid="art-pick" style={{ minHeight: 36 }}>
            <option value="">choose one</option>
            {listing.files.map((f) => (
              <option key={f.name} value={f.name}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <label style={field}>
          {listing && !listing.kept ? listing.detail : 'The art file (PDF, PNG or JPEG)'}
          <input type="file" accept={ART_ACCEPT} onChange={(e) => setFile(e.target.files?.[0] ?? null)} data-testid="art-file" />
        </label>
      )}
      <EvidenceFields kind={kind} setKind={setKind} note={note} setNote={setNote} label="Who sent or chose it, and when" />
      <button
        type="button"
        disabled={!noted || busy || (canPick ? !picked : !file)}
        onClick={() =>
          void run(
            () => (canPick ? pickArt(unitId, holdId, { name: picked, ...evidence }) : uploadArt(unitId, holdId, file as File, evidence)),
            "Art saved on the line. It is checked like any art file; if it passes, the hold is closed and the line placed.",
          )
        }
        data-testid="fact-save"
        style={button}
      >
        {busy ? 'Saving…' : canPick ? 'Use this PDF' : 'Upload the art'}
      </button>
      {result}
    </div>
  );
}
