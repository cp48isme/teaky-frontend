import { useEffect, useMemo, useState } from 'react';
import { NoFloorRole } from '../../components/production/ShopRefusal';
import { Link } from 'react-router-dom';
import { listPrinterOrders, listShopTags, updateOrder } from '../../api/orders';
import { listBatches, listTaylorPool, listTaylorPulls } from '../../api/production';
import { getHeldCounts, listHeldQueue } from '../../api/releaseUnits';
import { shownBy } from '../../lib/batchState';
import type { HeldQueueEntry } from '../../types/releaseUnit';
import { isTaylorStopped, isTaylorWriteBlocked, reasonMeta, WRITE_BLOCKED_ANCHOR } from '../../lib/held';
import ProductionSearch from '../../components/production/ProductionSearch';
import ProductionLayout from '../../components/production/ProductionLayout';
import ActionResult from '../../components/production/ActionResult';
import { ageSeconds, ageText, nextSort, receivedText, slotsFor, sortRows, type SortState } from '../../lib/production';
import type { Order } from '../../types/order';
import type { BatchSummary, HeldCounts, TaylorPoolLine, TaylorPull } from '../../types/production';
import { isShadowReader } from '../../lib/roles';
import TagEditor from '../../components/production/TagEditor';
import { isNoFloorRole, loadFailureText } from '../../lib/productionAccess';
import { EMPTY_TAG_FILTER, cycleTag, passesTagFilter, tagFilterText, tagMode, tagUniverse, type TagFilter } from '../../lib/tags';
import PageSentence from '../../components/PageSentence';
import { useShopTimezone } from '../../contexts/ShopTimezoneContext';

/** Board 1: every line from every channel in one list, the moment it is
 * placed. Rows come from the RGI portal's orders and the Taylor pool; PageDNA
 * and email have no source yet and are said so. */

export interface OrderRow {
  id: string;
  received: string; // ISO
  age: number; // seconds since the customer placed it
  /** Demo fix D2 (5 Dec 2026): from the order's own source (orders.channel). */
  channel: 'Taylor ProCure' | 'RGI portal' | 'PageDNA' | 'Inspire' | 'Email';
  /** t10 e (23 Nov 2026): the production lane — a press run, or stocked goods (pick and pack, never a press run). */
  lane: 'press_run' | 'stocked_goods';
  order: string;
  /** 20 Nov 2026: who the order is for — the Taylor grid's customer, the portal order's for_whom. */
  customer: string;
  line: string;
  product: string;
  qty: number;
  pack: number;
  slots: number;
  stock: string;
  status: string;
  /** 'loading' (16 Dec 2026): the batches have not answered yet, or could not be read. */
  /** 'not_known' (22 Dec 2026): the held queue could not be read, so whether the line is held is not known; its batch and stock still are. */
  statusKind: 'placed' | 'unbatched' | 'held' | 'waiting' | 'released' | 'stopped' | 'loading' | 'not_known';
  batch: number | null;
  batchUnitId: string | null;
  /** The order the line belongs to (null for a raw Taylor line not yet written) — the whereabouts link's target. */
  orderId: string | null;
  /** The order's tags (Andrew, 17 Nov 2026): the include/exclude chips read these. */
  tags: string[];
  /** W17 (Clayton, 7 Dec 2026): Taylor's latest pull differs from what was
   * written; said in words for a person. Never applied to the order. */
  taylorDiff?: string;
  /** Blocked-write design note (12 Dec 2026): where the status sends a person —
   * Held's "not written" section for a Taylor row the pull could not write. */
  statusHref?: string;
}

/** W17: "Taylor now shows quantity 7 (written 5)" for a written line whose
 * latest pull differs; null when it matches or the backend does not say. */
export function taylorDiffSentence(
  diffs: TaylorPoolLine['differs_from_written'],
): string | null {
  if (!diffs || diffs.length === 0) return null;
  const parts = diffs.map((d) => `${d.field} ${d.taylor} (written ${d.written})`);
  return `Taylor now shows ${parts.join(', ')}. The order is unchanged; check and correct it by hand if needed.`;
}

/** W17: line id of a written pool row → its sentence. */
export function taylorDiffsByLine(lines: TaylorPoolLine[]): Map<string, string> {
  const byLine = new Map<string, string>();
  for (const l of lines) {
    const sentence = taylorDiffSentence(l.differs_from_written);
    if (l.line_item_id && sentence) byLine.set(l.line_item_id, sentence);
  }
  return byLine;
}

type SortKey = keyof Pick<OrderRow, 'received' | 'age' | 'channel' | 'lane' | 'order' | 'customer' | 'product' | 'slots' | 'stock' | 'status' | 'batch'>;

