import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getReadOnlyBatchPage } from '../../api/production';
import ProductionLayout, { colors } from '../../components/production/ProductionLayout';
import ShopRefusal, { NoFloorRole } from '../../components/production/ShopRefusal';
import ActionResult from '../../components/production/ActionResult';
import PageSentence from '../../components/PageSentence';
import PathStrip from '../../components/production/PathStrip';
import { stateTone, stateWords } from '../../lib/batchState';
import { ASK_ADMIN_NEXT_STEP } from '../../lib/holds';
import { batchWaitingOverride } from '../../lib/batchActions';
import { ageText } from '../../lib/production';
import { isNoFloorRole, isNotInThisShop, loadFailureText } from '../../lib/productionAccess';
import type { ReadOnlyBatchLine, ReadOnlyBatchPage } from '../../types/batchPage';

/** The batch page a read-only sign-in opens (Clayton, 8 Dec 2026: "Read-only
 * opens a batch page, yes, with no actions shown there"). It reads its own
 * route (`/release-units/{id}/read-only-page`) and renders only that: the
 * batch's facts, its path, the batch's own holds as reason words with who
 * can release them, and each line's PO, product, quantity and, when held,
 * the reason in words. No action control is rendered at all — no
 * buttons, no tag editor, no Release, no note — and nothing from the audit
 * trail, the notes, the files or the art. */

export function heldText(line: ReadOnlyBatchLine): string {
  return line.held ? `Held: ${line.hold_reasons.join('; ') || 'on hold'}` : '—';
}

function batchName(b: { batch_number: number | null; scan_code?: string }): string {
  return b.batch_number != null ? `Batch ${b.batch_number}` : `Unit ${b.scan_code || '—'}`;
}

export default function ReadOnlyBatchView({ unitId }: { unitId: string }) {
  const [facts, setFacts] = useState<ReadOnlyBatchPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [noRole, setNoRole] = useState(false);
  const [notHere, setNotHere] = useState(false);

  useEffect(() => {
    getReadOnlyBatchPage(unitId)
      .then(setFacts)
      .catch((e: unknown) => (isNoFloorRole(e) ? setNoRole(true) : isNotInThisShop(e) ? setNotHere(true) : setError(loadFailureText(e, 'Could not load the batch'))));
  }, [unitId]);

  const b = facts?.summary ?? null;
  return (
    <ProductionLayout readOnly>
      <div data-testid="read-only-batch" style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 16 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }} data-testid="batch-title">{b ? batchName(b) : 'Batch'}</h1>
        <PageSentence page="batch" />
        {b ? <span style={{ color: stateTone(b), fontSize: 14 }} data-testid="batch-state">{stateWords(b)}</span> : null}
        <Link to="/production/batches" style={{ marginLeft: 'auto', color: colors.vein, fontSize: 14 }}>
          ← Batches
        </Link>
      </div>
      {error ? <ActionResult kind="refused">{error}</ActionResult> : null}
      {noRole ? <NoFloorRole /> : null}
      {notHere ? <ShopRefusal kind="not-member" what="batch" /> : null}
      {!facts && !error && !noRole && !notHere ? <div style={{ color: 'var(--sg-muted)' }}>Loading…</div> : null}
      {facts && b ? (
        <>
          {b.holds.length ? (
            <section style={card} aria-label="Held" data-testid="batch-held">
              <div style={{ fontSize: 14, color: 'var(--sg-danger)' }} data-testid="read-only-held">
                Held: {b.holds.map((h) => h.words).join('; ')}
              </div>
              <span style={{ fontSize: 14 }} data-testid="held-next-step">{ASK_ADMIN_NEXT_STEP}</span>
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
              <Fact label="Bills to" value={(b.business_entities ?? []).join(', ') || '—'} testId="entity" />
              <Fact label="Tags" value={(b.tags ?? []).join(', ') || '—'} testId="batch-tags" />
              <Fact label="State" value={stateWords(b)} color={stateTone(b)} />
            </div>
            {b.path ? (
              <div style={{ minWidth: 0 }}>
                <span style={lbl}>Path</span>
                <PathStrip path={b.path} testId="batch-path" waitingOverride={batchWaitingOverride(b)} />
              </div>
            ) : null}
            {facts.changes_refused ? <div style={{ fontSize: 14, color: 'var(--sg-danger)' }} data-testid="changes-refused">{facts.changes_refused}</div> : null}
            {facts.push_refused && !facts.changes_refused ? <div style={{ fontSize: 14, color: 'var(--sg-danger)' }} data-testid="push-refused">{facts.push_refused}</div> : null}
          </section>

          <section style={card} aria-labelledby="lines-heading">
            <h2 id="lines-heading" style={h2}>Lines</h2>
            <div style={{ overflowX: 'auto', maxWidth: '100%', WebkitOverflowScrolling: 'touch' }} data-testid="batch-lines-scroll">
              <table style={{ width: '100%', borderCollapse: 'collapse' }} data-testid="batch-lines">
                <thead>
                  <tr>
                    {['PO', 'Product', 'Quantity', 'Held'].map((h) => (
                      <th key={h} style={th}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {facts.lines.map((line, index) => (
                    <tr key={`${line.order_ref}-${index}`} data-testid="batch-line">
                      <td style={{ ...td, ...mono }}>{line.order_ref}</td>
                      <td style={td}>{line.product}</td>
                      <td style={td}>{line.quantity}{line.pack_size > 1 ? ` × ${line.pack_size}` : ''}</td>
                      <td style={{ ...td, color: line.held ? 'var(--sg-danger)' : undefined }} data-testid="line-held">{heldText(line)}</td>
                    </tr>
                  ))}
                  {facts.lines.length === 0 ? (
                    <tr>
                      <td style={td} colSpan={4}>No lines in this batch.</td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}
      </div>
    </ProductionLayout>
  );
}

function Fact({ label, value, mono: isMono = false, color, testId }: { label: string; value: string; mono?: boolean; color?: string; testId?: string }) {
  return (
    <div>
      <span style={lbl}>{label}</span>
      <div style={{ fontSize: 16, fontWeight: 500, color, ...(isMono ? mono : {}) }} data-testid={testId}>{value}</div>
    </div>
  );
}

const card: React.CSSProperties = { background: 'var(--sg-surface)', border: '1px solid var(--sg-line)', borderRadius: 8, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0, maxWidth: '100%', boxSizing: 'border-box' };
const h2: React.CSSProperties = { margin: 0, fontSize: 17, fontWeight: 600 };
const lbl: React.CSSProperties = { fontSize: 12, color: 'var(--sg-muted)', textTransform: 'uppercase', letterSpacing: '.02em', display: 'block' };
const mono: React.CSSProperties = { fontFamily: "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 13 };
const th: React.CSSProperties = { textAlign: 'left', fontSize: 12, color: 'var(--sg-muted)', padding: '8px 10px', borderBottom: '1px solid var(--sg-line-3)', textTransform: 'uppercase', letterSpacing: '.02em', whiteSpace: 'nowrap' };
const td: React.CSSProperties = { padding: '10px 10px', borderBottom: '1px solid var(--sg-line)', fontSize: 14, verticalAlign: 'top' };
