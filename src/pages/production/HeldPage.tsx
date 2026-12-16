import { Link, useLocation, useNavigate } from 'react-router-dom';
import { rowOpenProps } from '../../lib/rowOpen';
import RequiredHint from '../../components/ui/RequiredHint';
import { NoFloorRole } from '../../components/production/ShopRefusal';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { listPrinterOrders } from '../../api/orders';
import { fetchTaylorLineArt, getBatchPage, getProductionSettings, getSpecSuggestion, listTaylorPool, updateProductionSettings } from '../../api/production';
import { clearUnitHold, getHeldCounts, listHeldQueue, splitHoldOnce } from '../../api/releaseUnits';
import HeldNotice from '../../components/production/HeldNotice';
import PriceAnswer from '../../components/production/PriceAnswer';
import HeldFactAnswer from '../../components/production/HeldFactAnswer';
import PoolArtUpload from '../../components/production/PoolArtUpload';
import { isFactReason } from '../../lib/heldFacts';
import { parseStationDetail } from '../../lib/holds';
import ProductionLayout, { colors } from '../../components/production/ProductionLayout';
import PathStrip from '../../components/production/PathStrip';
import ActionResult from '../../components/production/ActionResult';
import { ageText } from '../../lib/production';
import { releaseStateWords } from '../../lib/orderWords';
import { inDocketManagerWords, onePressResolution, reasonMeta, splitHeld, stockChoices, taylorStoppedLine, WRITE_BLOCKED_ANCHOR, writeBlockedLabel, writeBlockedSentence, type HeldRow, type TaylorWriteBlockedRow } from '../../lib/held';
import type { Order } from '../../types/order';
import type { HeldCounts, OpenHold, ProductionSettings, SpecSuggestion, StockEvidence, TaylorPoolLine, TaylorPull } from '../../types/production';
import type { HeldQueueEntry } from '../../types/releaseUnit';
import type { BatchPage } from '../../types/batchPage';
import { isShadowReader } from '../../lib/roles';
import { isNoFloorRole, loadFailureText } from '../../lib/productionAccess';
import { approvalHref, proposeHref } from '../../components/production/ProposalsPanel';
import PageSentence from '../../components/PageSentence';
import { billsToName } from '../../lib/billsTo';

/** Board 4: Held — the suggestion, one answer. Two lists: "Waiting for a
 * fact" (nobody decides; it clears when the thing arrives) and "Needs a
 * decision" (the facts are known; answer once, or tick "always"). */

const card: React.CSSProperties = { background: 'var(--sg-surface)', border: '1px solid var(--sg-line)', borderRadius: 8, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12 };
const lbl: React.CSSProperties = { fontSize: 12, color: 'var(--sg-muted)', textTransform: 'uppercase', letterSpacing: '.02em' };
const btn: React.CSSProperties = { padding: '9px 14px', borderRadius: 6, border: '1px solid var(--sg-line-2)', background: 'var(--sg-surface)', fontWeight: 500, minHeight: 44, font: 'inherit', cursor: 'pointer' };
const primary: React.CSSProperties = { ...btn, background: colors.vein, color: 'var(--sg-surface)', borderColor: colors.vein };
const pill: React.CSSProperties = { display: 'inline-block', padding: '2px 8px', borderRadius: 999, fontSize: 12, fontWeight: 500 };
const mono: React.CSSProperties = { fontFamily: "'IBM Plex Mono', monospace", fontSize: 13 };

function WaitingPill({ on }: { on: HeldRow['waitingOn'] }) {
  const hot = on === 'you';
  return <span style={{ ...pill, background: hot ? 'var(--sg-danger-bg)' : 'var(--sg-pill)', color: hot ? 'var(--sg-danger)' : 'var(--sg-muted-2)' }}>Waiting on: {on === 'you' ? 'you' : on}</span>;
}

/** Ruling 27 Nov 2026: every held order carries "Propose…", which opens the
 * proposal form on the Batches page filled in for that order — the same act
 * as the batch page's "Propose a short run", one click from here. */
function ProposeLink({ row }: { row: HeldRow }) {
  if (!row.orderId) return null;
  return (
    <Link to={proposeHref('order', row.orderId)} style={{ color: colors.vein, fontSize: 13, fontWeight: 500 }} data-testid="propose-for-order" title={`Opens the proposal form on the Proposals page, filled in for ${row.order}`}>
      Propose…
    </Link>
  );
}

