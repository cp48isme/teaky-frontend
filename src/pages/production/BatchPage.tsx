import { shopDateTime, shopWhen } from '../../lib/shopTime';
import { useShopTimezone } from '../../contexts/ShopTimezoneContext';
import { useCallback, useEffect, useMemo, useState } from 'react';
import NotePlacedLines from '../../components/production/NotePlacedLines';
import ProofWaitingReturn from '../../components/production/ProofWaitingReturn';
import ShopRefusal, { NoFloorRole } from '../../components/production/ShopRefusal';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getBatchPage } from '../../api/production';
import { listShopTags } from '../../api/orders';
import ProductionLayout, { colors } from '../../components/production/ProductionLayout';
import ProposalsPanel from '../../components/production/ProposalsPanel';
import BatchTagEditor from '../../components/production/BatchTagEditor';
import MarkDoneDialog, { markedDoneText } from '../../components/production/MarkDoneDialog';
import ReopenAfterDone, { reopenedText } from '../../components/production/ReopenAfterDone';
import TagEditor from '../../components/production/TagEditor';
import { stateText } from '../../lib/batchesList';
import { billsToNames, stateTone } from '../../lib/batchState';
import { PUSH_OUT_BLOCKED_STATES, batchRefusals, batchWaitingOverride, offeredBatchActions, pushable } from '../../lib/batchActions';
import { ageText } from '../../lib/production';
import { canReopenBatches, currentUserId, hasProductionRules, isShadowReader } from '../../lib/roles';
import RecordDocketNumber from '../../components/production/RecordDocketNumber';
import WithdrawDocketNumber from '../../components/production/WithdrawDocketNumber';
import { offersWithdrawOnBatch } from '../../lib/docketNumber';
import HeldNotice from '../../components/production/HeldNotice';
import { holdReasonWords } from '../../lib/holds';
import { isNoFloorRole, isNotInThisShop, loadFailureText } from '../../lib/productionAccess';
import type { BatchPage as BatchPageFacts, BatchPageAuditEntry } from '../../types/batchPage';
import type { BatchSummary } from '../../types/production';
import ActionResult from '../../components/production/ActionResult';
import GoesWithIt, { artText } from '../../components/production/GoesWithIt';
import PageSentence from '../../components/PageSentence';
import DeskHold from '../../components/production/DeskHold';
import { RECORD_AGAIN, latestRecordedNotSent, recordedNotSentAuditLine, recordedNotSentBadge } from '../../lib/recordedNotSent';
import PathStrip from '../../components/production/PathStrip';
import NoteButton from '../../components/production/NoteButton';
import { addUnitNote } from '../../api/notes';
import { SettlePushOnCancelled } from '../../components/orders/CancelledOrderLeftovers';
import ClosedToPlacement from '../../components/production/ClosedToPlacement';
import ReadOnlyBatchView from './ReadOnlyBatchView';

export { artText };

/** The batch page (overnight dispatch, 26 Nov 2026, item 1): the one place a
 * batch is understood. Top: the row's facts. Then the lines, each linking to
 * its order. Then what goes with it — the job ticket, the imposed sheet, the
 * art — never a sentence about absence with no action. Then the actions,
 * each saying what it does and where it leads. Then this batch's proposals,
 * waiting first. Then the audit trail, newest first. Each action button
 * carries its verb; where it leads is small text beneath (word 28 Nov 2026). */

// The rule for what a batch offers lives in lib/batchActions, shared with
// the Batches list (Deploy 5, 7 Dec 2026); re-exported for existing callers.
export { PUSH_OUT_BLOCKED_STATES, batchRefusals, pushable };

export function laneText(lane: string | null): string {
  if (!lane) return '—';
  return lane === 'stocked_goods' ? 'Stocked goods' : lane === 'press_run' ? 'Press run' : lane;
}

/** The batch's name: its number, or — for a unit that has none yet (a per-order unit) — its ticket code. */
/** Rev 48.1 walk (30 Nov 2026), item 3: an order opened from a batch opens in
 * the floor's shell with the way back to this batch — no shell switch. */
export function orderHref(orderId: string, b: { unit_id: string; batch_number: number | null }): string {
  const from = encodeURIComponent(`/production/batches/${b.unit_id}`);
  return `/production/orders/${orderId}?from=${from}${b.batch_number != null ? `&batch=${b.batch_number}` : ''}`;
}

