import { useState } from 'react';
import { reasonOk } from '../../lib/customJobs';
import type { LaneDefaults } from '../../types/customJob';

/** The lane defaults a shop admin sets (L11, 3 Dec 2026; Andrew's W6 and W9):
 * the Docket item a custom job is pushed as, and each station's name. Each
 * shows its value and why in plain words, with one Change beside it that needs
 * a short reason; the server records who, when and why. A recorded route step
 * keeps the name it was recorded under — renaming a station changes what the
 * screens call it from now on, never history. */

const field: React.CSSProperties = { fontSize: 14, padding: '6px 8px', border: '1px solid var(--sg-line-3)', borderRadius: 6, background: 'var(--sg-surface)' };
const button: React.CSSProperties = { ...field, cursor: 'pointer', minHeight: 36 };
const primary: React.CSSProperties = { ...button, background: 'var(--sg-brand-stem)', color: 'var(--sg-surface)' };
const why: React.CSSProperties = { fontSize: 13, color: 'var(--sg-muted)' };

function ChangeForm({
  label,
  initial,
  placeholder,
  busy,
  onSave,
  onCancel,
}: {
  label: string;
  initial: string;
  placeholder: string;
  busy: boolean;
  onSave: (value: string, reason: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initial);
  const [reason, setReason] = useState('');
  return (
    <form
      data-testid="lane-default-change"
      style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}
      onSubmit={(e) => {
        e.preventDefault();
        if (reasonOk(reason)) void onSave(value.trim(), reason.trim());
      }}
    >
      <input aria-label={label} placeholder={placeholder} value={value} disabled={busy} onChange={(e) => setValue(e.target.value)} style={{ ...field, flex: '0 1 180px' }} />
      <input aria-label="Why" placeholder="Why (required)" value={reason} disabled={busy} onChange={(e) => setReason(e.target.value)} style={{ ...field, flex: '1 1 220px' }} />
      <button type="submit" style={primary} disabled={busy || !reasonOk(reason)}>
        Save
      </button>
      <button type="button" style={button} disabled={busy} onClick={onCancel}>
        Not now
      </button>
    </form>
  );
}

export default function LaneDefaultsEditor({
  defaults,
  busy,
  onSetDocketItem,
  onRenameStation,
}: {
  /** As the server holds them; null while loading or when they could not be read. */
  defaults: LaneDefaults | null;
  busy: boolean;
  onSetDocketItem: (itemCode: string, reason: string) => Promise<void>;
  onRenameStation: (station: string, name: string, reason: string) => Promise<void>;
}) {
  const [changing, setChanging] = useState<string | null>(null);

  if (defaults === null) return <div style={why}>Loading the lane defaults…</div>;
  const item = defaults.custom_job_docket_item;

  async function save(run: () => Promise<void>) {
    try {
      await run();
      setChanging(null);
    } catch {
      // The panel shows the server's refusal; the form stays open to correct it.
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div data-testid="custom-job-docket-item" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <h3 style={{ margin: 0, fontSize: 15 }}>Docket item for custom jobs</h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'baseline' }}>
          <span style={{ fontWeight: 600 }} data-testid="custom-job-docket-item-value">
            {item.item_code ? `Item ${item.item_code}` : 'Not set'}
          </span>
          {changing === 'docket-item' ? null : (
            <button type="button" style={button} disabled={busy} onClick={() => setChanging('docket-item')}>
              Change…
            </button>
          )}
        </div>
        <div style={why} data-testid="custom-job-docket-item-why">
          {item.why}
        </div>
        {changing === 'docket-item' ? (
          <ChangeForm label="Docket item code" initial={item.item_code} placeholder="Item code (empty clears it)" busy={busy} onCancel={() => setChanging(null)} onSave={(value, reason) => save(() => onSetDocketItem(value, reason))} />
        ) : null}
      </div>
      <div data-testid="station-names" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h3 style={{ margin: 0, fontSize: 15 }}>Station names</h3>
        <div style={why}>What the floor and the routes call each station. Steps already recorded keep the name they were recorded under and show the new one beside it.</div>
        <ul style={{ margin: 0, paddingLeft: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {defaults.stations.map((s) => (
            <li key={s.station} data-testid="station-name" data-station={s.station} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'baseline' }}>
                <span style={{ fontWeight: 600 }}>{s.name}</span>
                {s.renamed ? <span style={why}>(known as {s.station})</span> : null}
                {changing === `station:${s.station}` ? null : (
                  <button type="button" style={button} disabled={busy} aria-label={`Rename ${s.name}`} onClick={() => setChanging(`station:${s.station}`)}>
                    Change…
                  </button>
                )}
              </div>
              <div style={why}>{s.why}</div>
              {changing === `station:${s.station}` ? (
                <ChangeForm label={`New name for ${s.name}`} initial={s.renamed ? s.name : ''} placeholder={`Empty keeps ${s.station}`} busy={busy} onCancel={() => setChanging(null)} onSave={(value, reason) => save(() => onRenameStation(s.station, value, reason))} />
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