/** Bead e845 (Clayton, 15 Dec 2026): the order a Held row opens — the queue
 * hold's order, or a written Taylor line's; none for a line not yet written,
 * and none for a read-only sign-in (the order page is not its to read). */
function heldRowHref(row: HeldRow, readOnly: boolean): string | null {
  if (readOnly) return null;
  const orderId = row.orderId ?? row.poolUpload?.orderId ?? null;
  return orderId ? `/production/orders/${orderId}` : null;
}

function FactRow({ row, onFetchNow, fetching, readOnly = false, onAnswered, onPoolArtAdded }: { row: HeldRow; onFetchNow: () => void; fetching: boolean; readOnly?: boolean; onAnswered?: () => void | Promise<void>; onPoolArtAdded?: (sentence: string) => void | Promise<void> }) {
  const navigate = useNavigate();
  const href = heldRowHref(row, readOnly);
  const open = rowOpenProps(href, navigate);
  return (
    <div data-testid="held-fact-row" onClick={open.onClick} data-row-href={open['data-row-href']} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr) 80px 170px', gap: 16, alignItems: 'baseline', padding: '10px 0', borderBottom: '1px solid var(--sg-surface-3)', ...open.style }}>
      <div>
        <div style={{ fontWeight: 500 }} data-testid="held-title">{row.title}</div>
        <div style={{ fontSize: 13 }} data-testid="held-next-step">{row.nextStep}</div>
        {row.inDocketManager ? <div style={{ fontSize: 13, color: 'var(--sg-muted)' }} data-testid="held-in-docketmanager">{row.inDocketManager}</div> : null}
        <div style={{ display: 'flex', gap: 12, alignItems: 'baseline' }}>
          {href ? (
            <Link to={href} style={{ ...mono, color: colors.vein }} data-testid="held-order-link" title={`Open order ${row.order}`}>
              {row.order}
            </Link>
          ) : (
            <span style={mono}>{row.order}</span>
          )}
          {readOnly ? null : <ProposeLink row={row} />}
        </div>
        <div style={{ color: 'var(--sg-muted)', fontSize: 13 }}>{row.summary}</div>
        <PathStrip path={row.path} compact testId="held-row-path" />
      </div>
      <div style={{ fontSize: 14 }}>{row.detail}</div>
      <div style={{ ...mono, color: row.ageSeconds > 2 * 86400 ? 'var(--sg-danger)' : undefined }}>{ageText(row.ageSeconds)}</div>
      <div style={{ fontSize: 13, color: 'var(--sg-muted)' }}>
        {row.clears} ·{' '}
        {/* h4ul (12 Dec 2026): a row no pull can fix (poolUpload, #475) offers Add art only; fetching it again cannot bring the file. */}
        {readOnly ? null : row.taylorLineId && !row.poolUpload ? (
          <button type="button" onClick={onFetchNow} disabled={fetching} style={{ all: 'unset', color: colors.vein, cursor: 'pointer', textDecoration: 'underline' }}>
            {fetching ? 'fetching…' : 'fetch now'}
          </button>
        ) : row.reason === 'awaiting_proof' && row.orderId ? (
          // D4 (5 Dec 2026): the order's own page, where the proof is shown.
          <Link to={`/production/orders/${row.orderId}`} style={{ color: colors.vein }} data-testid="proof-open-order">
            open the order
          </Link>
        ) : null}
      </div>
      {/* Held facts (7 Dec 2026, item 5): a written line's missing art is uploaded here. */}
      {!readOnly && row.reason === 'art_missing' && row.unitId && row.holdId && onAnswered ? (
        <div style={{ gridColumn: '1 / -1' }} data-row-open="ignore">
          <HeldFactAnswer reason="art_missing" unitId={row.unitId} holdId={row.holdId} onAnswered={onAnswered} />
        </div>
      ) : null}
      {/* Clayton, 11 Dec 2026 (17:07): a Taylor pool line whose art no pull can bring takes staff's file, as line art on its written order line. */}
      {!readOnly && row.poolUpload && onPoolArtAdded ? (
        <div style={{ gridColumn: '1 / -1' }} data-row-open="ignore">
          <PoolArtUpload orderId={row.poolUpload.orderId} lineItemId={row.poolUpload.lineItemId} onAdded={onPoolArtAdded} />
        </div>
      ) : null}
    </div>
  );
}