export function batchName(b: { batch_number: number | null; scan_code?: string }): string {
  return b.batch_number != null ? `Batch ${b.batch_number}` : `Unit ${b.scan_code || '—'}`;
}

/** Walk 30 Nov 2026, item 5: once a batch is marked done the Actions box
 * says so where the buttons were — the state from the batch's own facts, so
 * it is there on every visit, not only in the Done tab. The time is the
 * local clock; another day carries its date. The person is "you" when the
 * signed-in account marked it; the facts carry no other name. */
export function markedDoneLine(b: Pick<BatchSummary, 'marked_done_at' | 'marked_done_by_id'>, me: string | null, tz: string | null, now: Date = new Date()): string {
  if (!b.marked_done_at) return '';
  // The shop's clock; with no zone known the time is left out.
  const when = shopWhen(b.marked_done_at, now, tz);
  const who = me && b.marked_done_by_id === me ? ' by you' : '';
  return `Marked done${when ? ` ${when}` : ''}${who}; nothing more to do`;
}

/** D4 #7 (5 Dec 2026, L11): every batch action in plain words; an action not
 * listed reads in sentence case without the "release unit" prefix, never as a code. */
export const ACTION_WORDS: Record<string, string> = {
  release_unit_created: 'Batch formed',
  release_unit_placed: 'Lines placed in this batch',
  release_unit_tags_changed: 'Tags changed',
  release_unit_scan: 'Scanned',
  release_unit_scan_refused: 'A scan was refused',
  release_unit_scan_undone: 'A scan was undone',
  release_unit_marked_done: 'Marked done',
  release_unit_mark_done_reopened: 'Reopened after mark done',
  release_unit_half_batch: 'Made a half batch',
  release_unit_order_voided: 'An order in this batch was voided; its lines left',
  release_unit_order_voided_after_push: 'An order in this batch was voided after push-out; recorded, its lines stay',
  release_unit_lines_moved: 'Lines moved',
  release_unit_cancelled: 'Batch cancelled',
  release_unit_released: 'Released to production',
  docket_send_attempted: 'Push-out',
  push_out: 'Push-out',
};

export function actionWords(action: string): string {
  const known = ACTION_WORDS[action];
  if (known) return known;
  const plain = action.replace(/^release_unit_/, '').replace(/_/g, ' ').trim();
  return plain ? plain.charAt(0).toUpperCase() + plain.slice(1) : 'Recorded';
}

export function auditText(entry: BatchPageAuditEntry, me: string | null = null): string {
  const words = actionWords(entry.action);
  const d = entry.details ?? {};
  // A note (rev 49, 30 Nov 2026; backend #339): the text itself, and "by you" when it is yours — the batch facts carry no other name.
  if (entry.action === 'note_added') {
    const who = me && entry.user_id === me ? ' · by you' : '';
    return `Note: ${String(d.text ?? '')}${who}`;
  }
  // Floor walk 4 Dec 2026 (F4): a hold and its release read as words — who,
  // the step, the reason or the note — never the action's code.
  const name = entry.user_name ? ` · by ${entry.user_name}` : me && entry.user_id === me ? ' · by you' : '';
  if (entry.action === 'release_unit_held_from_station') {
    const by = d.scanned_by ? ` by ${String(d.scanned_by)}` : '';
    const at = d.position != null ? ` at step ${String(d.position)}${d.step ? ` ${String(d.step)}` : ''}` : '';
    const where = d.station ? ` (${String(d.station)})` : '';
    return `Held${at}${by}${where}: “${String(d.note ?? '')}”${name}`;
  }
  if (entry.action === 'release_unit_hold_cleared') {
    const step = /^station:[^:]+:(\d+)$/.exec(String(d.case_key ?? ''));
    const at = step ? ` at step ${step[1]}` : '';
    const what = d.reason ? ` (${holdReasonWords(String(d.reason))})` : '';
    return `Released${at}${what}: “${String(d.evidence_note ?? '')}”${name}`;
  }
  // Demo fix D1 (5 Dec 2026): a push-out recorded while sending was off, in words.
  const recorded = recordedNotSentAuditLine(entry, me);
  if (recorded) return recorded;
  // D4 #7: the facts in words, never a stored code (outcome and scan codes
  // are left out; the action's words already say what happened).
  const extras: string[] = [];
  if (d.docket_number) extras.push(`Docket ${String(d.docket_number)}`);
  if (d.step) extras.push(`step ${String(d.step)}`);
  const tags = d.tags ?? d.tag;
  if (tags != null && tags !== '') extras.push(Array.isArray(tags) ? tags.join(', ') : String(tags));
  if (typeof d.reason === 'string' && d.reason.trim() && !/^[a-z]+(_[a-z]+)+$/.test(d.reason.trim())) extras.push(d.reason.trim());
  return `${[words, ...extras].join(' · ')}${name}`;
}