const HEADERS: { key: SortKey | null; label: string }[] = [
  { key: 'received', label: 'Received' },
  { key: 'age', label: 'Age' },
  { key: 'channel', label: 'Channel' },
  { key: 'lane', label: 'Lane' },
  { key: 'order', label: 'Order' },
  { key: 'customer', label: 'Customer' },
  { key: null, label: 'Line' },
  { key: 'product', label: 'Product' },
  { key: null, label: 'Qty × pack' },
  { key: 'slots', label: 'Positions' },
  { key: 'stock', label: 'Stock' },
  { key: 'status', label: 'Status' },
  { key: 'batch', label: 'Batch' },
];

const CHANNEL_PILL: Record<OrderRow['channel'], { background: string; color: string }> = {
  'Taylor ProCure': { background: 'var(--sg-info-bg)', color: 'var(--sg-info)' },
  PageDNA: { background: 'var(--sg-accent2-bg)', color: 'var(--sg-accent2)' },
  Inspire: { background: 'var(--sg-accent2-bg)', color: 'var(--sg-accent2)' },
  'RGI portal': { background: 'var(--sg-ok-bg)', color: 'var(--sg-ok)' },
  Email: { background: 'var(--sg-paper-3)', color: 'var(--sg-warn)' },
};
const LANE_PILL: Record<OrderRow['lane'], { background: string; color: string; text: string }> = {
  press_run: { background: 'var(--sg-pill)', color: 'var(--sg-muted-2)', text: 'Press run' },
  stocked_goods: { background: 'var(--sg-ok-bg)', color: 'var(--sg-ok-2)', text: 'Stocked goods' },
};
const STATUS_PILL: Record<OrderRow['statusKind'], { background: string; color: string }> = {
  placed: { background: 'var(--sg-ok-bg)', color: 'var(--sg-ok)' },
  held: { background: 'var(--sg-danger-bg)', color: 'var(--sg-danger)' },
  waiting: { background: 'var(--sg-warn-bg)', color: 'var(--sg-warn)' },
  unbatched: { background: 'var(--sg-warn-bg)', color: 'var(--sg-warn)' },
  released: { background: 'var(--sg-pill)', color: 'var(--sg-muted-2)' },
  // Backend #416: Taylor shows the PO cancelled or shipped; never written, neither waiting nor held.
  stopped: { background: 'var(--sg-pill)', color: 'var(--sg-muted-2)' },
  loading: { background: 'var(--sg-pill)', color: 'var(--sg-muted)' },
  not_known: { background: 'var(--sg-pill)', color: 'var(--sg-muted)' },
};

/** The All Channel Orders lag (16 Dec 2026): the table shows as soon as the
 * orders and the Taylor pool answer; the batches list and the held queue
 * answer after. Until they do, a line's batch, stock and status are not
 * known, and its status says so rather than "Waiting for a batch". */
export type BatchLoad = 'loading' | 'loaded' | 'failed';
export const BATCH_STATUS_LOADING = 'Loading…';
export const BATCH_STATUS_FAILED = 'Not known · batches could not be read';
export const BATCHES_FAILED_TEXT = 'The batches could not be read, so the lines are shown without their batch, stock and status.';

/** zolf (22 Dec 2026): the held queue and the Taylor pool fail the way the
 * batches do — said in a line above the table, the affected cells and tile
 * "not known" — never read as empty. */
export const QUEUE_STATUS_FAILED = 'Not known · held queue could not be read';
export const QUEUE_FAILED_TEXT =
  'The held queue could not be read, so the lines are shown without whether they are held; their status and the count waiting for a batch are not known.';
export const POOL_FAILED_TEXT =
  'The Taylor pool could not be read, so Taylor lines not yet written to an order are not shown, and the count waiting for a batch is not known.';

/** The "Waiting for a batch" tile's note when its count is not known; null when it is. */
export function waitingNotKnownNote(batchLoad: BatchLoad, queueLoad: BatchLoad, poolLoad: BatchLoad): string | null {
  if (batchLoad === 'failed') return 'batches could not be read';
  if (batchLoad === 'loading') return 'loading the batches';
  const unread = [queueLoad === 'failed' ? 'held queue' : null, poolLoad === 'failed' ? 'Taylor pool' : null].filter(Boolean);
  if (unread.length) return `${unread.join(' and ')} could not be read`;
  return null;
}

/** Demo fix D2 (5 Dec 2026): a row's channel is the order's own source
 * (orders.channel: standard, managed, taylor, pagedna, inspire), never assumed
 * from the list it came in. A portal order (standard, managed) is the RGI portal. */