function EvidenceTable({ suggestion }: { suggestion: SpecSuggestion | null }) {
  const rows: { what: string; says: string; stock: string }[] = [];
  if (suggestion?.library) rows.push({ what: 'Library', says: `row in force, source ${suggestion.library.source}`, stock: suggestion.library.value });
  for (const h of suggestion?.history ?? []) for (const e of h.evidence) rows.push({ what: evidenceName(e), says: e.detail, stock: e.stock });
  for (const p of suggestion?.proposals ?? []) rows.push({ what: 'Docket says', says: `proposed from ${p.evidence[0]?.detail ?? 'an item code'} (hint)`, stock: p.value });
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '150px minmax(0, 1fr) 110px', gap: '8px 16px', fontSize: 14, alignItems: 'baseline' }}>
      <div style={lbl}>Evidence</div>
      <div style={lbl}>What it says</div>
      <div style={lbl}>Stock</div>
      {rows.length ? (
        rows.map((r, i) => (
          <EvidenceCells key={i} {...r} />
        ))
      ) : (
        <div style={{ gridColumn: '1 / -1', color: 'var(--sg-muted)' }}>No evidence yet for this product: nothing of the customer's, no matching description, no Docket code.</div>
      )}
    </div>
  );
}

function EvidenceCells({ what, says, stock }: { what: string; says: string; stock: string }) {
  const cell: React.CSSProperties = { padding: '6px 0', borderBottom: '1px solid var(--sg-surface-3)' };
  return (
    <>
      <div style={cell}>{what}</div>
      <div style={cell}>{says}</div>
      <div style={{ ...cell, ...mono }}>{stock || '—'}</div>
    </>
  );
}

function evidenceName(e: StockEvidence): string {
  if (e.kind === 'prior_units') return 'Ran before';
  if (e.kind === 'customer_products') return 'Same customer';
  if (e.kind === 'description_tokens') return 'Description';
  if (e.kind === 'person_note') return 'A person';
  return e.kind;
}

