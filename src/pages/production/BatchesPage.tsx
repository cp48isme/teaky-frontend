import { shopDay } from '../../lib/shopTime';
import { useShopTimezone } from '../../contexts/ShopTimezoneContext';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useMyShops } from '../../hooks/useMyShops';
import { sessionKey } from '../../api/client';
import { NoFloorRole } from '../../components/production/ShopRefusal';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { getProductionSettings, listBatches, markHalfBatch } from '../../api/production';
import MarkDoneDialog, { markedDoneText } from '../../components/production/MarkDoneDialog';
import { listShopTags } from '../../api/orders';
import type { HeldQueueEntry } from '../../types/releaseUnit';
import BatchesTable from '../../components/production/BatchesTable';
import PathStrip from '../../components/production/PathStrip';
import HeldNotice from '../../components/production/HeldNotice';
import { BATCH_FILTERS, DEFAULT_BATCH_FILTER, billsToNames, filterLabel, shownBy, stateTone, stateWords, takesLines } from '../../lib/batchState';
import { getHeldCounts } from '../../api/releaseUnits';
import { HALF_CAPACITY, HALF_SHEETS, batchWaitingOverride, halfBatchOffered, nextToPush, offeredBatchActions } from '../../lib/batchActions';
import ProductionSearch from '../../components/production/ProductionSearch';
import { matchesSearch } from '../../lib/productionSearch';
import { hiddenByFilters, sortBatches, type SortKey } from '../../lib/batchesList';
import { cycleTag, EMPTY_TAG_FILTER, passesTagFilter, tagMode, tagUniverse, type TagFilter } from '../../lib/tags';
import { readViewPreference, resolveView, writeViewPreference, type ProductionView } from '../../lib/productionView';
import ProductionLayout, { colors } from '../../components/production/ProductionLayout';
import { ageText, slotStrip } from '../../lib/production';
import PlaceWaitingNow from '../../components/production/PlaceWaitingNow';
import { channelLabel } from './AllChannelOrdersPage';
import { canReopenBatches, currentUserId, isShadowReader } from '../../lib/roles';
import { isNoFloorRole, loadFailureText } from '../../lib/productionAccess';
import { type ProposalTarget } from '../../components/production/ProposalsPanel';
import { useProposalsWaiting } from '../../components/production/ProductionLayout';
import type { BatchListFilter, BatchSummary, HeldCounts, MarkDoneResult } from '../../types/production';
import ActionResult from '../../components/production/ActionResult';
import PageSentence from '../../components/PageSentence';
import ClosedToPlacement from '../../components/production/ClosedToPlacement';
import PushedAloneWaiting from '../../components/production/PushedAloneWaiting';

/** Board 2: a batch is 24 slots on one stock. The strip shows what is
 * filled, what the fill advice could fill now, and what stays blank; nothing
 * pushes out without the confirmation screen. */

const SLOT: Record<'filled' | 'fill' | 'blank', React.CSSProperties> = {
  filled: { background: colors.leaf },
  fill: { background: 'var(--sg-warn-strong)' },
  blank: { background: 'var(--sg-line)', border: '1px dashed var(--sg-line-2)' },
};

export function SlotStrip({ used, fillable, capacity, gap = 3 }: { used: number; fillable: number; capacity: number; gap?: number }) {
  const strip = slotStrip(used, fillable, capacity);
  const fill = strip.filter((s) => s === 'fill').length;
  const blank = strip.filter((s) => s === 'blank').length;
  const label = used >= capacity ? `${capacity} positions, all filled` : `${capacity} positions: ${used} filled, ${fill} fillable, ${blank} empty`;
  return (
    <div role="img" aria-label={label} data-testid="slot-strip" style={{ display: 'grid', gridTemplateColumns: `repeat(${capacity}, minmax(0, 1fr))`, gap }}>
      {strip.map((s, i) => (
        <div key={i} data-slot={s} style={{ height: 14, borderRadius: 2, ...SLOT[s] }} />
      ))}
    </div>
  );
}

/** Rev 48.1 walk (30 Nov 2026), item 2: a done batch's card says who marked
 * it done and when, in place of the oldest line (which no longer matters). */