export function channelLabel(channel: string | null | undefined): OrderRow['channel'] {
  if (channel === 'taylor' || channel === 'press_run') return 'Taylor ProCure';
  if (channel === 'pagedna') return 'PageDNA';
  if (channel === 'inspire') return 'Inspire';
  if (channel === 'email') return 'Email';
  return 'RGI portal';
}

/** Demo fix D2 (5 Dec 2026): how orders arrive, said truly. The last pull is
 * the latest that brought orders back (ok or warning); a failed or expired
 * pull brought none. ``undefined`` = the pulls could not be read: the first
 * sentence only, never a claim about the pulls. */
export const ARRIVAL_SENTENCE = "Portal orders arrive as they're placed. Taylor orders arrive when pulled.";

export function lastTaylorPull(pulls: TaylorPull[]): TaylorPull | null {
  return pulls.find((p) => p.status === 'ok' || p.status === 'warning') ?? null;
}

export function arrivalText(lastPull: TaylorPull | null | undefined, tz: string | null): string {
  if (lastPull === undefined) return ARRIVAL_SENTENCE;
  if (lastPull === null) return `${ARRIVAL_SENTENCE} No Taylor pull yet.`;
  const n = lastPull.orders_seen;
  // The shop's clock; with no zone known the time is left out.
  const at = receivedText(lastPull.finished_at ?? lastPull.started_at, tz);
  return `${ARRIVAL_SENTENCE} Last pull${at ? ` ${at}` : ''} · ${n} order${n === 1 ? '' : 's'}.`;
}

/** zj3d (Deploy 4, 7 Dec 2026): the tile says what the header says. Portal
 * orders arrive as placed; Taylor orders arrive when pulled, so the tile shows
 * the last pull that brought orders back, never a claim of "minutes". */
export function lastPullTileValue(lastPull: TaylorPull | null | undefined, tz: string | null): string {
  if (lastPull === undefined) return '—';
  if (lastPull === null) return 'none yet';
  return receivedText(lastPull.finished_at ?? lastPull.started_at, tz) || '—';
}

export function lastPullTileNote(lastPull: TaylorPull | null | undefined): string {
  if (lastPull === undefined) return 'pulls could not be read';
  if (lastPull === null) return 'portal orders arrive as placed';
  const n = lastPull.orders_seen;
  return `${n} order${n === 1 ? '' : 's'} · portal orders arrive as placed`;
}

/** D4 #19 (5 Dec 2026): the held queue, as Held reads it, by line: a hold on a
 * line holds that line; a hold on a group with no line holds every line of its
 * order. The value is the hold's title in words. */
export function heldLinesOf(queue: HeldQueueEntry[]): { byLine: Map<string, string>; byOrder: Map<string, string> } {
  const byLine = new Map<string, string>();
  const byOrder = new Map<string, string>();
  for (const entry of queue) {
    for (const hold of entry.open_holds) {
      const title = reasonMeta(hold.reason).title;
      if (hold.line_item_id) byLine.set(hold.line_item_id, title);
      else if (entry.source_order_id) byOrder.set(entry.source_order_id, title);
    }
  }
  return { byLine, byOrder };
}

