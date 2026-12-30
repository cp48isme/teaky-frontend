import { useCallback, useEffect, useRef, useState } from 'react';
import NotePlacedLines from '../../components/production/NotePlacedLines';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getBatchPage, getPushOutPreview, pushOut, sendOnce } from '../../api/production';
import ProductionLayout, { colors } from '../../components/production/ProductionLayout';
import type { BatchSummary, PushOutPreview, PushOutResult } from '../../types/production';
import ActionResult from '../../components/production/ActionResult';
import GoesWithIt from '../../components/production/GoesWithIt';
import type { BatchPage as BatchPageFacts } from '../../types/batchPage';
import PageSentence from '../../components/PageSentence';
import { pastPushOut } from '../../lib/batchesList';
import { RECORDED_NOT_SENT, RECORD_AGAIN, WHERE_TO_TURN_ON, latestRecordedNotSent } from '../../lib/recordedNotSent';


/** W7 by URL (Clayton's word, 6 Dec 2026, 17:50): a batch already past
 * push-out by its own path (in production, shipped, cancelled) or holding a
 * Docket number is never pushed out again from this page either. Null when
 * the page may push it out. */
export function pastPushOutSentence(summary: Pick<BatchSummary, 'batch_number' | 'path' | 'docket_number' | 'release_state'> | null | undefined): string | null {
  if (!summary || summary.docket_number || !pastPushOut(summary)) return null;
  const step = summary.path?.step;
  const where = step === 'shipped' ? 'already shipped' : step === 'cancelled' ? 'cancelled' : step === 'pushed_out' ? 'already pushed out' : 'already in production';
  return `Batch ${summary.batch_number} is ${where}, so it is not pushed out again.`;
}

/** Push-out, one decision (ruling 26 Nov 2026; overnight dispatch item 2).
 * Board 2's rule stands: never push out without a confirmation that shows the
 * files, the blanks and the Docket order first, and the confirm button stays
 * off until the payload has rendered. The page reads top to bottom as the
 * decision does: the batch's facts → the switch, above the fold, saying
 * whether this push-out is recorded or sent → what goes with it → the Docket
 * order in one line, its XML behind "Show the Docket XML" → Push out / Not
 * now. After the push-out the result replaces the buttons. "What goes with it"
 * is the batch page's block, read from the same route (word 28 Nov 2026). */

export function switchText(preview: Pick<PushOutPreview, 'docket_send_enabled' | 'docket_host'>): string {
  return preview.docket_send_enabled
    ? `Sending to DocketManager is on for this shop: confirming sends this order to DocketManager at ${preview.docket_host ?? 'the configured site'} and records its number on the batch.`
    : 'Sending to DocketManager is off for this shop: confirming records this push-out on the batch; nothing is sent.';
}

/** What pressing the button does, as small text beneath it (word 28 Nov 2026). */
export function confirmLeads(preview: Pick<PushOutPreview, 'docket_send_enabled'>): string {
  return preview.docket_send_enabled ? 'Sends the Docket order and records its number on the batch' : 'Records this push-out on the batch; nothing is sent';
}

/** The Docket order block's title (walk 30 Nov 2026): with Docket send OFF the
 * block says so in its title, so nobody reads the XML as something about to be
 * sent — it is recorded on the batch and nothing more. */
export function payloadTitle(preview: Pick<PushOutPreview, 'batch_number' | 'docket_send_enabled'>): string {
  return preview.docket_send_enabled
    ? `Docket order for batch ${preview.batch_number}`
    : `Docket order for batch ${preview.batch_number} — recorded only, send is OFF`;
}

/** D7 (5 Dec 2026): why push-out is off, in words — which piece is missing
 * and where the shop's setup is read — never the configuration's keys. */
export function missingText(preview: Pick<PushOutPreview, 'payload_missing' | 'payload_problem'>): string {
  if (preview.payload_missing === 'item_code') return "The Docket item code for this batch's stock is not set up yet, so the Docket order cannot be built.";
  if (preview.payload_missing === 'docket_customer') return "The Docket customer (with its contact) for this batch's channel is not set up yet, so the Docket order cannot be built.";
  return 'The Docket order cannot be built yet: part of the shop\'s DocketManager setup is missing.';
}