function DecisionCard({
  row,
  suggestion,
  settings,
  onAnswer,
  onAlwaysSplit,
  onSplitOnce,
  onReleased,
  busy,
}: {
  row: HeldRow;
  suggestion: SpecSuggestion | null;
  settings: ProductionSettings | null;
  onAnswer: (stock: string, evidence: StockEvidence[]) => void;
  onAlwaysSplit: (on: boolean) => void;
  onSplitOnce: () => void;
  onReleased: () => void | Promise<void>;
  busy: boolean;
}) {
  const evidence = useMemo(() => {
    const all: StockEvidence[] = [];
    for (const h of suggestion?.history ?? []) all.push(...h.evidence);
    return all;
  }, [suggestion]);
  const leading = suggestion?.leading_value ?? null;
  const [other, setOther] = useState('');
  return (
    <div style={card} data-testid={`decision-${row.reason}`}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'baseline' }}>
        <span style={{ fontWeight: 600 }} data-testid="held-title">{row.title}</span>
        <span style={mono}>{row.order}</span>
        <ProposeLink row={row} />
        <span style={{ color: 'var(--sg-muted)', fontSize: 14 }}>
          {row.summary} · received {ageText(row.ageSeconds)} ago
        </span>
        <span style={{ marginLeft: 'auto' }}>
          <WaitingPill on={row.waitingOn} />
        </span>
      </div>
      <div style={{ fontSize: 14 }} data-testid="held-next-step">{row.nextStep}</div>
      {row.inDocketManager ? <div style={{ fontSize: 13, color: 'var(--sg-muted)' }} data-testid="held-in-docketmanager">{row.inDocketManager}</div> : null}
      <PathStrip path={row.path} compact testId="held-decision-path" />
      {row.reason === 'stock_unknown' ? (
        <>
          <div style={{ fontSize: 14 }}>
            This product has never been through a batch, so its stock is not in the library. Here is what the evidence says — pick one, or type another. Your answer is remembered for this product.
          </div>
          <EvidenceTable suggestion={suggestion} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            {stockChoices(leading).map((stock, i) => (
              <button key={stock} type="button" disabled={busy} onClick={() => onAnswer(stock, evidence)} style={i === 0 && leading ? primary : btn}>
                {i === 0 && leading ? `${stock} — answer and place it` : stock}
              </button>
            ))}
            <span style={{ color: 'var(--sg-muted)' }}>or</span>
            <input aria-label="Another stock" value={other} onChange={(e) => setOther(e.target.value)} placeholder="another stock" style={{ padding: '9px 10px', border: '1px solid var(--sg-line-2)', borderRadius: 6, font: 'inherit', minHeight: 44, width: 160 }} />
            <button type="button" disabled={busy || !other.trim()} onClick={() => onAnswer(other.trim(), evidence)} style={btn}>
              Use it
            </button>
            <RequiredHint when={!busy && !other.trim()} testId="other-stock-hint">Type another stock to use it.</RequiredHint>
          </div>
          <div style={{ fontSize: 13, color: 'var(--sg-muted)' }}>
            One press: the stock is written to the library as your assertion (with these evidence rows attached), the hold closes, and the line is placed. Next time this product arrives there is no hold.
          </div>
        </>
      ) : row.reason === 'stock_mixed' || row.reason === 'exceeds_capacity' ? (
        <>
          <div style={{ fontSize: 14 }}>
            {row.reason === 'stock_mixed'
              ? "The order can't gang whole because its lines need two stocks. With split when unplaceable on, it goes to one batch per stock and ships when both are done."
              : 'One line bigger than a batch. With split when unplaceable on, it fills a batch of its own and the remainder goes to the open batch of that stock; either way the shipment is one order and ships when both parts are done.'}
          </div>
          {row.detail ? <div style={{ ...mono, color: 'var(--sg-muted)' }}>{row.detail}</div> : null}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <button type="button" disabled={busy || !row.unitId || !row.holdId} onClick={onSplitOnce} style={primary} data-testid="split-once" title="This order only; the shop rule below stays as it is">
              {row.reason === 'stock_mixed' ? 'Split by stock' : 'Own batch + the remainder into the open one'}
            </button>
            {/* D5 (5 Dec 2026): no dead button — leaving it held needs no press. */}
            <span data-testid="leave-held-words" style={{ fontSize: 14, color: 'var(--sg-muted)' }}>
              {row.reason === 'stock_mixed' ? 'Or keep it whole: it stays held until its stocks are answered.' : 'Or leave it held: nothing changes.'}
            </span>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
              <input type="checkbox" checked={Boolean(settings?.split_when_unplaceable)} disabled={busy || !settings} onChange={(e) => onAlwaysSplit(e.target.checked)} />
              {row.reason === 'stock_mixed' ? 'Always split mixed-stock orders (shop setting)' : 'Always split oversize orders (shop setting)'}
            </label>
          </div>
        </>
      ) : row.reason === 'needs_price' && row.unitId && row.holdId ? (
        <PriceAnswer unitId={row.unitId} holdId={row.holdId} onAnswered={onReleased} />
      ) : isFactReason(row.reason) && row.unitId && row.holdId ? (
        <>
          {row.detail ? <div style={{ ...mono, color: 'var(--sg-muted)' }}>{row.detail}</div> : null}
          <HeldFactAnswer reason={row.reason} unitId={row.unitId} holdId={row.holdId} onAnswered={onReleased} />
        </>
      ) : row.reason === 'person_hold' && row.unitId && row.holdId ? (
        // Floor walk 4 Dec 2026 (F5): a person's hold says what, who, when,
        // the step, and the way out, with Release right here.
        <HeldNotice unitId={row.unitId} name={row.order ? `order ${row.order}` : 'this batch'} holds={[personHoldOf(row)]} canRelease onReleased={onReleased} testId="held-person-notice" />
      ) : (
        <div style={{ fontSize: 14, color: 'var(--sg-muted)' }}>
          {row.detail ?? row.clears}
          {row.orderId ? (
            <>
              {' · '}
              <Link to={`/production/orders/${row.orderId}`} style={{ color: colors.vein }} data-testid="decision-open-order">
                answer it on the order
              </Link>
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}

/** D7 (5 Dec 2026): what a Taylor pull did, in a sentence; never its id. */
export function pullResultText(pull: Pick<TaylorPull, 'status' | 'orders_seen'>): string {
  const n = pull.orders_seen;
  if (pull.status === 'ok') return `The Taylor pull finished: ${n} order${n === 1 ? '' : 's'} read.`;
  if (pull.status === 'warning') return `The Taylor pull finished with a warning: ${n} order${n === 1 ? '' : 's'} read; staff were told what to check.`;
  if (pull.status === 'session_expired') return 'The Taylor sign-in has expired, so nothing was fetched. A new Taylor session has to be relayed before the next pull.';
  if (pull.status === 'failed') return 'The Taylor pull failed, so nothing was fetched. Try again; if it keeps failing, tell Teaky support.';
  return 'The Taylor pull is still running. Its result shows here and on All Channel Orders when it ends.';
}

/** Read a run back every few seconds until it ends, for up to two minutes. */
export async function followPull(start: TaylorPull, read: (id: string) => Promise<TaylorPull>, waitMs = 3000, tries = 40, sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))): Promise<TaylorPull> {
  let pull = start;
  for (let i = 0; i < tries && pull.status === 'running'; i += 1) {
    await sleep(waitMs);
    pull = await read(pull.id);
  }
  return pull;
}

/** A person's hold as the notice reads it: the station detail parsed into
 * the step, who and the note; any other detail is the note itself. */
export function personHoldOf(row: HeldRow, now: Date = new Date()): OpenHold {
  const parsed = parseStationDetail(row.detail);
  return {
    hold_id: row.holdId ?? '',
    reason: row.reason,
    why: parsed?.why ?? row.detail ?? '',
    opened_by: parsed?.by ?? null,
    opened_at: new Date(now.getTime() - row.ageSeconds * 1000).toISOString(),
    step: parsed?.step ?? null,
    line_item_id: null,
    order_id: row.orderId,
    order_ref: null,
  };
}

/** Blocked-write design note (12 Dec 2026): Taylor lines the pull could not
 * write (the writer refused them, or the write raised; never Taylor's own
 * stop). Nothing in Teaky acts on them yet, so every sign-in sees the same
 * words and no button. The id is the anchor All Channel Orders links to. */
function WriteBlockedSection({ rows }: { rows: TaylorWriteBlockedRow[] }) {
  return (
    <section style={card} id={WRITE_BLOCKED_ANCHOR} aria-labelledby="held-not-written" data-testid="held-write-blocked">
      <div>
        <h2 id="held-not-written" style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>Not written to an order</h2>
        <div style={{ color: 'var(--sg-muted)', fontSize: 14 }}>Taylor lines the pull could not write to an order. Each row says why. Nothing in Teaky can act on them yet.</div>
      </div>
      {rows.map((row) => (
        <div key={row.key} data-testid="held-write-blocked-row" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr) 80px', gap: 16, alignItems: 'baseline', padding: '10px 0', borderBottom: '1px solid var(--sg-surface-3)' }}>
          <div style={mono}>{writeBlockedLabel(row)}</div>
          <div style={{ fontSize: 14 }} data-testid="held-write-blocked-sentence">{writeBlockedSentence(row)}</div>
          <div style={{ ...mono, color: row.ageSeconds > 2 * 86400 ? 'var(--sg-danger)' : undefined }}>{ageText(row.ageSeconds)}</div>
        </div>
      ))}
    </section>
  );
}