export function rowsFromOrders(
  orders: Order[],
  batches: BatchSummary[],
  now: Date,
  held: { byLine: Map<string, string>; byOrder: Map<string, string> } = { byLine: new Map(), byOrder: new Map() },
  batchLoad: BatchLoad = 'loaded',
  queueLoad: BatchLoad = 'loaded',
): OrderRow[] {
  // A line's batch is the production unit that lists it (the batches list carries the ids).
  const byLine = new Map<string, BatchSummary>();
  for (const b of batches) for (const id of b.line_item_ids ?? []) byLine.set(id, b);
  // A waiting line's stock is what the fill advice asserted for it (the spec library's value in force).
  const stockByLine = new Map<string, string>();
  for (const b of batches) for (const c of b.fill_candidates ?? []) for (const id of c.line_item_ids ?? []) stockByLine.set(id, c.stock);
  const rows: OrderRow[] = [];
  for (const order of orders) {
    for (const li of order.line_items) {
      const batch = byLine.get(li.id) ?? null;
      const production = batch ? { id: batch.unit_id, release_state: batch.release_state, ordinal: batch.batch_number } : null;
      const cards = li.quantity * (li.pack_size ?? 1);
      const proofHeld = (order.release_state ?? '') === 'held_for_proof';
      // Clayton (16 Dec 2026): a held order whose hold the queue did not name
      // reads "Held", never "Proof not approved" — held_for_proof is the
      // stored state of every held group, whatever holds it.
      const heldTitle = held.byLine.get(li.id) ?? held.byOrder.get(order.id) ?? null;
      const isHeld = heldTitle != null || proofHeld;
      const released = production?.release_state === 'released';
      // M10 (usability read, 5 Dec 2026): a stocked-goods line is picked and
      // packed, never batched; it has no stock to be unknown.
      const stocked = li.lane === 'stocked_goods';
      // Not yet known (16 Dec 2026): a stocked-goods line's status never
      // depends on the batches; every other line's waits for them.
      const unknown = !stocked && batchLoad !== 'loaded';
      // zolf (22 Dec 2026): with the held queue unread, a line not released and
      // not otherwise known to be held may be held; its status is not known.
      const heldNotKnown = !stocked && !unknown && queueLoad === 'failed' && !released && !isHeld;
      const status = stocked
        ? 'Stocked goods · pick and pack'
        : released
        ? `Pushed out${batch?.docket_number ? ` · Docket ${batch.docket_number}` : ''}`
        : isHeld
          ? heldTitle ? `Held · ${heldTitle}` : 'Held'
          : batch == null
            ? 'Waiting for a batch'
            : !batch.full
              ? `Waiting · batch ${batch.batch_number} at ${batch.used}/${batch.capacity}`
              : 'Placed';
      rows.push({
        id: li.id,
        received: order.placed_at,
        age: ageSeconds(order.placed_at, now),
        channel: channelLabel(order.channel),
        // Item 1a (23 Nov 2026): the stored lane; a line written before the backfill is a press run.
        lane: li.lane === 'stocked_goods' ? 'stocked_goods' : 'press_run',
        order: order.po_number || order.order_number,
        customer: order.for_whom?.name ?? '',
        line: String(order.line_items.indexOf(li) + 1),
        product: li.product_sku ? `${li.product_sku} · ${li.product_name}` : li.product_name,
        qty: li.quantity,
        pack: li.pack_size ?? 1,
        slots: slotsFor(cards),
        stock: stocked ? '' : batch?.stock || stockByLine.get(li.id) || '',
        status: unknown ? (batchLoad === 'failed' ? BATCH_STATUS_FAILED : BATCH_STATUS_LOADING) : heldNotKnown ? QUEUE_STATUS_FAILED : status,
        statusKind: unknown ? 'loading' : heldNotKnown ? 'not_known' : released ? 'released' : isHeld ? 'held' : batch == null ? 'unbatched' : !batch.full ? 'waiting' : 'placed',
        batch: batch?.batch_number ?? production?.ordinal ?? null,
        batchUnitId: production?.id ?? null,
        orderId: order.id,
        tags: order.tags ?? [],
      });
    }
  }
  return rows;
}

export function rowsFromTaylor(lines: TaylorPoolLine[], now: Date): OrderRow[] {
  return lines.map((l) => ({
    id: l.id,
    received: l.received_at,
    age: ageSeconds(l.source_created_at, now),
    channel: 'Taylor ProCure',
    lane: l.lane === 'stocked_goods' ? 'stocked_goods' : 'press_run',
    order: l.po,
    customer: l.customer ?? '',
    line: String(l.line_no),
    product: l.product,
    qty: l.quantity,
    pack: l.pack,
    slots: slotsFor(l.cards),
    stock: l.stock || '',
    status:
      isTaylorStopped(l)
        ? `Not written · Taylor shows it ${l.taylor_stop}`
        : l.canonical_state === 'blocked'
        ? 'Not written · on Held'
        : l.lane === 'stocked_goods'
          ? 'Stocked goods · pick and pack'
        : l.art_state === 'hold'
          ? `Held · art — ${l.art_error ?? 'missing'}`
          : 'Waiting for a batch',
    statusKind: isTaylorStopped(l) ? 'stopped' : l.canonical_state === 'blocked' || l.art_state === 'hold' ? 'held' : 'unbatched',
    // Held lists these rows now; the status lands on their section.
    ...(isTaylorWriteBlocked(l) ? { statusHref: `/production/held#${WRITE_BLOCKED_ANCHOR}` } : {}),
    batch: null,
    batchUnitId: null,
    orderId: null,
    tags: [],
  }));
}