export function markedDoneCardText(b: Pick<BatchSummary, 'marked_done_at' | 'marked_done_by_id' | 'marked_done_by_name'>, me: string | null, tz: string | null): string {
  if (!b.marked_done_at) return '';
  // Day before month, as the walk wrote it ("Marked done 30 Nov by Clayton"),
  // the shop's day; with no zone known the day is left out.
  const day = shopDay(b.marked_done_at, tz);
  const who = me && b.marked_done_by_id === me ? 'you' : b.marked_done_by_name || 'a colleague';
  return `Marked done ${day ? `${day} ` : ''}by ${who}`;
}

/** Fable's note (batch-state-one-answer, 7 Dec 2026): the card shows the
 * server's words for the batch's one state where the status pill was. */
function stateText(b: BatchSummary): { text: string; color?: string } {
  return { text: stateWords(b), color: stateTone(b) };
}

export default function BatchesPage({ readOnly = isShadowReader() }: { readOnly?: boolean } = {}) {
  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [noRole, setNoRole] = useState(false);
  // F11 (walk 4 Dec 2026): the counts name the session's own shop, never a stored one.
  const currentShop = useMyShops(sessionKey()).find((shop) => shop.current) ?? null;
  const [show, setShow] = useState<BatchListFilter>(DEFAULT_BATCH_FILTER);
  // The three held counts come from the server, one definition (the note); the chip reads "Batches held".
  const [heldCounts, setHeldCounts] = useState<HeldCounts | null>(null);
  // a26 (18 Nov 2026): cards or list — the shop's default, overridden by this browser's toggle.
  const [shopDefault, setShopDefault] = useState<ProductionView | null>(null);
  const [browserView, setBrowserView] = useState<ProductionView | null>(readViewPreference);
  const view = resolveView(shopDefault, browserView);
  const [tagFilter, setTagFilter] = useState<TagFilter>(EMPTY_TAG_FILTER);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; direction: 'asc' | 'desc' }>({ key: 'oldest', direction: 'desc' });
  const navigate = useNavigate();

  function chooseView(next: ProductionView) {
    writeViewPreference(next);
    setBrowserView(next);
  }

  // a27 item 1 (20 Nov 2026): a refused action shows its reason on the card it was pressed on, not only at the top of the page.
  const [cardRefusals, setCardRefusals] = useState<Record<string, string>>({});

  // Walk t09 (20 Nov 2026): Mark done sits in the card's actions beside Push out — the same two steps as the proposal (MarkDoneDialog): the reason, then a confirmation naming the batch.
  const [markingDone, setMarkingDone] = useState<BatchSummary | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const location = useLocation();
  useEffect(() => {
    // t10 d: a mark done applied elsewhere (the Held page's proposals, a batch's page) lands here with its notice.
    const carried = (location.state as { notice?: string } | null)?.notice;
    if (carried) setNotice(carried);
  }, [location.state]);

  async function markedDone(batch: BatchSummary, result: MarkDoneResult) {
    setMarkingDone(null);
    setNotice(markedDoneText(batch.batch_number, result));
    await loadBatches();
    // t10 d (23 Nov 2026): back to the Batches list — the default view, from the top.
    setShow(DEFAULT_BATCH_FILTER);
    window.scrollTo({ top: 0 });
  }

  async function halfBatch(batch: BatchSummary) {
    setCardRefusals((m) => (batch.unit_id in m ? Object.fromEntries(Object.entries(m).filter(([k]) => k !== batch.unit_id)) : m));
    try {
      await markHalfBatch(batch.unit_id);
      navigate(`/production/batches/${batch.unit_id}/push-out`);
    } catch (e: unknown) {
      const reason = e instanceof Error ? e.message : 'The half batch was refused';
      setError(reason);
      setCardRefusals((m) => ({ ...m, [batch.unit_id]: reason }));
    }
  }

  function loadBatches() {
    listBatches()
      .then(setBatches)
      .catch((e: unknown) => (isNoFloorRole(e) ? setNoRole(true) : setError(loadFailureText(e, 'Could not load the batches'))));
    // Clayton's word (8 Dec 2026): a read-only sign-in sees the held counts too.
    Promise.resolve()
      .then(() => getHeldCounts())
      .then(setHeldCounts)
      .catch(() => setHeldCounts(null));
  }
  useEffect(loadBatches, []);

  // The shop's tag list for the list rows' bulk editor (ruling 19 Nov 2026); staff only.
  const [shopTags, setShopTags] = useState<string[]>([]);
  useEffect(() => {
    if (readOnly) return;
    Promise.resolve()
      .then(() => listShopTags())
      .then((l) => setShopTags(l.tags))
      .catch(() => setShopTags([]));
  }, [readOnly]);

  useEffect(() => {
    // The shop's default is a production setting (staff-only); a reader who
    // cannot read it opens on cards, with the toggle still theirs.
    if (readOnly) return;
    getProductionSettings()
      .then((s) => setShopDefault(s.production_view ?? 'cards'))
      .catch(() => setShopDefault('cards'));
  }, [readOnly]);

  // Fable's note (batch-state-one-answer): every filter is the server's —
  // "Open" is states 9 to 11 (still open to the placer), the default view the
  // working set (5 to 11); a batch is in a filter when its row says so.
  const open = useMemo(() => batches.filter((b) => shownBy(b, 'open')), [batches]);
  const recordedOrPushed = useMemo(() => batches.filter((b) => shownBy(b, 'recorded_or_pushed')), [batches]);
  const bySection = useMemo(() => batches.filter((b) => shownBy(b, show)), [batches, show]);
  const batchesHeld = heldCounts?.batches ?? 0;
  const tags = useMemo(() => tagUniverse(batches.map((b) => b.tags)), [batches]);
  // Floor walk 4 Dec 2026 (F7): a batch-number box, and the cards keep the
  // list's order (oldest first by default; one tap sorts by number).
  const [numberFilter, setNumberFilter] = useState('');
  const matchesTyped = useCallback(
    (b: BatchSummary) => matchesSearch(search, [b.batch_number, b.scan_code, b.stock, b.oldest_line_ref, b.docket_number, ...(b.business_entities ?? []), ...(b.tags ?? [])]) && (!numberFilter.trim() || String(b.batch_number ?? '').startsWith(numberFilter.trim())),
    [search, numberFilter],
  );
  const shown = useMemo(
    () =>
      sortBatches(
        bySection.filter((b) => passesTagFilter(tagFilter, b.tags) && matchesTyped(b)),
        sort.key,
        sort.direction,
      ),
    [bySection, tagFilter, matchesTyped, sort],
  );
  // Item 5 (7 Dec 2026): a search names the filter hiding what it found.
  const hidden = useMemo(() => {
    const section = new Set(bySection.map((b) => b.unit_id));
    return hiddenByFilters({
      all: batches,
      searching: Boolean(search.trim() || numberFilter.trim()),
      matches: matchesTyped,
      inSection: (b) => section.has(b.unit_id),
      passesTags: (b) => passesTagFilter(tagFilter, b.tags),
      show: filterLabel(show),
    });
  }, [batches, bySection, search, numberFilter, matchesTyped, tagFilter, show]);
  const nextNumber = batches.reduce((m, b) => Math.max(m, b.batch_number), 0) + 1;
  // Fable on fe #202: "Next to push" goes on the oldest open batch whose
  // push the server would take; with none, no card carries the label.
  const featuring = (show === 'open' || show === DEFAULT_BATCH_FILTER) && sort.key === 'oldest';
  const featured = featuring ? nextToPush(shown) : undefined;
  const [first, ...rest] = featured ? [featured, ...shown.filter((b) => b !== featured)] : shown;
  // Fable on fe #189: when the filter is hiding the matches, that line says so; "No results" would contradict it.
  const emptyText = hidden ? '' : search.trim() ? `No results for "${search.trim()}"` : 'No batches to show.';
  // Proposals (dispatch 17–18 Nov 2026, item 1): every open batch is a target (a short run, mark done).
  // One home (overnight dispatch 26 Nov 2026, item 3): the held queue's orders are targets here too (push alone, void, mark done) — the panel left the Held page.
  // Rev 48 walk (30 Nov 2026), item 7: proposals have a page of their own; this
  // page shows one line, how many wait, and goes there.
  const waiting = useProposalsWaiting(!readOnly);

  return (
    <ProductionLayout readOnly={readOnly}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 16 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>Batches</h1>
        <PageSentence page="batches" />
        {!noRole ? (
          <span style={{ color: 'var(--sg-muted)', fontSize: 14 }} data-testid="batches-counts">
            {currentShop ? <span data-testid="batches-shop" style={{ color: 'var(--sg-ink)', fontWeight: 600 }}>{currentShop.name} · </span> : null}
            {open.length} open · {open.filter((b) => b.full).length} full and ready · next number {nextNumber}
          </span>
        ) : null}
        {batchesHeld ? (
          // Item 5 (7 Dec 2026): the chip toggles — a second tap goes back to the default view.
          // The note: "Batches held", the server's count (batches in state held).
          <button type="button" onClick={() => setShow((s) => (s === 'held' ? DEFAULT_BATCH_FILTER : 'held'))} aria-pressed={show === 'held'} data-testid="held-count" style={{ padding: '4px 10px', borderRadius: 999, border: '1px solid var(--sg-danger)', background: show === 'held' ? 'var(--sg-danger)' : 'var(--sg-surface)', color: show === 'held' ? 'var(--sg-surface)' : 'var(--sg-danger)', font: 'inherit', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
            {batchesHeld} {batchesHeld === 1 ? 'batch' : 'batches'} held
          </button>
        ) : null}
        <div role="group" aria-label="View" style={{ marginLeft: 'auto', display: 'flex', gap: 2, fontSize: 13 }} data-testid="view-toggle">
          {(['cards', 'list'] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => chooseView(v)}
              aria-pressed={view === v}
              style={{ padding: '6px 10px', border: '1px solid var(--sg-line-2)', background: view === v ? colors.stem : 'var(--sg-surface)', color: view === v ? 'var(--sg-surface)' : 'var(--sg-ink)', font: 'inherit', cursor: 'pointer', borderRadius: v === 'cards' ? '6px 0 0 6px' : '0 6px 6px 0' }}
            >
              {v === 'cards' ? 'Cards' : 'List'}
            </button>
          ))}
        </div>
        <label style={{ fontSize: 14, display: 'flex', gap: 8, alignItems: 'center' }}>
          Show
          <select value={show} onChange={(e) => setShow(e.target.value as BatchListFilter)} style={{ padding: '7px 10px', border: '1px solid var(--sg-line-2)', borderRadius: 6, background: 'var(--sg-surface)', font: 'inherit' }}>
            {BATCH_FILTERS.map((f) => (
              <option key={f.value} value={f.value}>{f.label}</option>
            ))}
          </select>
        </label>
        <ProductionSearch value={search} onChange={setSearch} />
        <input aria-label="Batch number" inputMode="numeric" value={numberFilter} onChange={(e) => setNumberFilter(e.target.value.replace(/\D/g, ''))} placeholder="Batch #" style={{ width: 90, padding: '7px 10px', border: '1px solid var(--sg-line-2)', borderRadius: 6, font: 'inherit' }} data-testid="batch-number-filter" />
        <div role="group" aria-label="Sort" style={{ display: 'flex', gap: 2, fontSize: 13 }} data-testid="sort-toggle">
          {([['oldest', 'Oldest first'], ['batch', 'Batch number']] as const).map(([key, label]) => (
            <button key={key} type="button" aria-pressed={sort.key === key} onClick={() => setSort({ key, direction: key === 'oldest' ? 'desc' : 'asc' })} style={{ padding: '6px 10px', border: '1px solid var(--sg-line-2)', background: sort.key === key ? colors.stem : 'var(--sg-surface)', color: sort.key === key ? 'var(--sg-surface)' : 'var(--sg-ink)', font: 'inherit', cursor: 'pointer', borderRadius: key === 'oldest' ? '6px 0 0 6px' : '0 6px 6px 0' }}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {tags.length ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', fontSize: 14 }} data-testid="tag-chips">
          <span style={{ color: 'var(--sg-muted)' }}>Tags</span>
          {tags.map((tag) => {
            const mode = tagMode(tagFilter, tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() => setTagFilter((f) => cycleTag(f, tag))}
                aria-pressed={mode !== null}
                data-mode={mode ?? 'off'}
                title={mode === null ? `Only ${tag}` : mode === 'include' ? `Hide ${tag}` : 'Clear'}
                style={{ padding: '4px 10px', border: '1px solid', borderRadius: 999, cursor: 'pointer', font: 'inherit', background: mode === 'include' ? colors.vein : mode === 'exclude' ? 'var(--sg-danger-bg-2)' : 'var(--sg-surface)', color: mode === 'include' ? 'var(--sg-surface)' : mode === 'exclude' ? 'var(--sg-danger)' : 'var(--sg-ink)', borderColor: mode === 'exclude' ? 'var(--sg-danger-line)' : 'var(--sg-line-2)', textDecoration: mode === 'exclude' ? 'line-through' : 'none' }}
              >
                {tag}
              </button>
            );
          })}
        </div>
      ) : null}
      {hidden ? (
        <div role="status" data-testid="hidden-by-filter" style={{ fontSize: 14, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <span>{hidden.text}</span>
          <button type="button" data-testid="hidden-by-filter-clear" onClick={() => { setShow('all'); setTagFilter(EMPTY_TAG_FILTER); }} style={{ padding: '4px 10px', border: '1px solid var(--sg-line-2)', borderRadius: 6, background: 'var(--sg-surface)', font: 'inherit', cursor: 'pointer' }}>
            Show them
          </button>
        </div>
      ) : null}
      {error ? <ActionResult kind="refused">{error}</ActionResult> : null}
      {notice ? <ActionResult kind="done">{notice}</ActionResult> : null}
      {markingDone ? <MarkDoneDialog batch={markingDone} onApplied={(result) => markedDone(markingDone, result)} onRefused={(reason) => { setMarkingDone(null); setError(reason); }} onCancel={() => setMarkingDone(null)} /> : null}
      {noRole ? <NoFloorRole /> : null}
      {!readOnly ? (
        <div style={{ fontSize: 14 }} data-testid="proposals-waiting-line">
          <Link to="/production/proposals" style={{ color: colors.vein, fontWeight: 500 }}>
            {waiting === 0 ? 'No proposals waiting →' : `${waiting} proposal${waiting === 1 ? '' : 's'} waiting →`}
          </Link>
        </div>
      ) : null}
      {/* Clayton's condition on Push alone (8 Dec 2026): auto-push never sends these; the card lists them for a person. */}
      <PushedAloneWaiting batches={batches} readOnly={readOnly} onPushOut={(b) => navigate(`/production/batches/${b.unit_id}/push-out`)} />
      {view === 'list' ? (
        <BatchesTable batches={shown} readOnly={readOnly} emptyText={emptyText} shopTags={shopTags} onTagsWritten={loadBatches} onReleased={loadBatches} sort={sort} onSort={(key) => setSort((s) => (s.key === key ? { key, direction: s.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: key === 'oldest' || key === 'batch' ? 'desc' : 'asc' }))} />
      ) : null}
      {view === 'cards' && first ? <BatchCard batch={first} featured={featured !== undefined && first === featured} readOnly={readOnly} refusal={cardRefusals[first.unit_id]} onOpen={() => navigate(`/production/batches/${first.unit_id}`)} onPushOut={() => navigate(`/production/batches/${first.unit_id}/push-out`)} onHalfBatch={() => halfBatch(first)} onMarkDone={() => setMarkingDone(first)} onReleased={loadBatches} /> : view === 'cards' ? <div style={{ color: 'var(--sg-muted)' }} data-testid="no-batches">{emptyText}</div> : null}
      {view === 'cards' && rest.length ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 16 }}>
          {rest.map((b) => (
            <BatchCard key={b.unit_id} batch={b} readOnly={readOnly} refusal={cardRefusals[b.unit_id]} onOpen={() => navigate(`/production/batches/${b.unit_id}`)} onPushOut={() => navigate(`/production/batches/${b.unit_id}/push-out`)} onHalfBatch={() => halfBatch(b)} onMarkDone={() => setMarkingDone(b)} onReleased={loadBatches} />
          ))}
        </div>
      ) : null}
      <div style={{ background: 'var(--sg-surface-2)', border: '1px solid var(--sg-line)', borderRadius: 8, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ fontWeight: 500 }}>Recorded or pushed</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, fontSize: 14 }}>
          {recordedOrPushed.length === 0 ? <span style={{ color: 'var(--sg-muted)' }}>None yet.</span> : null}
          {recordedOrPushed.map((b) => (
            // The server's words for each (Fable's note): "In DocketManager as #…", "Recorded 7 Dec, not sent.", …
            <span key={b.unit_id} data-testid={b.batch_state === 'recorded_not_sent' ? 'recorded-not-sent-row' : 'pushed-out-row'}>
              <span style={mono}>{b.batch_number}</span> · {b.stock} · {b.used}/{b.capacity} · {stateWords(b)}
            </span>
          ))}
          <span style={{ color: 'var(--sg-muted)' }} data-testid="pushed-out-summary">
            {recordedOrPushed.filter((b) => b.batch_state === 'pushed_out').length} pushed out · {recordedOrPushed.filter((b) => b.batch_state === 'being_pushed_out').length} being pushed out · {recordedOrPushed.filter((b) => b.batch_state === 'recorded_not_sent').length} recorded, not sent (sending is off)
          </span>
        </div>
      </div>
    </ProductionLayout>
  );
}