export function orderLine(preview: PushOutPreview): string {
  const p = preview.payload;
  if (!p) return 'Not yet named in Docket';
  return `Named ${p.order_name} in Docket (item ${p.item_code})`;
}

export function resultText(result: PushOutResult, batchNumber?: number): string {
  if (result.sent && result.docket_number) return `Pushed out and sent. Docket order ${result.docket_number} recorded on the batch.`;
  // Demo fix D1 (5 Dec 2026, L11): sending off reads in words, never the setting's name.
  // Send once is sent with sending off: never "recorded, not sent".
  if (!result.sent && !result.docket_send_enabled && !result.send_once) return RECORDED_NOT_SENT;
  // Guardian 18 Dec 2026 15:10, item 6, and Clayton 18 Dec 22:49: a push
  // (Send once or ordinary) whose answer never came back (a timeout) may or
  // may not be in DocketManager; the person checks there first, and the page
  // says neither "sent" nor "not sent". sent=true keeps "Sent, but …".
  // Clayton's word, 22 Dec 2026 16:28 Central: a connection never made
  // (the server's ``delivery`` not_sent) says nothing reached DocketManager;
  // the reason stays on the line below (``resultReasonLine``).
  if (result.delivery === 'not_sent' && !result.sent) {
    return `Nothing reached DocketManager for ${batchNumber === undefined ? 'this batch' : `batch ${batchNumber}`}. A person needs to clear it before it can be sent again.`;
  }
  if (result.needs_human && !result.sent) {
    return `DocketManager's answer didn't come back. Check DocketManager for ${batchNumber === undefined ? 'this batch' : `batch ${batchNumber}`} before doing anything else: it may or may not have arrived.`;
  }
  if (result.needs_human) return `Sent, but DocketManager's answer needs a person: ${result.reason}`;
  return `Not sent: ${result.reason}`;
}

/** Guardian 22 Dec 2026 08:40, item 7 (Fable review 57, FLAG 2): under the
 * "didn't come back" sentence (a refusal) or the "Nothing reached
 * DocketManager" sentence (a connection never made), the reason is printed
 * on a second line, in the server's own reason
 * (the server's ``delivery``, backend #514). An answer that did not come back
 * (``unknown``) gets no second line. */
export function resultReasonLine(result: PushOutResult): string | null {
  if (!result.needs_human || result.sent || !result.reason) return null;
  return result.delivery === 'refused' || result.delivery === 'not_sent' ? result.reason : null;
}

/** Send once (Clayton 15 Dec 2026): the button stays off until the typed
 * number is the batch's number; the server checks it again. */
export function sendOnceMatches(typed: string, batchNumber: number): boolean {
  const t = typed.trim();
  return t !== '' && t === String(batchNumber);
}

export function sendOnceText(preview: Pick<PushOutPreview, 'batch_number' | 'docket_host'>): string {
  return `Sending to DocketManager stays off for this shop. This sends batch ${preview.batch_number}, and only it, to DocketManager at ${preview.docket_host ?? 'the configured site'} now. Teaky cannot take it back once it is there.`;
}