/** A read-only sign-in opens the read-only page (Clayton, 8 Dec 2026): its
 * own route and nothing else; the full page below is never mounted for it. */
export default function BatchPage({ readOnly = isShadowReader() }: { readOnly?: boolean } = {}) {
  const { unitId = '' } = useParams();
  return readOnly ? <ReadOnlyBatchView unitId={unitId} /> : <FullBatchPage readOnly={false} />;
}

function FullBatchPage({ readOnly }: { readOnly: boolean }) {
  const { unitId = '' } = useParams();
  const navigate = useNavigate();
  const shopTimezone = useShopTimezone();
  const [facts, setFacts] = useState<BatchPageFacts | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [noRole, setNoRole] = useState(false);
  const [notHere, setNotHere] = useState(false);
  const [shopTags, setShopTags] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [markingDone, setMarkingDone] = useState(false);

  const load = useCallback(() => {
    return getBatchPage(unitId)
      .then(setFacts)
      .catch((e: unknown) => (isNoFloorRole(e) ? setNoRole(true) : isNotInThisShop(e) ? setNotHere(true) : setError(loadFailureText(e, 'Could not load the batch'))));
  }, [unitId]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (readOnly) return;
    listShopTags()
      .then((l) => setShopTags(l.tags))
      .catch(() => setShopTags([]));
  }, [readOnly]);

  const b = facts?.summary ?? null;
  const title = b ? batchName(b) : 'Batch';
  const waiting = useMemo(() => (facts ? facts.audit : []), [facts]);
  const recorded = useMemo(() => (facts ? latestRecordedNotSent(facts.audit) : null), [facts]);
  const offered = b && facts ? offeredBatchActions(b, facts) : null;
  const refused = offered?.refused ?? { changes: null, push: null };

  return (
    <ProductionLayout readOnly={readOnly}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 16 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }} data-testid="batch-title">{title}</h1>
        <PageSentence page="batch" />
        {b ? <span style={{ color: stateColor(b), fontSize: 14 }} data-testid="batch-state">{stateText(b)}</span> : null}
        {recorded ? (
          <span data-testid="recorded-not-sent" style={{ fontSize: 13, fontWeight: 600, padding: '2px 10px', borderRadius: 999, background: 'var(--sg-paper-3)', color: 'var(--sg-warn)' }}>
            {recordedNotSentBadge(recorded, currentUserId(), shopTimezone)}
          </span>
        ) : null}
        <Link to="/production/batches" style={{ marginLeft: 'auto', color: colors.vein, fontSize: 14 }}>
          ← Batches
        </Link>
      </div>
      {error ? <ActionResult kind="refused">{error}</ActionResult> : null}
      {noRole ? <NoFloorRole /> : null}
      {notHere ? <ShopRefusal kind="not-member" what="batch" /> : null}
      {facts ? <NotePlacedLines rows={facts.note_placed} unitId={unitId} batchNumber={facts.summary?.batch_number} readOnly={readOnly} onReturned={load} /> : null}
      {!facts && !error && !noRole && !notHere ? <div style={{ color: 'var(--sg-muted)' }}>Loading…</div> : null}
      {facts && b ? (
        <>
          {b.holds?.length ? (
            <section style={card} aria-label="Held" data-testid="batch-held">
              <HeldNotice unitId={unitId} name={batchName(b)} holds={b.holds} canRelease={!readOnly && !refused.changes} onReleased={() => void load()} />
            </section>
          ) : null}
          <section style={card} aria-label="Batch facts" data-testid="batch-facts">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
              <Fact label="Batch" value={b.batch_number != null ? String(b.batch_number) : '—'} mono />
              <Fact label="Ticket code" value={b.scan_code || '—'} mono testId="scan-code" />
              <Fact label="Stock" value={b.stock || 'unknown'} />
              <Fact label="Positions" value={`${b.used} / ${b.capacity}${b.half ? ' · half' : ''}${b.blanks ? ` · ${b.blanks} empty` : ''}`} />
              <Fact label="Orders · lines" value={`${b.orders} · ${b.lines}`} />
              <Fact label="Oldest line" value={b.oldest_line_age_seconds != null ? `${ageText(b.oldest_line_age_seconds)} · ${b.oldest_line_ref ?? ''}` : '—'} />
              <Fact label="Bills to" value={billsToNames(b).join(', ') || '—'} testId="entity" />
              <div>
                <span style={lbl}>Tags</span>
                <div data-testid="batch-tags">{readOnly ? <TagEditor tags={b.tags ?? []} options={[]} readOnly compact onChange={() => undefined} /> : <BatchTagEditor batch={b} options={shopTags} onWritten={() => void load()} />}</div>
              </div>
              <Fact label="State" value={stateText(b)} color={stateColor(b)} />
            </div>
            {b.path ? (
              <div style={{ minWidth: 0 }}>
                <span style={lbl}>Path</span>
                <PathStrip path={b.path} testId="batch-path" waitingOverride={batchWaitingOverride(b)} />
              </div>
            ) : null}
            {/* 1b (backend #415, 7 Dec 2026): why it takes no new lines, and the way back with a reason. */}
            <ClosedToPlacement batch={b} readOnly={readOnly} canReopen={canReopenBatches()} onReopened={load} />
          </section>

          <section style={card} aria-labelledby="lines-heading">
            <h2 id="lines-heading" style={h2}>Lines</h2>
            <div style={{ overflowX: 'auto', maxWidth: '100%', WebkitOverflowScrolling: 'touch' }} data-testid="batch-lines-scroll">
              <table style={{ width: '100%', borderCollapse: 'collapse' }} data-testid="batch-lines">
                <thead>
                  <tr>
                    {['PO', 'Product', 'Quantity', 'Lane', 'Art'].map((h) => (
                      <th key={h} style={th}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {facts.lines.map((line) => (
                    <tr key={line.line_item_id} data-testid="batch-line">
                      <td style={{ ...td, ...mono }}>
                        {/* Rev 48 walk (30 Nov 2026), item 3: the PO is visibly a link to its order. */}
                        <Link to={orderHref(line.order_id, b)} style={{ color: colors.stem, textDecoration: 'underline', textUnderlineOffset: 3 }} title={`Open order ${line.order_ref}`} data-testid="line-order-link">{line.order_ref}</Link>
                        {line.customer ? <span style={{ color: 'var(--sg-muted)', marginLeft: 8, fontFamily: 'inherit' }}>{line.customer}</span> : null}
                        {/* Backend #472: a line waiting for its proof, and the way through. */}
                        {unitId ? <ProofWaitingReturn line={line} unitId={unitId} readOnly={readOnly} onReturned={load} /> : null}
                      </td>
                      <td style={td}>{line.product}</td>
                      <td style={td}>{line.quantity}{line.pack_size > 1 ? ` × ${line.pack_size} = ${line.cards}` : ''}</td>
                      <td style={td} data-testid="lane">{laneText(line.lane)}</td>
                      <td style={td} data-testid="art">
                        {/* Item 3: the Art cell goes where art is added for this line today — the
                            order's Files section (upload per order; per-line art is rev 49 C3). */}
                        <Link to={`${orderHref(line.order_id, b)}#order-files`} style={{ color: line.art_files ? colors.stem : 'var(--sg-danger)', textDecoration: 'underline', textUnderlineOffset: 3 }} title={line.art_files ? `Open the files of order ${line.order_ref}` : `No art on this line yet — open the files of order ${line.order_ref}, where art is added`} data-testid="line-art-link">
                          {line.art_files ? `${line.art_files} file${line.art_files === 1 ? '' : 's'}` : 'none — add art'}
                        </Link>
                        {!readOnly && line.art_warning ? (
                          <div role="alert" style={{ color: 'var(--sg-warn)', fontSize: 13, marginTop: 4 }} data-testid="line-art-warning">
                            {line.art_warning}
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                  {facts.lines.length === 0 ? (
                    <tr>
                      <td style={td} colSpan={5}>No lines in this batch.</td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>

          <GoesWithIt unitId={unitId} facts={facts} readOnly={readOnly} onChanged={load} />

          {readOnly ? null : (
            <section style={card} aria-labelledby="actions-heading" data-testid="batch-actions">
              <h2 id="actions-heading" style={h2}>Actions</h2>
              {b.marked_done_at ? (
                <>
                  <ActionResult kind="done" testId="marked-done-line">{markedDoneLine(b, currentUserId(), shopTimezone)}</ActionResult>
                  {/* Reopen after mark done (backend, 16 Dec 2026; Q2): offered when the
                      server would accept it and the viewer holds production:reopen. */}
                  <ReopenAfterDone
                    batch={b}
                    canReopen={canReopenBatches()}
                    readOnly={readOnly}
                    onReopened={async (result) => {
                      setRefusal(null);
                      setNotice(reopenedText(result));
                      await load();
                    }}
                  />
                </>
              ) : refused.changes ? (
                <>
                  <ActionResult kind="refused" testId="changes-refused">{refused.changes}</ActionResult>
                  {/* Failure audit F2 / L11 (7 Dec 2026): a push left unsettled when every
                      order was cancelled is still settled by a person, with a reason. */}
                  {b.release_state === 'needs_human' || b.release_state === 'releasing' ? (
                    <SettlePushOnCancelled unitId={unitId} name={batchName(b)} onSettled={load} />
                  ) : null}
                </>
              ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                {refused.push ? (
                  <span style={{ fontSize: 14, color: 'var(--sg-danger)', flexBasis: '100%' }} data-testid="push-refused">{refused.push}</span>
                ) : null}
                {offered?.pushOut ? (
                  <Action leads="Opens the confirmation" testId="push-out-leads">
                    <button type="button" onClick={() => navigate(`/production/batches/${unitId}/push-out`)} style={{ ...btn, ...(b.full ? btnPrimary : {}) }} data-testid="push-out">
                      {recorded && !facts.docket_send_enabled ? RECORD_AGAIN : 'Push out'}
                    </button>
                  </Action>
                ) : null}
                {offered?.deskHold ? (
                  <Action leads="Holds it at its next step, with your note" testId="desk-hold-leads">
                    <DeskHold unitId={unitId} name={batchName(b)} onHeld={() => void load()} buttonStyle={btn} />
                  </Action>
                ) : null}
                {offered?.markDone ? (
                  <Action leads="Asks you to confirm" testId="mark-done-leads">
                    <button type="button" onClick={() => setMarkingDone(true)} style={btn} data-testid="mark-done">
                      Mark done…
                    </button>
                  </Action>
                ) : null}
                {hasProductionRules() && !b.cancelled && !refused.changes ? (
                  <Action leads="An admin types the number and why" testId="record-docket-number-leads">
                    <RecordDocketNumber target="batch" id={unitId} current={b.docket_number} onRecorded={() => void load()} buttonStyle={btn} fieldStyle={field} />
                  </Action>
                ) : null}
                {hasProductionRules() && offersWithdrawOnBatch(b) && b.docket_number ? (
                  <Action leads="An admin says why; the old record is kept" testId="withdraw-docket-number-leads">
                    <WithdrawDocketNumber target="batch" id={unitId} current={b.docket_number} onWithdrawn={() => void load()} buttonStyle={btn} fieldStyle={field} />
                  </Action>
                ) : null}
                {offered?.proposeShortRun ? (
                  <Action leads="Opens the form below" testId="propose-short-run-leads">
                    <a href="#proposals" style={{ ...btn, textDecoration: 'none', color: 'inherit', display: 'inline-flex', alignItems: 'center' }} data-testid="propose-short-run">
                      Propose a short run
                    </a>
                  </Action>
                ) : null}
              </div>
              )}
              {notice ? <ActionResult kind="done" testId="action-result">{notice}</ActionResult> : null}
              {refusal ? <ActionResult kind="refused" testId="action-refusal">Refused: {refusal}</ActionResult> : null}
              <NoteButton what={batchName(b)} save={(text) => addUnitNote(unitId, text)} onRecorded={load} />
            </section>
          )}
          {markingDone ? (
            <MarkDoneDialog
              batch={b}
              onApplied={async (result) => {
                setMarkingDone(false);
                setNotice(markedDoneText(b.batch_number, result));
                await load();
              }}
              onRefused={(reason) => {
                setMarkingDone(false);
                setRefusal(reason);
              }}
              onCancel={() => setMarkingDone(false)}
            />
          ) : null}

          <ProposalsPanel targets={!refused.changes && (pushable(b) || !b.marked_done_at) ? [{ target_kind: 'release_unit', target_id: unitId, label: batchName(b) }] : []} readOnly={readOnly} focusTargetId={unitId} />

          <section id="audit" style={card} aria-labelledby="audit-heading" data-testid="batch-audit">
            <h2 id="audit-heading" style={h2}>Audit trail</h2>
            {waiting.length === 0 ? <div style={{ color: 'var(--sg-muted)', fontSize: 14 }}>Nothing recorded on this batch yet.</div> : null}
            <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 6, fontSize: 14 }}>
              {waiting.map((entry) => (
                <li key={entry.id} data-testid="audit-entry" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'baseline', overflowWrap: 'anywhere' }}>
                  <span style={{ ...mono, color: 'var(--sg-muted)', whiteSpace: 'nowrap' }}>{shopDateTime(entry.timestamp, shopTimezone)}</span>
                  <span>{auditText(entry, currentUserId())}</span>
                </li>
              ))}
            </ol>
          </section>
        </>
      ) : null}
    </ProductionLayout>
  );
}

/** Fable's note (batch-state-one-answer): the colour of the state's words,
 * from the server's state alone. */
function stateColor(b: BatchSummary): string | undefined {
  return stateTone(b);
}

function Fact({ label, value, mono: isMono = false, color, testId }: { label: string; value: string; mono?: boolean; color?: string; testId?: string }) {
  return (
    <div>
      <span style={lbl}>{label}</span>
      <div style={{ fontSize: 16, fontWeight: 500, color, ...(isMono ? mono : {}) }} data-testid={testId}>{value}</div>
    </div>
  );
}

/** A button with its verb, and where it leads as small text beneath. */
function Action({ leads, testId, children }: { leads: string; testId: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {children}
      <span style={{ fontSize: 12, color: 'var(--sg-muted)' }} data-testid={testId}>{leads}</span>
    </div>
  );
}

const card: React.CSSProperties = { background: 'var(--sg-surface)', border: '1px solid var(--sg-line)', borderRadius: 8, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0, maxWidth: '100%', boxSizing: 'border-box' };
const h2: React.CSSProperties = { margin: 0, fontSize: 17, fontWeight: 600 };
const lbl: React.CSSProperties = { fontSize: 12, color: 'var(--sg-muted)', textTransform: 'uppercase', letterSpacing: '.02em', display: 'block' };
const mono: React.CSSProperties = { fontFamily: "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 13 };
const th: React.CSSProperties = { textAlign: 'left', fontSize: 12, color: 'var(--sg-muted)', padding: '8px 10px', borderBottom: '1px solid var(--sg-line-3)', textTransform: 'uppercase', letterSpacing: '.02em', whiteSpace: 'nowrap' };
const td: React.CSSProperties = { padding: '10px 10px', borderBottom: '1px solid var(--sg-line)', fontSize: 14, verticalAlign: 'top' };
/** The page's input (as the proposals form's), for the Docket number and its reason. */
const field: React.CSSProperties = { padding: '9px 10px', border: '1px solid var(--sg-line-2)', borderRadius: 6, font: 'inherit', minHeight: 44, background: 'var(--sg-surface)' };
const btn: React.CSSProperties = { padding: '9px 14px', borderRadius: 6, border: '1px solid var(--sg-line-2)', background: 'var(--sg-surface)', fontWeight: 500, minHeight: 44, font: 'inherit', cursor: 'pointer' };
const btnPrimary: React.CSSProperties = { background: colors.vein, color: 'var(--sg-surface)', borderColor: colors.vein };
