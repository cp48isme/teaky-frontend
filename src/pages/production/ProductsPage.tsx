import { useEffect, useMemo, useState } from 'react';
import { correctStock, getPressRunConfig, getSpecHistory, listSpecLibrary, markNotBatched } from '../../api/production';
import { specSourceWords } from '../../lib/plainWords';
import ProductionLayout, { colors } from '../../components/production/ProductionLayout';
import type { SpecHistoryEntry, SpecLibraryRow, SpecSource } from '../../types/production';
import ShippingDefaults, { SHIPPING_DEFAULTS_ANCHOR } from '../../components/production/ShippingDefaults';
import PageSentence from '../../components/PageSentence';
import { useShopTimezone } from '../../contexts/ShopTimezoneContext';
import { shopLocale } from '../../lib/shopTime';

/** Board 5: Products — the stock rulings screen (a27 item 4, ruling 20 Nov
 * 2026): one row per product, the product and ONE stock dropdown; choosing a
 * stock writes the ruling against the product (a person's assertion; the
 * previous row stays as history); "not batched" is a choice too; the
 * provenance (source, who, when, evidence, history) sits collapsed behind
 * Details. A value is never thrown away; a correction supersedes.
 *
 * The stock fix (Clayton, 14 Dec 2026 batch item 8; 15 Dec batch 2 item 2):
 * the server also lists every product waiting to go on a sheet that has no
 * stock (no value, no source), so Push alone's "Set the stock for {product}
 * on Products" always has a row to act on; and each row takes a typed
 * "Another stock" with "Use it", as Held does, with one line when the typed
 * stock is close to one the shop already uses. A blank is refused by the
 * server in its own words. */

const SRC: Record<SpecSource, { background: string; color: string; what: string }> = {
  person: { background: 'var(--sg-ok-bg)', color: 'var(--sg-ok)', what: 'someone answered a hold or edited here' },
  import: { background: 'var(--sg-pill)', color: 'var(--sg-muted-2)', what: 'the imported product table' },
  history: { background: 'var(--sg-info-bg)', color: 'var(--sg-info)', what: 'what the product actually ran on' },
  docket: { background: 'var(--sg-warn-bg)', color: 'var(--sg-warn)', what: 'a proposal from a Docket item code — never applied on its own' },
};
const pill: React.CSSProperties = { display: 'inline-block', padding: '2px 8px', borderRadius: 999, fontSize: 12, fontWeight: 500 };
const mono: React.CSSProperties = { fontFamily: "'IBM Plex Mono', monospace", fontSize: 13 };
const th: React.CSSProperties = { textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--sg-muted)', padding: '10px 12px', borderBottom: '1px solid var(--sg-line-3)', letterSpacing: '.02em', textTransform: 'uppercase', whiteSpace: 'nowrap' };
const td: React.CSSProperties = { padding: '11px 12px', borderBottom: '1px solid var(--sg-line)', fontSize: 14, verticalAlign: 'top' };
const btn: React.CSSProperties = { padding: '9px 14px', borderRadius: 6, border: '1px solid var(--sg-line-2)', background: 'var(--sg-surface)', fontWeight: 500, minHeight: 44, font: 'inherit', cursor: 'pointer' };
const lbl: React.CSSProperties = { fontSize: 12, color: 'var(--sg-muted)', textTransform: 'uppercase', letterSpacing: '.02em' };

export function SourcePill({ source }: { source: SpecSource | null }) {
  if (source === null) return <span style={{ color: 'var(--sg-muted)' }}>—</span>;
  const s = SRC[source] ?? SRC.import;
  return (
    <span title={s.what} style={{ ...pill, background: s.background, color: s.color }}>
      {specSourceWords(source)}
    </span>
  );
}

function when(iso: string | null, tz: string | null): string {
  if (iso === null) return '';
  return [
    shopLocale(iso, tz, 'date', 'en-US', { month: 'short', day: 'numeric' }),
    shopLocale(iso, tz, 'time', 'en-US', { hour: '2-digit', minute: '2-digit', hour12: false }),
  ]
    .filter(Boolean)
    .join(' ');
}

function who(row: { asserted_by: string | null; source: SpecSource | null }): string {
  if (row.source === null) return '—';
  if (row.source === 'import') return 'Imported table';
  if (row.source === 'history') return 'the batches';
  if (row.source === 'docket') return 'Docket';
  return row.asserted_by ?? 'a person';
}