export default function PushOutConfirmPage() {
  const { unitId = '' } = useParams();
  const navigate = useNavigate();
  const [preview, setPreview] = useState<PushOutPreview | null>(null);
  const [facts, setFacts] = useState<BatchPageFacts | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [payloadRendered, setPayloadRendered] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PushOutResult | null>(null);
  const [typedNumber, setTypedNumber] = useState('');
  // A send in flight: set synchronously on the press, before React re-renders.
  const inFlight = useRef(false);

  const loadFacts = useCallback(() => getBatchPage(unitId).then(setFacts).catch(() => setFacts(null)), [unitId]);
  const loadPreview = useCallback(() => {
    setPayloadRendered(false);
    return getPushOutPreview(unitId)
      .then(setPreview)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load the push-out preview'));
  }, [unitId]);
  useEffect(() => {
    void loadPreview();
    void loadFacts();
  }, [loadPreview, loadFacts]);
  // Item 4 (a) (8 Dec 2026): a line returned to the pool leaves the batch;
  // the preview and the batch's facts are read again.
  const reload = useCallback(() => Promise.all([loadPreview(), loadFacts()]), [loadPreview, loadFacts]);

  // The payload is "rendered" once its XML is in the document — the ref
  // callback fires only when the <pre> holding it has mounted with content.
  // It sits behind a closed <details>, so it is in the document, not in view.
  const payloadRef = (node: HTMLPreElement | null) => {
    if (node && node.textContent && node.textContent.trim().length > 0) setPayloadRendered(true);
  };

  const alreadyPast = pastPushOutSentence(facts?.summary);
  // Backend #463 (Fable, 8 Dec 2026): what push-out would refuse now, in its own
  // words, once; a Docket number already says it in its own line above.
  const refusedNow = preview && !preview.existing_docket_number ? preview.push_out_refusal?.trim() || null : null;
  const canConfirm = Boolean(preview && preview.payload_xml && payloadRendered && !preview.existing_docket_number && !alreadyPast && !refusedNow && !busy && !result);
  const batchHref = `/production/batches/${unitId}`;
  // Send once: only when the server offers it, on the same page conditions
  // as Push out, and once the typed number matches.
  const sendOnceShown = Boolean(preview?.send_once_offered && !preview.docket_send_enabled && !result);
  const canSendOnce = Boolean(
    sendOnceShown && preview && preview.payload_xml && payloadRendered && !preview.existing_docket_number && !alreadyPast && !refusedNow && !busy && sendOnceMatches(typedNumber, preview.batch_number),
  );

  async function confirmSendOnce() {
    // Fable review 57, FLAG 4: two presses inside one render both pass
    // canSendOnce; the ref is set at once, so the second press is dropped.
    if (!canSendOnce || !preview || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      setResult(await sendOnce(unitId, Number(typedNumber.trim())));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Send once was refused');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function confirm() {
    if (!canConfirm || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      setResult(await pushOut(unitId));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'The push-out was refused');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <ProductionLayout>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 16 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>{preview ? `Push out ${preview.batch_number} — confirm` : 'Push out — confirm'}</h1>
        <PageSentence page="push-out" />
        <Link to={batchHref} style={{ marginLeft: 'auto', color: colors.vein, fontSize: 14 }} data-testid="back-to-batch-top">
          ← {preview ? `Batch ${preview.batch_number}` : 'Batch'}
        </Link>
      </div>
      {error ? <ActionResult kind="refused">{error}</ActionResult> : null}
      {preview ? (
        <>
          <div style={card} data-testid="push-facts">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
              <Fact label="Batch" value={String(preview.batch_number)} mono />
              <Fact label="Stock" value={preview.stock || 'unknown'} />
              <Fact label="Positions" value={`${preview.used} / ${preview.capacity}${preview.half ? ' · half batch' : ''}`} />
              <Fact label="Sheets per run" value={String(preview.sheets_per_run ?? 250)} />
              <Fact label="Empty positions" value={String(preview.blanks)} color={preview.blanks ? 'var(--sg-warn)' : undefined} />
              <Fact label="Orders · lines" value={`${preview.orders} · ${preview.lines}`} />
            </div>
            {preview.existing_docket_number ? (
              <div style={{ color: 'var(--sg-danger)' }}>Already in DocketManager as order #{preview.existing_docket_number}; it will not be sent again.</div>
            ) : null}
            {alreadyPast ? (
              <div style={{ color: 'var(--sg-danger)' }} data-testid="past-push-out">{alreadyPast}</div>
            ) : refusedNow ? (
              <div style={{ color: 'var(--sg-danger)' }} data-testid="push-out-refused">{refusedNow}</div>
            ) : null}
            {/* Clayton, 11 Dec 2026: a line printing its earlier file while its Taylor
                art is undecided, in the server's one sentence (art_warnings). */}
            {(preview.art_warnings ?? []).map((warning) => (
              <div key={warning} role="alert" style={{ color: 'var(--sg-warn)' }} data-testid="art-warning">
                {warning}
              </div>
            ))}
          </div>
          <div
            role="status"
            data-testid="docket-switch-banner"
            data-docket-send={preview.docket_send_enabled ? 'on' : 'off'}
            style={{ ...card, flexDirection: 'row', alignItems: 'center', gap: 12, fontSize: 15, fontWeight: 500, borderColor: preview.docket_send_enabled ? colors.vein : 'var(--sg-warn-line)', background: preview.docket_send_enabled ? 'var(--sg-ok-bg)' : 'var(--sg-warn-bg-2)', color: preview.docket_send_enabled ? 'var(--sg-ok)' : 'var(--sg-warn)' }}
          >
            {switchText(preview)}
          </div>
          <GoesWithIt unitId={unitId} facts={facts} onChanged={loadFacts} heading={false} />
          <NotePlacedLines rows={preview.note_placed} unitId={unitId} batchNumber={preview.batch_number} onReturned={reload} />
          <div style={card} data-testid="docket-order">
            <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0 }} data-testid="docket-order-title" data-docket-send={preview.docket_send_enabled ? 'on' : 'off'}>
              {payloadTitle(preview)}
            </h2>
            {preview.payload_problem ? (
              <div role="alert" style={{ color: 'var(--sg-danger)', display: 'flex', flexDirection: 'column', gap: 4 }} data-testid="payload-missing">
                <span>{missingText(preview)}</span>
                <span style={{ fontSize: 13 }}>
                  Teaky support sets it for the shop; the shop's current setup shows in{' '}
                  <Link to="/settings/floor" style={{ color: 'inherit', textDecoration: 'underline' }} data-testid="payload-missing-link">
                    Production settings
                  </Link>
                  . The button stays off until it is set.
                </span>
              </div>
            ) : preview.payload && preview.payload_xml ? (
              <>
                <div style={{ fontWeight: 500 }} data-testid="docket-order-line">{orderLine(preview)}</div>
                <div style={{ fontSize: 13, color: 'var(--sg-muted)' }}>
                  {preview.payload.pos.length} PO{preview.payload.pos.length === 1 ? '' : 's'} · {preview.payload.cards} cards · sha256 <span style={mono}>{(preview.payload_sha256 ?? '').slice(0, 16)}…</span>
                </div>
                <details data-testid="docket-xml">
                  <summary style={{ cursor: 'pointer', fontSize: 14 }}>Show the Docket XML</summary>
                  <pre ref={payloadRef} data-testid="docket-payload" style={{ ...mono, background: 'var(--sg-surface-2)', border: '1px solid var(--sg-line)', borderRadius: 6, padding: 12, overflowX: 'auto', margin: '8px 0 0', whiteSpace: 'pre-wrap' }}>
                    {preview.payload_xml}
                  </pre>
                </details>
              </>
            ) : (
              <div style={{ color: 'var(--sg-muted)' }}>Rendering the Docket order…</div>
            )}
          </div>
          {result ? (
            <ActionResult kind="done" testId="push-result">
              <div style={{ fontWeight: 500, color: result.needs_human ? 'var(--sg-danger)' : undefined }}>{resultText(result, preview.batch_number)}</div>
              {resultReasonLine(result) ? <div data-testid="push-result-reason">{resultReasonLine(result)}</div> : null}
              {!result.sent && !result.docket_send_enabled && !result.send_once ? <div data-testid="where-to-turn-on">{WHERE_TO_TURN_ON}</div> : null}
              <div style={{ fontSize: 13, color: 'var(--sg-muted)' }}>
                Payload sha256 <span style={mono}>{result.payload_sha256}</span> ·{' '}
                <Link to={`${batchHref}#audit`} style={{ color: colors.stem }} data-testid="audit-link">
                  recorded on the batch's audit trail
                </Link>
              </div>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <Link to={batchHref} style={{ ...btn, textDecoration: 'none', color: 'inherit', display: 'inline-flex', alignItems: 'center' }} data-testid="back-to-batch">
                  Back to batch {preview.batch_number}
                </Link>
                <Link to="/production/batches" style={{ ...btn, textDecoration: 'none', color: 'inherit', display: 'inline-flex', alignItems: 'center' }} data-testid="back-to-batches">
                  Back to Batches
                </Link>
              </div>
            </ActionResult>
          ) : (
            <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }} data-testid="decision">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <button type="button" onClick={confirm} disabled={!canConfirm} aria-disabled={!canConfirm} style={{ ...btn, ...(canConfirm ? btnPrimary : { opacity: 0.5, cursor: 'not-allowed' }) }}>
                  {busy ? 'Pushing out…' : !preview.docket_send_enabled && facts && latestRecordedNotSent(facts.audit) ? RECORD_AGAIN : `Push out ${preview.batch_number}`}
                </button>
                <span style={{ fontSize: 12, color: 'var(--sg-muted)' }} data-testid="confirm-leads">{confirmLeads(preview)}</span>
              </div>
              <button type="button" onClick={() => navigate(batchHref)} style={{ ...btn, alignSelf: 'flex-start' }}>
                Not now
              </button>
              <span style={{ fontSize: 13, color: 'var(--sg-muted)', alignSelf: 'flex-start' }}>{canConfirm ? 'Nothing moves until you press the button.' : alreadyPast || refusedNow ? null : 'The button stays off until the Docket order above has rendered.'}</span>
            </div>
          )}
          {sendOnceShown ? (
            <div style={{ ...card, borderColor: 'var(--sg-warn-line)' }} data-testid="send-once">
              <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>Send this batch once</h2>
              <div style={{ fontSize: 14 }} data-testid="send-once-text">{sendOnceText(preview)}</div>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14 }}>
                Type the batch number, {preview.batch_number}, to send it
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={typedNumber}
                  onChange={(e) => setTypedNumber(e.target.value)}
                  data-testid="send-once-number"
                  style={{ ...mono, padding: '8px 10px', borderRadius: 6, border: '1px solid var(--sg-line-2)', maxWidth: 160, minHeight: 44 }}
                />
              </label>
              <div>
                <button type="button" onClick={confirmSendOnce} disabled={!canSendOnce} aria-disabled={!canSendOnce} data-testid="send-once-button" style={{ ...btn, ...(canSendOnce ? btnPrimary : { opacity: 0.5, cursor: 'not-allowed' }) }}>
                  {busy ? 'Sending…' : `Send batch ${preview.batch_number} once`}
                </button>
              </div>
            </div>
          ) : null}
          {/* One home (overnight dispatch item 3; word 27 Nov 2026): proposals live on the batch page and the Batches page, not here. */}
        </>
      ) : !error ? (
        <div style={{ color: 'var(--sg-muted)' }}>Loading…</div>
      ) : null}
    </ProductionLayout>
  );
}

function Fact({ label, value, mono: isMono = false, color }: { label: string; value: string; mono?: boolean; color?: string }) {
  return (
    <div>
      <span style={lbl}>{label}</span>
      <div style={{ fontSize: 15, fontWeight: 500, color, ...(isMono ? mono : {}) }}>{value}</div>
    </div>
  );
}

const card: React.CSSProperties = { background: 'var(--sg-surface)', border: '1px solid var(--sg-line)', borderRadius: 8, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12 };
const lbl: React.CSSProperties = { fontSize: 12, color: 'var(--sg-muted)', textTransform: 'uppercase', letterSpacing: '.02em', display: 'block' };
const mono: React.CSSProperties = { fontFamily: "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 13 };
const btn: React.CSSProperties = { padding: '9px 14px', borderRadius: 6, border: '1px solid var(--sg-line-2)', background: 'var(--sg-surface)', fontWeight: 500, minHeight: 44, font: 'inherit', cursor: 'pointer' };
const btnPrimary: React.CSSProperties = { background: 'var(--sg-ok)', color: 'var(--sg-surface)', borderColor: 'var(--sg-ok)' };