/** The shadow_reader's view of the queue itself (dispatch 16 Nov 2026, item 5):
 * every unit with its ticket code, who it bills to and open holds, and the holds by
 * reason — what GET /release-units/queue returns, nothing added, no action. */
function ReadOnlyHeld({ entries, byReason }: { entries: HeldQueueEntry[]; byReason: [string, number][] }) {
  return (
    <section style={card} aria-labelledby="held-queue" data-testid="read-only-held">
      <div>
        <h2 id="held-queue" style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>The queue, as returned</h2>
        <div style={{ color: 'var(--sg-muted)', fontSize: 14 }}>
          {entries.length} unit{entries.length === 1 ? '' : 's'} · holds by reason:{' '}
          {byReason.length ? byReason.map(([reason, n]) => `${reasonMeta(reason).title} ${n}`).join(' · ') : 'none'}
        </div>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 14 }}>
          <thead>
            <tr>
              {['Unit', 'Ticket code', 'Bills to', 'Order', 'State', 'Age', 'Open holds'].map((h) => (
                <th key={h} style={{ textAlign: 'left', fontSize: 12, color: 'var(--sg-muted)', padding: '8px 10px', borderBottom: '1px solid var(--sg-line-3)', textTransform: 'uppercase', letterSpacing: '.02em' }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.unit_id} data-testid="queue-row">
                <td style={{ ...mono, padding: '8px 10px', borderBottom: '1px solid var(--sg-surface-3)' }}>{e.reference}</td>
                <td style={{ ...mono, padding: '8px 10px', borderBottom: '1px solid var(--sg-surface-3)' }}>{e.scan_code || '—'}</td>
                <td style={{ padding: '8px 10px', borderBottom: '1px solid var(--sg-surface-3)' }}>{billsToName(e) || '—'}</td>
                <td style={{ padding: '8px 10px', borderBottom: '1px solid var(--sg-surface-3)' }}>
                  <div style={mono}>{e.order_number ?? '—'}</div>
                  {inDocketManagerWords(e) ? (
                    <div style={{ fontSize: 13, color: 'var(--sg-muted)' }} data-testid="queue-row-in-docketmanager">
                      {inDocketManagerWords(e)}
                    </div>
                  ) : null}
                </td>
                <td style={{ padding: '8px 10px', borderBottom: '1px solid var(--sg-surface-3)' }}>
                  <div>{releaseStateWords(e.release_state) || 'Held'}</div>
                  <PathStrip path={e.path} compact testId="queue-row-path" />
                </td>
                <td style={{ ...mono, padding: '8px 10px', borderBottom: '1px solid var(--sg-surface-3)' }}>{ageText(e.age_seconds)}</td>
                <td style={{ padding: '8px 10px', borderBottom: '1px solid var(--sg-surface-3)' }}>{e.open_holds.map((h) => reasonMeta(h.reason).title).join(', ') || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function HeldPage({ readOnly = isShadowReader() }: { readOnly?: boolean } = {}) {
  const [entries, setEntries] = useState<HeldQueueEntry[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [taylor, setTaylor] = useState<TaylorPoolLine[]>([]);
  const [settings, setSettings] = useState<ProductionSettings | null>(null);
  const [suggestions, setSuggestions] = useState<Record<string, SpecSuggestion>>({});
  const [error, setError] = useState<string | null>(null);
  const [pullNote, setPullNote] = useState<string | null>(null);
  const [noRole, setNoRole] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Rev 48 walk (30 Nov 2026), item 2: the page never says "0 · 0" before it has read anything.
  const [loading, setLoading] = useState(true);
  // Rev 48 walk (30 Nov 2026), item 3: `?batch=<unit id>` shows the held lines of
  // one batch only — the batch page's "N of M lines have art" sentence lands here.
  const location = useLocation();
  const batchParam = new URLSearchParams(location.search).get('batch');
  const [batch, setBatch] = useState<BatchPage | null>(null);
  const [batchMissing, setBatchMissing] = useState(false);
  // The note (batch-state-one-answer): the heading's "Orders held" is the server's count, one definition with
  // All Channel Orders and Batches; this page never counts held for itself.
  const [heldCounts, setHeldCounts] = useState<HeldCounts | null>(null);

  // A shadow_reader (dispatch 16 Nov 2026, item 5) may read the queue, the batches and the pool, nothing else:
  // the orders list, the settings and the suggestions are not fetched for it, and no action is offered.
  const load = useCallback(async () => {
    const [q, o, t, b] = await Promise.all([
      listHeldQueue(),
      readOnly ? Promise.resolve([] as Order[]) : listPrinterOrders(),
      listTaylorPool().catch(() => [] as TaylorPoolLine[]),
      batchParam ? getBatchPage(batchParam).catch(() => null) : Promise.resolve(null),
    ]);
    setEntries(q);
    setOrders(o);
    setTaylor(t);
    setBatch(b);
    setBatchMissing(Boolean(batchParam) && b === null);
    // Clayton's word (8 Dec 2026): a read-only sign-in sees the held counts too.
    setHeldCounts(
      await Promise.resolve()
        .then(() => getHeldCounts())
        .catch(() => null),
    );
  }, [readOnly, batchParam]);

  useEffect(() => {
    load()
      .catch((e: unknown) => (isNoFloorRole(e) ? setNoRole(true) : setError(loadFailureText(e, 'Could not load the held lines'))))
      .finally(() => setLoading(false));
    if (readOnly) return;
    getProductionSettings()
      .then(setSettings)
      .catch(() => setSettings(null));
  }, [load, readOnly]);

  // The batch's lines name their orders (id and PO); a held entry or a pool line outside them is not shown.
  const scope = useMemo(() => (batch ? { orderIds: new Set(batch.lines.map((l) => l.order_id)), refs: new Set(batch.lines.map((l) => l.order_ref)) } : null), [batch]);
  const scopedEntries = useMemo(() => (scope ? entries.filter((e) => Boolean(e.source_order_id) && scope.orderIds.has(e.source_order_id as string)) : entries), [entries, scope]);
  const scopedTaylor = useMemo(() => (scope ? taylor.filter((l) => scope.refs.has(l.po)) : taylor), [taylor, scope]);
  const lists = useMemo(() => splitHeld(scopedEntries, orders, scopedTaylor), [scopedEntries, orders, scopedTaylor]);

  // All Channel Orders' "Not written · on Held" lands on the section once it is drawn.
  const hasWriteBlocked = lists.taylorWriteBlocked.length > 0;
  useEffect(() => {
    if (!loading && hasWriteBlocked && location.hash === `#${WRITE_BLOCKED_ANCHOR}`) document.getElementById(WRITE_BLOCKED_ANCHOR)?.scrollIntoView?.({ block: 'start' });
  }, [loading, hasWriteBlocked, location.hash]);

  useEffect(() => {
    if (readOnly) return;
    for (const row of lists.needsDecision) {
      if (row.reason === 'stock_unknown' && row.productKey && !(row.productKey in suggestions)) {
        getSpecSuggestion(row.productKey, { portalId: row.portalId, description: row.description })
          .then((s) => setSuggestions((prev) => ({ ...prev, [row.productKey as string]: s })))
          .catch(() => undefined);
      }
    }
  }, [lists.needsDecision, suggestions, readOnly]);

  const byReason = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of scopedEntries) for (const h of e.open_holds) counts.set(h.reason, (counts.get(h.reason) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [scopedEntries]);

  async function answer(row: HeldRow, stock: string, evidence: StockEvidence[]) {
    if (!row.unitId || !row.holdId) return;
    setBusy(row.key);
    setNotice(null);
    try {
      await clearUnitHold(row.unitId, row.holdId, onePressResolution(stock, evidence));
      setNotice(`${row.order}: stock ${stock} written to the library as your assertion; the hold is closed.`);
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'The answer was refused');
    } finally {
      setBusy(null);
    }
  }

  async function splitOnce(row: HeldRow) {
    if (!row.unitId || !row.holdId) return;
    setBusy(row.key);
    setNotice(null);
    try {
      await splitHoldOnce(row.unitId, row.holdId, { evidence_kind: 'other', evidence_note: `Split once from Held — ${row.reason === 'stock_mixed' ? 'one batch per stock' : 'own batch plus the remainder'}; the shop rule unchanged`, answer: 'split once' });
      setNotice(`${row.order}: split once — its lines are placed; the shop rule is unchanged.`);
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'The split was refused');
    } finally {
      setBusy(null);
    }
  }

  async function alwaysSplit(on: boolean) {
    if (!settings) return;
    setBusy('settings');
    try {
      setSettings(await updateProductionSettings({ ...settings, split_when_unplaceable: on }));
      setNotice(on ? 'Shop setting written: mixed-stock and oversize orders split from now on.' : 'Shop setting written: orders stay whole; the planner holds them.');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'The setting was refused');
    } finally {
      setBusy(null);
    }
  }

  async function fetchNow(row: HeldRow) {
    if (!row.taylorLineId) return;
    setBusy(row.key);
    setPullNote(null);
    try {
      // Fix C (Clayton, 6 Dec 2026): this line's art only, never a pull of
      // the whole window; the answer says what happened.
      const result = await fetchTaylorLineArt(row.taylorLineId);
      setPullNote(result.sentence);
      await load();
    } catch (e: unknown) {
      setPullNote(e instanceof Error ? e.message : 'The fetch was refused.');
    } finally {
      setBusy(null);
    }
  }

  // Clayton, 11 Dec 2026 (17:07): staff's art on a pool row. The row leaves
  // Held once its art is in, so the answer stays on the page, as Fetch now's does.
  async function poolArtAdded(sentence: string) {
    setPullNote(sentence);
    await load();
  }

  return (
    <ProductionLayout readOnly={readOnly}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 16 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>Held</h1>
        <PageSentence page="held" />
        {loading ? (
          <span style={{ color: 'var(--sg-muted)', fontSize: 14 }} data-testid="held-loading">
            Reading the held lines…
          </span>
        ) : (
          <span style={{ color: 'var(--sg-muted)', fontSize: 14 }} data-testid="held-counts">
            {heldCounts ? `${heldCounts.orders} ${heldCounts.orders === 1 ? 'order' : 'orders'} held · ` : ''}{lists.counts.fact} waiting for a fact (clear themselves) · {lists.counts.onYou} waiting on you · {lists.counts.onRule} waiting on a rule
          </span>
        )}
      </div>
      {error ? <ActionResult kind="refused">{error}</ActionResult> : null}
      {noRole ? <NoFloorRole /> : null}
      {taylorStoppedLine(lists.taylorStopped) ? (
        // Fable on fe #193: a stopped Taylor PO is never written and needs nothing; one line, not rows.
        <div style={{ fontSize: 14, color: 'var(--sg-muted)' }} data-testid="held-taylor-stopped">
          {taylorStoppedLine(lists.taylorStopped)}{' '}
          <Link to="/production/orders" style={{ color: colors.vein }}>See them on All Channel Orders</Link>
        </div>
      ) : null}
      {notice ? <ActionResult kind="done">{notice}</ActionResult> : null}
      {batchParam ? (
        <div style={{ fontSize: 14, color: 'var(--sg-muted)' }} data-testid="held-batch-filter">
          {batch ? (
            <>
              The held lines of batch <span style={mono}>{batch.summary.batch_number}</span> only ({scopedEntries.length} of {entries.length} held) ·{' '}
              <Link to={`/production/batches/${batchParam}`} style={{ color: colors.vein }}>Back to the batch</Link> ·{' '}
              <Link to="/production/held" style={{ color: colors.vein }}>Show all held</Link>
            </>
          ) : batchMissing ? (
            <>
              That batch could not be read; showing everything held. <Link to="/production/held" style={{ color: colors.vein }}>Show all held</Link>
            </>
          ) : (
            'Reading the batch…'
          )}
        </div>
      ) : null}

      {readOnly && !loading ? (
        <ReadOnlyHeld entries={scopedEntries} byReason={byReason} />
      ) : null}

      {loading ? null : (
      <>
      <section style={card} aria-labelledby="held-facts">
        <div>
          <h2 id="held-facts" style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>Waiting for a fact</h2>
          {pullNote ? (
            <div role="status" data-testid="pull-result" style={{ fontSize: 14, fontWeight: 500 }}>
              {pullNote}
            </div>
          ) : null}
          <div style={{ color: 'var(--sg-muted)', fontSize: 14 }}>Nobody decides these. They clear the moment the thing arrives; the age is the only thing to watch.</div>
        </div>
        {lists.waitingForFact.length ? lists.waitingForFact.map((row) => <FactRow key={row.key} row={row} readOnly={readOnly} fetching={busy === row.key} onFetchNow={() => fetchNow(row)} onAnswered={load} onPoolArtAdded={poolArtAdded} />) : <div style={{ color: 'var(--sg-muted)' }}>Nothing is waiting for a fact.</div>}
      </section>

      <section aria-labelledby="held-decisions" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <h2 id="held-decisions" style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>Needs a decision</h2>
          <div style={{ color: 'var(--sg-muted)', fontSize: 14 }}>The facts are known; the shop has to choose. Answer once, or tick "always" and it never asks again.</div>
        </div>
        {lists.needsDecision.length ? (
          lists.needsDecision.map((row) =>
            readOnly ? (
              <div key={row.key} style={card} data-testid={`held-${row.reason}`}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'baseline' }}>
                  <span style={{ fontWeight: 600 }} data-testid="held-title">{row.title}</span>
                  <span style={mono}>{row.order}</span>
                  <span style={{ color: 'var(--sg-muted)', fontSize: 14 }}>{row.summary} · received {ageText(row.ageSeconds)} ago</span>
                  <span style={{ marginLeft: 'auto' }}>
                    <WaitingPill on={row.waitingOn} />
                  </span>
                </div>
                <div style={{ fontSize: 14 }} data-testid="held-next-step">{row.nextStep}</div>
                {row.detail ? <div style={{ ...mono, color: 'var(--sg-muted)' }}>{row.detail}</div> : null}
              </div>
            ) : (
              <DecisionCard key={row.key} row={row} suggestion={row.productKey ? suggestions[row.productKey] ?? null : null} settings={settings} busy={busy === row.key || busy === 'settings'} onAnswer={(stock, evidence) => answer(row, stock, evidence)} onAlwaysSplit={alwaysSplit} onSplitOnce={() => splitOnce(row)} onReleased={load} />
            ),
          )
        ) : (
          <div style={{ color: 'var(--sg-muted)' }}>Nothing needs a decision.</div>
        )}
      </section>
      {hasWriteBlocked ? <WriteBlockedSection rows={lists.taylorWriteBlocked} /> : null}
      </>
      )}
      {/* One home (overnight dispatch 26 Nov 2026, item 3): proposals are made and decided on the Batches page and each batch's page; this page points there. */}
      <div style={{ fontSize: 14, color: 'var(--sg-muted)' }} data-testid="proposals-elsewhere">
        Proposals for these orders are made and decided on the <Link to={approvalHref('order')} style={{ color: 'inherit', fontWeight: 500 }}>Proposals page</Link>; "Propose…" on an order opens the form there, filled in for it.
      </div>
      <div style={{ fontSize: 13, color: 'var(--sg-muted)' }}>
        A hold is never silent: each one says who it waits on and how old it is, and anything older than 2 days shows on the staff notices. Answers write back — the library, the shop setting, or the decision on the order — so the same question is not asked twice.
      </div>
    </ProductionLayout>
  );
}
