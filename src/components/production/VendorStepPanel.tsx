import { useState } from 'react';
import { changeRoute } from '../../api/customJobs';
import { reasonOk, withVendorStep } from '../../lib/customJobs';
import { loadFailureText } from '../../lib/productionAccess';
import ActionResult from './ActionResult';
import type { RouteEditState, RouteStepRead } from '../../types/customJob';

/** A custom job's route, step by step in words, and "Add a vendor step"
 * (backend #376 E4, DRAFT). A vendor step names the vendor as typed, how many
 * days it takes (its due-back date when sent), and a short required reason;
 * it then shows as not sent yet, sent with its due-back date, returned. Route
 * editing is closed until its review: the server says so in a sentence, and
 * the screen shows that sentence in place of the button — never a dead one. */

const input: React.CSSProperties = { fontSize: 14, padding: '6px 8px', border: '1px solid var(--sg-line-3)', borderRadius: 6, background: 'var(--sg-surface)' };
const button: React.CSSProperties = { ...input, cursor: 'pointer', minHeight: 36 };
const primary: React.CSSProperties = { ...button, background: 'var(--sg-brand-stem)', color: 'var(--sg-surface)' };
const muted: React.CSSProperties = { fontSize: 13, color: 'var(--sg-muted)' };

export default function VendorStepPanel({ unitId, route, routeEdit }: { unitId: string; route: RouteStepRead[]; routeEdit: RouteEditState }) {
  const [steps, setSteps] = useState<RouteStepRead[]>(route);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [days, setDays] = useState('0');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const daysNumber = Number.parseInt(days, 10);
  const ready = name.trim() !== '' && vendorName.trim() !== '' && Number.isInteger(daysNumber) && daysNumber >= 0 && reasonOk(reason);

  async function add() {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const next = await changeRoute(unitId, withVendorStep(steps, { name: name.trim(), vendorName: vendorName.trim(), days: daysNumber }), reason.trim());
      setSteps(next);
      setAdding(false);
      setName('');
      setVendorName('');
      setDays('0');
      setReason('');
      setDone('Vendor step added.');
    } catch (e: unknown) {
      setError(loadFailureText(e, 'The change was refused'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div data-testid="job-route" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <h3 style={{ margin: 0, fontSize: 15 }}>Route</h3>
      {steps.length ? (
        <ol style={{ margin: 0, paddingLeft: 20, fontSize: 14 }}>
          {steps.map((s) => (
            <li key={s.position} data-testid="job-route-step">
              {s.owner_kind === 'vendor' ? `${s.name} — vendor ${s.vendor_name}` : s.name}: <span style={muted}>{s.state_words}</span>
            </li>
          ))}
        </ol>
      ) : (
        <div style={muted}>No route yet.</div>
      )}
      {error ? <ActionResult kind="refused">{error}</ActionResult> : null}
      {done ? <ActionResult kind="done">{done}</ActionResult> : null}
      {!routeEdit.open ? (
        <div data-testid="route-edit-closed" style={muted}>
          {routeEdit.sentence}
        </div>
      ) : adding ? (
        <form
          data-testid="vendor-step-form"
          style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}
          onSubmit={(e) => {
            e.preventDefault();
            if (ready) void add();
          }}
        >
          <input aria-label="What the vendor does" placeholder="What the vendor does (e.g. Foil stamping)" value={name} disabled={busy} onChange={(e) => setName(e.target.value)} style={{ ...input, flex: '1 1 200px' }} />
          <input aria-label="Vendor" placeholder="Vendor" value={vendorName} disabled={busy} onChange={(e) => setVendorName(e.target.value)} style={{ ...input, flex: '1 1 160px' }} />
          <input aria-label="Days at the vendor" inputMode="numeric" value={days} disabled={busy} onChange={(e) => setDays(e.target.value)} style={{ ...input, width: 70 }} />
          <input aria-label="Why" placeholder="Why (required)" value={reason} disabled={busy} onChange={(e) => setReason(e.target.value)} style={{ ...input, flex: '1 1 200px' }} />
          <button type="submit" style={primary} disabled={busy || !ready}>
            Add
          </button>
          <button type="button" style={button} disabled={busy} onClick={() => setAdding(false)}>
            Not now
          </button>
        </form>
      ) : (
        <button type="button" style={button} onClick={() => setAdding(true)} data-testid="vendor-step-add">
          Add a vendor step
        </button>
      )}
    </div>
  );
}