// Re-exported for existing callers; the rule lives in lib/batchActions.
export { HALF_CAPACITY, HALF_SHEETS, halfBatchOffered };

function BatchCard({ batch, featured = false, readOnly = false, refusal, onOpen, onPushOut, onHalfBatch, onMarkDone, onReleased }: { batch: BatchSummary; featured?: boolean; readOnly?: boolean; refusal?: string; onOpen: () => void; onPushOut: () => void; onHalfBatch?: () => void; onMarkDone?: () => void; onReleased?: () => void | Promise<void> }) {
  const state = stateText(batch);
  const shopTimezone = useShopTimezone();
  // Deploy 5 (7 Dec 2026, batch 113): the card offers what the batch page
  // offers — the same rule (lib/batchActions) over the same two sentences,
  // which the list's rows carry (backend #414).
  const offered = offeredBatchActions(batch, batch);
  const pushable = !readOnly && offered.pushOut;
  const refusedSentence = offered.refused.changes ?? offered.refused.push;
  // t05 (19 Nov 2026): the whole card opens the batch for staff — a click or
  // Enter anywhere on it; its own links and buttons keep their jobs; the
  // footer is the "Open batch" button, the same action for anyone who looks
  // for one. Since 27 Nov 2026 (word on the overnight dispatch, item 1) the
  // batch it opens is the batch page; "Push out" alone goes to the confirm
  // page. A read-only reader gets a plain card.
  return (
    <div
      className="card"
      data-testid="batch-card"
      role={readOnly ? undefined : 'link'}
      tabIndex={readOnly ? undefined : 0}
      aria-label={readOnly ? undefined : `Batch ${batch.batch_number}: ${stateWords(batch)}`}
      onClick={readOnly ? undefined : (e) => { if ((e.target as HTMLElement).closest('a, button, input, select')) return; onOpen(); }}
      onKeyDown={readOnly ? undefined : (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onOpen(); }}
      style={{ background: 'var(--sg-surface)', border: `${featured ? 2 : 1}px solid ${featured ? colors.vein : 'var(--sg-line)'}`, borderRadius: 8, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12, cursor: readOnly ? 'default' : 'pointer' }}
    >
      {featured ? (
        // Rev 48 walk (30 Nov 2026), item 4: the featured first card says what it is.
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ ...pillStyle, background: colors.vein, color: 'var(--sg-surface)' }} data-testid="featured-label">
            Next to push
          </span>
          <span style={{ fontSize: 13, color: 'var(--sg-muted)' }}>the oldest open batch of the list below; click anywhere on a card or a row to open the batch</span>
        </div>
      ) : null}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
        <div>
          <span style={lbl}>Batch</span>
          {/* Item 4: the number is a link on every card — the one click that opens the batch for anyone, a reader included. */}
          <div style={{ ...mono, fontSize: 22, fontWeight: 600 }}>
            <Link to={`/production/batches/${batch.unit_id}`} style={{ color: 'inherit', textDecoration: 'underline', textUnderlineOffset: 4 }} title={`Open batch ${batch.batch_number}`} data-testid="batch-number-link">
              {batch.batch_number}
            </Link>
          </div>
        </div>
        <div>
          <span style={lbl}>Stock</span>
          <div style={{ fontSize: 16, fontWeight: 500 }}>{batch.stock || 'unknown'}</div>
        </div>
        <div>
          <span style={lbl}>Positions</span>
          <div style={{ fontSize: 16, fontWeight: 500 }}>
            {batch.used} / {batch.capacity}{batch.half ? ' · half' : ''} · <span style={{ color: state.color }} data-testid="batch-card-state">{state.text}</span>
          </div>
        </div>
        <div>
          <span style={lbl}>Orders</span>
          <div style={{ fontSize: 16 }}>
            {batch.orders} · {batch.channels.length} channel{batch.channels.length === 1 ? '' : 's'}
          </div>
        </div>
        {batch.marked_done_at ? (
          <div>
            <span style={lbl}>Done</span>
            <div style={{ fontSize: 16 }} data-testid="marked-done-card">{markedDoneCardText(batch, currentUserId(), shopTimezone)}</div>
          </div>
        ) : (
          <div>
            <span style={lbl}>Oldest line</span>
            <div style={{ fontSize: 16, ...(batch.oldest_line_age_seconds != null && batch.oldest_line_age_seconds > 7 * 86400 ? { color: 'var(--sg-danger)', fontWeight: 600 } : {}) }}>
              {batch.oldest_line_age_seconds != null ? `${ageText(batch.oldest_line_age_seconds)} · ${batch.oldest_line_ref ?? ''}` : '—'}
            </div>
          </div>
        )}
        <div>
          <span style={lbl}>Ticket code</span>
          <div style={{ ...mono, fontSize: 16 }} data-testid="scan-code">{batch.scan_code || '—'}</div>
        </div>
        <div>
          <span style={lbl}>Bills to</span>
          <div style={{ fontSize: 16 }} data-testid="entity">{billsToNames(batch).join(', ') || '—'}</div>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {pushable ? (
            <button type="button" onClick={onPushOut} style={batch.full ? { ...btn, ...btnPrimary } : btn}>
              {batch.full ? `Push out ${batch.batch_number} →` : `Push out with ${batch.blanks} empty position${batch.blanks === 1 ? '' : 's'}…`}
            </button>
          ) : null}
          {!readOnly && refusedSentence ? (
            <span style={{ fontSize: 14, color: 'var(--sg-danger)', maxWidth: 420 }} data-testid={offered.refused.changes ? 'card-changes-refused' : 'card-push-refused'}>{refusedSentence}</span>
          ) : null}
          {!readOnly && onHalfBatch && offered.halfBatch ? (
            <button type="button" onClick={onHalfBatch} style={btn} title={`A half batch holds ${HALF_CAPACITY} positions and runs ${HALF_SHEETS} sheets; every order still gets its 250 cards`}>
              Half batch ({HALF_CAPACITY} at {HALF_SHEETS} sheets)…
            </button>
          ) : null}
          {!readOnly && onMarkDone && offered.markDone ? (
            <button type="button" onClick={onMarkDone} style={btn} data-testid="mark-done" title="Skip the remaining route steps and mark this batch done; two steps, with a reason">
              Mark done…
            </button>
          ) : null}
        </div>
      </div>
      {batch.holds?.length ? <HeldNotice unitId={batch.unit_id} name={`Batch ${batch.batch_number}`} holds={batch.holds} canRelease={!readOnly} onReleased={onReleased} /> : null}
      <PathStrip path={batch.path} testId="batch-card-path" waitingOverride={batchWaitingOverride(batch)} />
      <ClosedToPlacement batch={batch} readOnly={readOnly} canReopen={canReopenBatches()} onReopened={onReleased ?? (() => undefined)} />
      {refusal ? <ActionResult kind="refused" testId="batch-refusal">Refused: {refusal}</ActionResult> : null}
      {/* Walk 5 (8 Dec 2026, Fable): the empty positions, the fill advice and
          the "stay empty" sentence only while the batch still takes lines. */}
      {takesLines(batch) ? <SlotStrip used={batch.used} fillable={batch.fillable_slots} capacity={batch.capacity} /> : null}
      {!takesLines(batch) ? null : batch.fill_candidates.length ? (
        <div style={{ background: 'var(--sg-warn-bg-2)', border: '1px solid var(--sg-warn-line)', borderRadius: 6, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontWeight: 500 }}>
            Fill advice — {batch.fillable_slots} of the {batch.blanks} empty position{batch.blanks === 1 ? '' : 's'} can be filled now, by orders already received
          </div>
          {readOnly ? null : <PlaceWaitingNow onPlaced={onReleased ?? (() => undefined)} />}
          {batch.fill_candidates.map((c) => (
            <div key={c.order_ref} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', fontSize: 14 }}>
              <span style={mono}>{c.order_ref}</span>
              <span>
                {channelLabel(c.channel)} · {c.stock || batch.stock} · {c.slots} position{c.slots === 1 ? '' : 's'} · {ageText(c.age_seconds)} old · currently waiting, not yet batched
              </span>
            </div>
          ))}
        </div>
      ) : batch.blanks > 0 && !batch.docket_number ? (
        <div style={{ fontSize: 13, color: 'var(--sg-muted)' }}>No waiting order of this stock fits the empty positions; they stay empty unless one arrives.</div>
      ) : null}
      {featured && !readOnly ? (
        <div style={{ fontSize: 13, color: 'var(--sg-muted)' }}>
          {/* D4 #8/#15 (5 Dec 2026): what the push does, said truly. */}
          Pushing out records the batch and its job ticket. It sends the Docket order <span style={mono}>BC Batch{batch.stock} {batch.batch_number}</span> to DocketManager only when sending is on for this shop; with it off, the batch reads "Recorded, not sent". You confirm on the next screen; nothing moves until then.
        </div>
      ) : null}
      {!readOnly ? (
        <div style={{ fontSize: 13 }}>
          <button type="button" onClick={onOpen} style={btn} data-testid="open-batch">
            Open batch
          </button>
        </div>
      ) : null}
    </div>
  );
}