export function agreementText(row: SpecLibraryRow): string {
  if (row.not_batched) return '—';
  if (row.agrees === null) return '—';
  return row.agrees ? `yes · ${row.prior_units} lines` : `no · ${row.prior_units} lines ran on another stock`;
}

const RULED_NOTE = 'ruled on Products';
const NOT_BATCHED = 'not batched';

export function stockOptions(rows: SpecLibraryRow[], shopStocks: string[]): string[] {
  const seen = new Set<string>();
  for (const s of shopStocks) if (s.trim()) seen.add(s.trim());
  for (const r of rows) if (r.value && r.value !== 'unknown' && !r.not_batched) seen.add(r.value);
  return Array.from(seen).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
}

/** A typed stock written differently from one the shop already uses: the
 * same letters and digits once case, spaces and punctuation are set aside
 * ("80 #" beside "80#"). The first such stock, or null when the typed one is
 * new or is exactly an existing one. */
export function closeStock(typed: string, existing: string[]): string | null {
  const shape = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const want = typed.trim();
  if (!want || existing.includes(want) || !shape(want)) return null;
  return existing.find((s) => shape(s) === shape(want)) ?? null;
}

export function closeStockLine(typed: string, existing: string): string {
  return `${typed.trim()} is close to ${existing}, which this shop already uses. `;
}

/** What pressing Use it does beyond this row: the stock is in force at once,
 * and an open batch holding this product's lines on another stock refuses at
 * Push out until the line is moved or the stock put back (#527). Guardian
 * 22 Dec 2026 15:20 G5: worded so nobody reads it as saved while typing. */
export const TYPED_STOCK_EFFECT = 'A typed stock is saved when you press Use it, and can make an open batch refuse at Push out.';

/** Guardian 22 Dec 2026 15:20 G5: the dropdown writes on change, with the
 * same effect on open batches as a typed stock (#527). */
export const DROPDOWN_STOCK_EFFECT = 'Changing a stock here is saved at once and can make an open batch refuse at Push out.';

function AnotherStock({ productKey, options, busy, onUse }: { productKey: string; options: string[]; busy: boolean; onUse: (stock: string) => void }) {
  const [other, setOther] = useState('');
  const close = closeStock(other, options);
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginTop: 8 }}>
      <input aria-label={`Another stock for ${productKey}`} value={other} onChange={(e) => setOther(e.target.value)} placeholder="another stock" style={{ padding: '7px 10px', border: '1px solid var(--sg-line-2)', borderRadius: 6, font: 'inherit', minHeight: 40, width: 160 }} />
      <button type="button" disabled={busy} onClick={() => onUse(other)} style={{ ...btn, minHeight: 40, padding: '7px 12px' }}>
        Use it
      </button>
      {close ? (
        <span data-testid="close-stock" style={{ fontSize: 13 }}>
          {closeStockLine(other, close)}
          <button type="button" disabled={busy} onClick={() => onUse(close)} style={{ all: 'unset', color: colors.vein, cursor: 'pointer' }}>
            Use {close}?
          </button>
        </span>
      ) : null}
      {/* Guardian 22 Dec 2026 08:40 item 7 (review 50 FLAG 2): said where the
       * stock is typed, before Use it is pressed. */}
      {other.trim() ? (
        <span data-testid="typed-stock-effect" style={{ flexBasis: '100%', fontSize: 13, color: 'var(--sg-muted)' }}>
          {TYPED_STOCK_EFFECT}
        </span>
      ) : null}
    </div>
  );
}

export function currentChoice(r: SpecLibraryRow): string {
  if (r.not_batched) return NOT_BATCHED;
  return r.value && r.value !== 'unknown' ? r.value : '';
}