export default function AllChannelOrdersPage({ readOnly = isShadowReader() }: { readOnly?: boolean } = {}) {
  const shopTimezone = useShopTimezone();
  const [orders, setOrders] = useState<Order[]>([]);
  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const [taylor, setTaylor] = useState<TaylorPoolLine[]>([]);
  const [queue, setQueue] = useState<HeldQueueEntry[]>([]);
  const [lastPull, setLastPull] = useState<TaylorPull | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [batchLoad, setBatchLoad] = useState<BatchLoad>('loading');
  const [queueLoad, setQueueLoad] = useState<BatchLoad>('loading');
  const [poolLoad, setPoolLoad] = useState<BatchLoad>('loading');
  const [noRole, setNoRole] = useState(false);
  const [sort, setSort] = useState<SortState<SortKey>>({ key: 'received', direction: 'desc' });
  const [channel, setChannel] = useState('All');
  const [lane, setLane] = useState('All');
  const [show, setShow] = useState('Waiting and held');
  // The note (batch-state-one-answer): "Lines held" is the server's count, one definition with Held and Batches.
  const [heldCounts, setHeldCounts] = useState<HeldCounts | null>(null);
  const [search, setSearch] = useState('');
  const [tagFilter, setTagFilter] = useState<TagFilter>(EMPTY_TAG_FILTER);
  // Tags editing (t08, 19 Nov 2026): the shop's list for the pickers; a row's
  // tags are set inline, the whole list, and the order re-read from the answer.
  const [shopTags, setShopTags] = useState<string[]>([]);
  const [tagBusy, setTagBusy] = useState<string | null>(null);

  useEffect(() => {
    if (readOnly) return;
    listShopTags()
      .then((l) => setShopTags(l.tags))
      .catch(() => setShopTags([]));
  }, [readOnly]);

  async function setTags(orderId: string, tags: string[]) {
    setTagBusy(orderId);
    try {
      const updated = await updateOrder(orderId, { tags });
      setOrders((all) => all.map((o) => (o.id === updated.id ? updated : o)));
      setShopTags((s) => Array.from(new Set([...s, ...(updated.tags ?? [])])));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'The tags were refused');
    } finally {
      setTagBusy(null);
    }
  }

  useEffect(() => {
    // A shadow_reader (dispatch 16 Nov 2026, item 5) reads the pool and the batches, not the orders list.
    // The All Channel Orders lag (16 Dec 2026): the table renders from the
    // orders and the pool; the batches and the held queue fill in batch,
    // stock and status when they answer. Same calls, in a different order.
    // zolf (22 Dec 2026): a pool that could not be read is said so, never read as an empty pool.
    setPoolLoad('loading');
    const pool = Promise.resolve()
      .then(() => listTaylorPool())
      .then((t) => {
        setPoolLoad('loaded');
        return t;
      })
      .catch((e: unknown) => {
        if (isNoFloorRole(e)) setNoRole(true);
        setPoolLoad('failed');
        return [] as TaylorPoolLine[];
      });
    Promise.all([readOnly ? Promise.resolve([] as Order[]) : listPrinterOrders(), pool])
      .then(([o, t]) => {
        setOrders(o);
        setTaylor(t);
      })
      .catch((e: unknown) => (isNoFloorRole(e) ? setNoRole(true) : setError(loadFailureText(e, 'Could not load the orders'))));
    setBatchLoad('loading');
    setQueueLoad('loading');
    Promise.all([
      listBatches(),
      // zolf (22 Dec 2026): a queue that could not be read is said so, never read as nothing held.
      Promise.resolve()
        .then(() => listHeldQueue())
        .then((q) => {
          setQueueLoad('loaded');
          return q;
        })
        .catch((e: unknown) => {
          if (isNoFloorRole(e)) setNoRole(true);
          setQueueLoad('failed');
          return [] as HeldQueueEntry[];
        }),
    ])
      .then(([b, q]) => {
        setBatches(b);
        setQueue(q);
        setBatchLoad('loaded');
      })
      .catch((e: unknown) => {
        if (isNoFloorRole(e)) setNoRole(true);
        setBatchLoad('failed');
      });
    // Clayton's word (8 Dec 2026): a read-only sign-in sees the held counts too.
    Promise.resolve()
      .then(() => getHeldCounts())
      .then(setHeldCounts)
      .catch(() => setHeldCounts(null));
    // A refusal or a failure reads as "not known": the header then claims nothing about pulls.
    Promise.resolve()
      .then(() => listTaylorPulls())
      .then((pulls) => setLastPull(lastTaylorPull(pulls)))
      .catch(() => setLastPull(undefined));
  }, [readOnly]);

  const now = useMemo(() => new Date(), [orders, taylor]);
  // One pool (9 Nov 2026): a Taylor PO is an order (channel 'taylor') whose
  // lines are pool lines, so every row comes from the orders; the raw Taylor
  // record is read only for the latency tile and for lines not yet written.
  const all = useMemo(() => {
    const diffs = taylorDiffsByLine(taylor);
    const fromOrders = rowsFromOrders(orders, batches, now, heldLinesOf(queue), batchLoad, queueLoad).map((r) =>
      diffs.has(r.id) ? { ...r, taylorDiff: diffs.get(r.id) } : r,
    );
    return [...fromOrders, ...rowsFromTaylor(readOnly ? taylor : taylor.filter((l) => l.canonical_state !== 'written'), now)];
  }, [orders, batches, taylor, now, readOnly, queue, batchLoad, queueLoad]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter((r) => {
      if (channel !== 'All' && r.channel !== channel) return false;
      if (lane === 'Stocked goods' && r.lane !== 'stocked_goods') return false;
      if (lane === 'Press run' && r.lane !== 'press_run') return false;
      if (show === 'Waiting and held' && r.statusKind === 'released') return false;
      if (show === 'In an open batch' && !(r.batch && r.statusKind !== 'released')) return false;
      if (show === 'Pushed out' && r.statusKind !== 'released') return false;
      if (q && ![r.order, r.customer, r.product, r.stock, r.status].some((v) => v.toLowerCase().includes(q))) return false;
      if (!passesTagFilter(tagFilter, r.tags)) return false;
      return true;
    });
  }, [all, channel, lane, show, search, tagFilter]);
  const tags = useMemo(() => tagUniverse(orders.map((o) => o.tags)), [orders]);
  const rows = useMemo(() => sortRows(filtered, sort.key, sort.direction), [filtered, sort]);

  const waiting = all.filter((r) => r.statusKind === 'unbatched').length;
  const waitingOld = all.filter((r) => r.statusKind === 'unbatched' && r.age > 2 * 86400).length;
  const inOpen = all.filter((r) => r.batch != null && r.statusKind !== 'released').length;
  // "Open" is the server's filter: states 9 to 11, still open to the placer.
  const openBatches = batches.filter((b) => shownBy(b, 'open'));
  const linesHeld = heldCounts?.lines ?? null;
  const oldest = all.reduce((m, r) => Math.max(m, r.age), 0);
  const channels = new Set(all.map((r) => r.channel)).size;
  const waitingNote = waitingNotKnownNote(batchLoad, queueLoad, poolLoad);

  return (
    <ProductionLayout readOnly={readOnly}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 16 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>All Channel Orders</h1>
        <PageSentence page="orders" />
        <span style={{ color: 'var(--sg-muted)', fontSize: 14 }}>
          {all.length} lines · from {channels} channel{channels === 1 ? '' : 's'} · oldest {ageText(oldest)}
          {poolLoad === 'failed' ? ' · Taylor lines not yet written: not known' : ''}
        </span>
        <span style={{ marginLeft: 'auto', fontSize: 13, color: 'var(--sg-muted)' }} data-testid="arrival-sentence">
          {arrivalText(lastPull, shopTimezone)}
        </span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
          Channel
          <select value={channel} onChange={(e) => setChannel(e.target.value)} style={selectStyle}>
            {['All', 'Taylor ProCure', 'PageDNA', 'Inspire', 'RGI portal', 'Email'].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
          Lane
          <select aria-label="Lane" value={lane} onChange={(e) => setLane(e.target.value)} style={selectStyle}>
            {['All', 'Press run', 'Stocked goods'].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
          Show
          <select value={show} onChange={(e) => setShow(e.target.value)} style={selectStyle}>
            {['Waiting and held', 'In an open batch', 'Pushed out', 'Everything'].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <ProductionSearch value={search} onChange={setSearch} />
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
                style={{
                  ...pill,
                  padding: '4px 10px',
                  border: '1px solid',
                  cursor: 'pointer',
                  font: 'inherit',
                  fontSize: 13,
                  minHeight: 32,
                  ...(mode === 'include' ? { background: 'var(--sg-ok-bg)', color: 'var(--sg-ok)', borderColor: 'var(--sg-ok)' } : mode === 'exclude' ? { background: 'var(--sg-danger-bg)', color: 'var(--sg-danger)', borderColor: 'var(--sg-danger)', textDecoration: 'line-through' } : { background: 'var(--sg-surface)', color: 'var(--sg-muted-2)', borderColor: 'var(--sg-line-2)' }),
                }}
              >
                {mode === 'include' ? `only ${tag}` : mode === 'exclude' ? `no ${tag}` : tag}
              </button>
            );
          })}
          {tagFilter.include.length || tagFilter.exclude.length ? (
            <span style={{ color: 'var(--sg-muted)' }} data-testid="tag-filter-text">
              {tagFilterText(tagFilter)} ·{' '}
              <button type="button" onClick={() => setTagFilter(EMPTY_TAG_FILTER)} style={{ all: 'unset', color: 'var(--sg-ok)', cursor: 'pointer', textDecoration: 'underline' }}>
                clear
              </button>
            </span>
          ) : (
            <span style={{ color: 'var(--sg-muted)' }}>press once to keep only, twice to hide</span>
          )}
        </div>
      ) : null}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 12 }}>
        {batchLoad === 'loaded' ? (
          <>
            {waitingNote == null ? (
              <Tile label="Waiting for a batch" value={String(waiting)} note={`${waitingOld} older than 2 days`} />
            ) : (
              <Tile label="Waiting for a batch" value="not known" note={waitingNote} />
            )}
            <Tile label="In open batches" value={String(inOpen)} note={`${openBatches.length} batches, ${openBatches.filter((b) => b.full).length} full`} />
          </>
        ) : (
          <>
            <Tile label="Waiting for a batch" value="…" note={batchLoad === 'failed' ? 'batches could not be read' : 'loading the batches'} />
            <Tile label="In open batches" value="…" note={batchLoad === 'failed' ? 'batches could not be read' : 'loading the batches'} />
          </>
        )}
        <Tile label="Lines held" value={linesHeld == null ? '' : String(linesHeld)} note={linesHeld == null ? '' : linesHeld ? 'lines with an open hold' : 'nothing held'} color={linesHeld ? 'var(--sg-danger)' : undefined} />
        <Tile label="Last Taylor pull" value={lastPullTileValue(lastPull, shopTimezone)} note={lastPullTileNote(lastPull)} />
      </div>
      {error ? <ActionResult kind="refused">{error}</ActionResult> : null}
      {batchLoad === 'failed' && !noRole ? (
        <div data-testid="batches-failed">
          <ActionResult kind="refused">{BATCHES_FAILED_TEXT}</ActionResult>
        </div>
      ) : null}
      {queueLoad === 'failed' && !noRole ? (
        <div data-testid="queue-failed">
          <ActionResult kind="refused">{QUEUE_FAILED_TEXT}</ActionResult>
        </div>
      ) : null}
      {poolLoad === 'failed' && !noRole ? (
        <div data-testid="pool-failed">
          <ActionResult kind="refused">{POOL_FAILED_TEXT}</ActionResult>
        </div>
      ) : null}
      {noRole ? <NoFloorRole /> : null}
      <div style={{ background: 'var(--sg-surface)', border: '1px solid var(--sg-line)', borderRadius: 8, overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', width: '100%' }}>
          <thead>
            <tr>
              {HEADERS.map((h) => (
                <th key={h.label} style={thStyle} aria-sort={h.key && sort.key === h.key ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined}>
                  {h.key ? (
                    <button
                      type="button"
                      onClick={() => setSort((s) => nextSort(s, h.key as SortKey, ['received']))}
                      style={{ all: 'unset', cursor: 'pointer', font: 'inherit', color: sort.key === h.key ? 'var(--sg-ok)' : 'inherit', textTransform: 'inherit', letterSpacing: 'inherit', padding: '4px 0', minHeight: 24 }}
                    >
                      {h.label}
                      {sort.key === h.key ? (sort.direction === 'asc' ? ' ▲' : ' ▼') : ''}
                    </button>
                  ) : (
                    h.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td style={{ ...tdStyle, color: 'var(--sg-muted)' }} colSpan={HEADERS.length} data-testid="no-rows">
                  {search.trim() ? `No results for "${search.trim()}"` : poolLoad === 'failed' ? 'Nothing to show from what could be read.' : 'Nothing to show.'}
                </td>
              </tr>
            ) : null}
            {rows.map((r) => (
              <tr key={r.id} style={r.statusKind === 'held' ? { background: 'var(--sg-danger-tint)' } : undefined}>
                <td style={{ ...tdStyle, ...mono }}>{receivedText(r.received, shopTimezone)}</td>
                <td style={{ ...tdStyle, ...(r.age > 2 * 86400 ? { color: 'var(--sg-danger)', fontWeight: 600 } : {}) }}>{ageText(r.age)}</td>
                <td style={tdStyle}>
                  <span style={{ ...pill, ...CHANNEL_PILL[r.channel] }}>{r.channel}</span>
                </td>
                <td style={tdStyle}>
                  <span style={{ ...pill, ...LANE_PILL[r.lane] }} data-testid="lane">{LANE_PILL[r.lane].text}</span>
                </td>
                <td style={{ ...tdStyle, ...mono }}>
                  {r.orderId ? (
                    <Link to={`/production/orders/${r.orderId}/whereabouts`} style={{ color: 'var(--sg-ok)' }} title="Where did this order go" data-testid="whereabouts-link">
                      {r.order}
                    </Link>
                  ) : (
                    r.order
                  )}
                  {!readOnly && r.orderId ? (
                    <div style={{ marginTop: 2 }}>
                      <TagEditor tags={r.tags} options={shopTags} readOnly={false} compact busy={tagBusy === r.orderId} onChange={(next) => setTags(r.orderId as string, next)} />
                    </div>
                  ) : r.tags.length ? (
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 2 }}>
                      {r.tags.map((t) => (
                        <span key={t} style={{ ...pill, background: 'var(--sg-surface-3)', color: 'var(--sg-muted-2)', fontSize: 11 }} data-testid="row-tag">
                          {t}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </td>
                <td style={tdStyle}>{r.customer || '—'}</td>
                <td style={{ ...tdStyle, ...mono }}>{r.line}</td>
                <td style={tdStyle}>{r.product}</td>
                <td style={{ ...tdStyle, ...mono }}>
                  {r.qty} × {r.pack}
                </td>
                <td style={{ ...tdStyle, ...mono }}>{r.slots}</td>
                <td style={{ ...tdStyle, ...(r.stock || r.lane === 'stocked_goods' || r.statusKind === 'loading' ? {} : { color: 'var(--sg-danger)' }) }}>
                  {r.lane === 'stocked_goods' ? '—' : r.statusKind === 'loading' ? notKnownCell(r) : r.stock || 'unknown'}
                </td>
                <td style={tdStyle}>
                  {r.statusHref ? (
                    <Link to={r.statusHref} style={{ ...pill, ...STATUS_PILL[r.statusKind], textDecoration: 'underline' }} data-testid="status-link">
                      {r.status}
                    </Link>
                  ) : (
                    <span style={{ ...pill, ...STATUS_PILL[r.statusKind] }}>{r.status}</span>
                  )}
                  {r.taylorDiff ? (
                    <div data-testid="taylor-diff" style={{ fontSize: 12, color: 'var(--sg-danger)', marginTop: 4 }}>
                      {r.taylorDiff}
                    </div>
                  ) : null}
                </td>
                <td style={tdStyle}>
                  {r.statusKind === 'loading' ? (
                    notKnownCell(r)
                  ) : r.batch != null ? (
                    <Link to={r.batchUnitId ? `/production/batches/${r.batchUnitId}` : '/production/batches'} style={{ ...mono, color: 'var(--sg-ok)' }}>
                      {r.batch}
                    </Link>
                  ) : (
                    '—'
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 13, color: 'var(--sg-muted)' }}>
        Every row is a line, whatever channel it came from. A line's positions are qty × pack ÷ 250. "Waiting" means its batch is open and not yet full; age counts from when the
        customer placed the order, not from when we received it. PageDNA and email lines have no source yet; a Taylor PO is an order whose lines are pool lines, and a raw Taylor line appears here only until it is written (or while it is blocked).
      </div>
    </ProductionLayout>
  );
}

/** A batch-dependent cell before the batches answer: "…" while loading,
 * "not known" when they could not be read. */
function notKnownCell(row: OrderRow): string {
  return row.status === BATCH_STATUS_FAILED ? 'not known' : '…';
}

function Tile({ label, value, note, color }: { label: string; value: string; note: string; color?: string }) {
  return (
    <div style={{ background: 'var(--sg-surface)', border: '1px solid var(--sg-line)', borderRadius: 8, padding: '14px 16px' }}>
      <div style={{ fontSize: 12, color: 'var(--sg-muted)', textTransform: 'uppercase', letterSpacing: '.02em' }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 600, marginTop: 4, color }}>{value}</div>
      <div style={{ fontSize: 13, color: 'var(--sg-muted)' }}>{note}</div>
    </div>
  );
}

const selectStyle: React.CSSProperties = { padding: '7px 10px', border: '1px solid var(--sg-line-2)', borderRadius: 6, background: 'var(--sg-surface)', font: 'inherit', fontSize: 14 };
const thStyle: React.CSSProperties = { textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--sg-muted)', padding: '10px 12px', borderBottom: '1px solid var(--sg-line-3)', letterSpacing: '.02em', textTransform: 'uppercase', whiteSpace: 'nowrap' };
const tdStyle: React.CSSProperties = { padding: '11px 12px', borderBottom: '1px solid var(--sg-line)', fontSize: 14, verticalAlign: 'top' };
const mono: React.CSSProperties = { fontFamily: "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 13 };
const pill: React.CSSProperties = { display: 'inline-block', padding: '2px 8px', borderRadius: 999, fontSize: 12, fontWeight: 500, lineHeight: '18px' };