const lbl: React.CSSProperties = { fontSize: 12, color: 'var(--sg-muted)', textTransform: 'uppercase', letterSpacing: '.02em' };
const mono: React.CSSProperties = { fontFamily: "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 13 };
const btn: React.CSSProperties = { padding: '9px 14px', borderRadius: 6, border: '1px solid var(--sg-line-2)', background: 'var(--sg-surface)', fontWeight: 500, minHeight: 44, font: 'inherit', cursor: 'pointer' };
const btnPrimary: React.CSSProperties = { background: colors.vein, color: 'var(--sg-surface)', borderColor: colors.vein };
const pillStyle: React.CSSProperties = { display: 'inline-block', padding: '3px 10px', borderRadius: 999, fontSize: 12, fontWeight: 600, letterSpacing: '.02em', textTransform: 'uppercase' };

/** The held queue's orders as proposal targets, each once (one home, 27 Nov 2026). */
export function heldOrderTargets(entries: HeldQueueEntry[]): ProposalTarget[] {
  const out: ProposalTarget[] = [];
  const seen = new Set<string>();
  for (const e of entries) {
    if (!e.source_order_id || seen.has(e.source_order_id)) continue;
    seen.add(e.source_order_id);
    out.push({ target_kind: 'order', target_id: e.source_order_id, label: `Order ${e.order_number ?? e.reference}` });
  }
  return out;
}