export default function ProductsPage() {
  const shopTimezone = useShopTimezone();
  const [rows, setRows] = useState<SpecLibraryRow[]>([]);
  const [shopStocks, setShopStocks] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [source, setSource] = useState<'all' | SpecSource>('all');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [history, setHistory] = useState<Record<string, SpecHistoryEntry[]>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function load() {
    setRows(await listSpecLibrary());
  }
  useEffect(() => {
    load().catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load the library'));
    getPressRunConfig()
      .then((c) => setShopStocks(Object.keys(c.docket_item_codes ?? {})))
      .catch(() => setShopStocks([]));
  }, []);

  // Rev 48.1 walk (30 Nov 2026), item 5: `/production/products#shipping-defaults`
  // landed on the product list. The block's own scroll ran when its config
  // arrived, and the library's rows — a long table above the block — arrived
  // after it and pushed the block below the fold. So the page scrolls to the
  // anchor again once the rows are in, which is when the layout is final.
  useEffect(() => {
    if (rows.length === 0 || window.location.hash !== `#${SHIPPING_DEFAULTS_ANCHOR}`) return;
    document.getElementById(SHIPPING_DEFAULTS_ANCHOR)?.scrollIntoView?.({ block: 'start' });
  }, [rows]);

  const options = useMemo(() => stockOptions(rows, shopStocks), [rows, shopStocks]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => (source === 'all' || r.source === source) && (!q || r.product_key.toLowerCase().includes(q) || (r.product_name ?? '').toLowerCase().includes(q) || r.value.toLowerCase().includes(q)));
  }, [rows, search, source]);
  const counts = {
    total: rows.length,
    unknown: rows.filter((r) => !r.not_batched && (!r.value || r.value === 'unknown')).length,
    person: rows.filter((r) => r.source === 'person').length,
  };

  async function toggle(key: string) {
    const next = !open[key];
    setOpen((o) => ({ ...o, [key]: next }));
    if (next && !history[key]) {
      try {
        setHistory((h) => ({ ...h, [key]: [] }));
        const entries = await getSpecHistory(key);
        setHistory((h) => ({ ...h, [key]: entries }));
      } catch {
        setHistory((h) => ({ ...h, [key]: [] }));
      }
    }
  }

  async function rule(key: string, choice: string, typed = false) {
    if (choice === '' && !typed) return; // "unknown" is not a ruling; the row stays as it is
    setBusy(key);
    setNotice(null);
    setError(null);
    try {
      if (choice === NOT_BATCHED) {
        await markNotBatched(key, RULED_NOTE);
        setNotice(`${key}: not batched — recorded against the product; the previous row is kept as history.`);
      } else {
        // A typed stock goes as typed: the server trims it and refuses a blank in its own words.
        await correctStock(key, choice, RULED_NOTE);
        setNotice(`${key}: stock ${choice.trim()} — recorded against the product as your ruling; the previous row is kept as history.`);
      }
      setHistory((h) => ({ ...h, [key]: undefined as unknown as SpecHistoryEntry[] }));
      await load();
    } catch (e: unknown) {
      setError(`${key}: ${e instanceof Error ? e.message : 'the ruling was refused'}`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <ProductionLayout>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 16 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>Products</h1>
        <PageSentence page="products" />
        <span style={{ color: 'var(--sg-muted)', fontSize: 14 }}>
          {counts.total} products · {counts.unknown} without a stock · {counts.person} ruled by a person
        </span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
          Search
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="product name, code or stock" style={{ padding: '9px 10px', border: '1px solid var(--sg-line-2)', borderRadius: 6, font: 'inherit', minHeight: 44, width: 220 }} />
        </label>
        <span style={{ fontSize: 14 }}>Where it came from:</span>
        {(['all', 'person', 'import', 'history', 'docket'] as const).map((s) => (
          <button key={s} type="button" onClick={() => setSource(s)} aria-pressed={source === s} style={{ ...btn, minHeight: 36, padding: '6px 12px', borderColor: source === s ? colors.vein : 'var(--sg-line-2)', color: source === s ? colors.vein : undefined }} title={s === 'all' ? 'every source' : SRC[s].what}>
            {specSourceWords(s)}
          </button>
        ))}
      </div>
      {error ? <div role="alert" style={{ color: 'var(--sg-danger)' }}>{error}</div> : null}
      {notice ? <div role="status" style={{ color: colors.vein }}>{notice}</div> : null}
      <div style={{ background: 'var(--sg-surface)', border: '1px solid var(--sg-line)', borderRadius: 8, overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', width: '100%' }}>
          <thead>
            <tr>
              {['Product', 'Stock', ''].map((h) => (
                <th key={h || 'details'} style={th}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <>
                <tr key={r.product_key} data-testid="product-row" style={open[r.product_key] ? { background: 'var(--sg-ok-bg)' } : undefined}>
                  <td style={td}>
                    {/* Item 3 (23 Nov 2026, ruling: product name plus one dropdown): the name as the channel describes it, the code beneath. */}
                    {r.product_name ? (
                      <>
                        <div data-testid="product-name">{r.product_name}</div>
                        <div style={{ ...mono, fontSize: 12, color: 'var(--sg-muted)' }}>{r.product_key}</div>
                      </>
                    ) : (
                      <div style={mono}>{r.product_key}</div>
                    )}
                  </td>
                  <td style={td}>
                    <select
                      aria-label={`Stock for ${r.product_key}`}
                      value={currentChoice(r)}
                      disabled={busy === r.product_key}
                      onChange={(e) => rule(r.product_key, e.target.value)}
                      style={{ padding: '7px 10px', border: '1px solid var(--sg-line-2)', borderRadius: 6, background: 'var(--sg-surface)', font: 'inherit', minHeight: 40, color: currentChoice(r) === '' ? 'var(--sg-danger)' : undefined }}
                    >
                      <option value="">unknown — choose a stock</option>
                      {options.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                      <option value={NOT_BATCHED}>{NOT_BATCHED}</option>
                    </select>
                    <div data-testid="dropdown-stock-effect" style={{ fontSize: 13, color: 'var(--sg-muted)', marginTop: 4 }}>
                      {DROPDOWN_STOCK_EFFECT}
                    </div>
                    <AnotherStock productKey={r.product_key} options={options} busy={busy === r.product_key} onUse={(stock) => rule(r.product_key, stock, true)} />
                  </td>
                  <td style={td}>
                    <button type="button" aria-expanded={Boolean(open[r.product_key])} aria-label={`Details of ${r.product_key}`} onClick={() => toggle(r.product_key)} style={{ all: 'unset', color: colors.vein, cursor: 'pointer' }}>
                      {open[r.product_key] ? 'Hide' : 'Details'}
                    </button>
                  </td>
                </tr>
                {open[r.product_key] ? (
                  <tr key={`${r.product_key}-details`} data-testid="product-details">
                    <td colSpan={3} style={{ ...td, background: 'var(--sg-surface-2)' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 24px', fontSize: 14, marginBottom: 10 }}>
                        <span>
                          <span style={lbl}>Where it came from</span> <SourcePill source={r.source} />
                        </span>
                        <span>
                          <span style={lbl}>Asserted</span> {[who(r), when(r.asserted_at, shopTimezone)].filter(Boolean).join(' · ')}
                        </span>
                        <span>
                          <span style={lbl}>Confirmed by later evidence</span> {agreementText(r)}
                        </span>
                        <span>
                          <span style={lbl}>Used by a batch</span> {r.prior_units ? `${r.prior_units} lines` : '—'}
                        </span>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '150px 110px minmax(0, 1fr)', gap: '6px 16px', fontSize: 14 }}>
                        <div style={lbl}>When</div>
                        <div style={lbl}>Stock</div>
                        <div style={lbl}>By · evidence shown at the time</div>
                        {(history[r.product_key] ?? []).map((h, i) => (
                          <HistoryCells key={h.id} entry={h} superseded={i > 0 || Boolean(h.superseded_by)} />
                        ))}
                      </div>
                    </td>
                  </tr>
                ) : null}
              </>
            ))}
            {!shown.length ? (
              <tr>
                <td colSpan={3} style={{ ...td, color: 'var(--sg-muted)' }}>
                  No products match.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 13, color: 'var(--sg-muted)' }}>
        Choosing a stock records your ruling against the product; nothing is thrown away — the previous row stays as history behind Details. "not batched" keeps the product on the hotel path.
      </div>
      {/* Rev 48 walk (30 Nov 2026), item 8: the shipping defaults the stocked-goods row needs, set on the floor's own page. */}
      <ShippingDefaults />
    </ProductionLayout>
  );
}

function HistoryCells({ entry, superseded }: { entry: SpecHistoryEntry; superseded: boolean }) {
  const cell: React.CSSProperties = { padding: '6px 0', borderBottom: '1px solid var(--sg-surface-3)', color: superseded ? 'var(--sg-muted)' : undefined };
  const evidence = entry.evidence.map((e) => `${e.kind}: ${e.stock} — ${e.detail}`).join('; ');
  const shopTimezone = useShopTimezone();
  return (
    <>
      <div style={cell}>{when(entry.asserted_at, shopTimezone)}</div>
      <div style={{ ...cell, ...mono }}>{entry.attribute === 'batched' ? 'not batched' : entry.value}</div>
      <div style={cell}>
        <SourcePill source={entry.source} /> {who(entry)}
        {evidence ? ` · "${evidence}"` : ' · no evidence attached'}
        {superseded ? ' · superseded' : ''}
      </div>
    </>
  );
}
