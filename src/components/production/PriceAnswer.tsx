import { useState } from 'react';
import { apiRequest } from '../../api/client';

/** M9 (usability read, 5 Dec 2026): a price hold is answered here, on Held —
 * the price per pack with who agreed and how (the same evidence every hold
 * decision carries). The server writes it to the line and the order and
 * closes the hold as priced. */

export async function answerPrice(unitId: string, holdId: string, body: { unit_price: string; evidence_kind: string; evidence_note: string }): Promise<unknown> {
  return apiRequest<unknown>(`/release-units/${unitId}/holds/${holdId}/price`, { method: 'POST', body: JSON.stringify(body) });
}

export function priceIsValid(price: string): boolean {
  return /^\d+(\.\d{1,2})?$/.test(price.trim()) && Number(price) > 0;
}

export function pricedSentence(price: string): string {
  return `Priced at ${'$'}${Number(price).toFixed(2)} a pack.`;
}

export default function PriceAnswer({ unitId, holdId, onAnswered }: { unitId: string; holdId: string; onAnswered: () => void | Promise<void> }) {
  const [price, setPrice] = useState('');
  const [kind, setKind] = useState('email');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const ready = priceIsValid(price) && note.trim().length >= 3 && !busy;
  async function submit() {
    setBusy(true);
    setSaid(null);
    try {
      await answerPrice(unitId, holdId, { unit_price: price.trim(), evidence_kind: kind, evidence_note: note.trim() });
      setSaid(pricedSentence(price));
      await onAnswered();
    } catch (e: unknown) {
      setSaid(e instanceof TypeError ? 'No connection. Nothing was saved; try again.' : `Not saved: ${e instanceof Error ? e.message : 'the price was refused'}`);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }} data-testid="price-answer">
      <label style={{ display: 'flex', flexDirection: 'column', fontSize: 13, gap: 4 }}>
        Price per pack ($)
        <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} data-testid="price-input" style={{ minHeight: 36, padding: '4px 8px', width: 120 }} />
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', fontSize: 13, gap: 4 }}>
        Agreed how
        <select value={kind} onChange={(e) => setKind(e.target.value)} style={{ minHeight: 36 }}>
          <option value="email">by email</option>
          <option value="phone">by phone</option>
          <option value="in_person">in person</option>
          <option value="other">other</option>
        </select>
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', fontSize: 13, gap: 4, flex: 1, minWidth: 180 }}>
        Who agreed, and when
        <input value={note} onChange={(e) => setNote(e.target.value)} data-testid="price-note" style={{ minHeight: 36, padding: '4px 8px' }} />
      </label>
      <button type="button" disabled={!ready} onClick={() => void submit()} data-testid="price-save" style={{ minHeight: 36, padding: '4px 14px', fontWeight: 600 }}>
        {busy ? 'Saving…' : 'Price the line'}
      </button>
      {said ? (
        <span data-testid="price-result" style={{ fontSize: 14, width: '100%' }}>
          {said}
        </span>
      ) : null}
    </div>
  );
}
