import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { listBatches } from '../../api/production';
import { listHeldQueue } from '../../api/releaseUnits';
import ProductionLayout from '../../components/production/ProductionLayout';
import ProposalsPanel, { type ProposalTarget } from '../../components/production/ProposalsPanel';
import ActionResult from '../../components/production/ActionResult';
import { batchName } from './BatchPage';
import { isShadowReader } from '../../lib/roles';
import { NO_FLOOR_ROLE, isNoFloorRole, loadFailureText } from '../../lib/productionAccess';
import type { BatchSummary } from '../../types/production';
import type { HeldQueueEntry } from '../../types/releaseUnit';
import { heldOrderTargets } from './BatchesPage';
import PageSentence from '../../components/PageSentence';

/** Proposals, a floor page of its own (rev 48 walk, 30 Nov 2026, item 7).
 * Every proposal of the shop is made and decided here: the open batches and
 * the held queue's orders are the targets; "Propose…" from Held lands on the
 * form filled in for its order. The Batches page shows one line, "N waiting",
 * that comes here; a batch's page keeps its own block for that batch. */
export default function ProposalsPage({ readOnly = isShadowReader() }: { readOnly?: boolean } = {}) {
  const location = useLocation();
  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const [held, setHeld] = useState<HeldQueueEntry[]>([]);
  const [read, setRead] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noRole, setNoRole] = useState(false);

  useEffect(() => {
    Promise.all([listBatches(), readOnly ? Promise.resolve([] as HeldQueueEntry[]) : listHeldQueue().catch(() => [] as HeldQueueEntry[])])
      .then(([b, h]) => {
        setBatches(b);
        setHeld(h);
      })
      .catch((e: unknown) => (isNoFloorRole(e) ? setNoRole(true) : setError(loadFailureText(e, 'Could not load the batches'))))
      .finally(() => setRead(true));
  }, [readOnly]);

  const open = useMemo(() => batches.filter((b) => !b.cancelled && !b.marked_done_at && !b.docket_number && b.release_state !== 'released'), [batches]);
  const targets = useMemo<ProposalTarget[]>(() => [...open.map((b) => ({ target_kind: 'release_unit' as const, target_id: b.unit_id, label: batchName(b) })), ...heldOrderTargets(held)], [open, held]);
  const propose = new URLSearchParams(location.search).get('propose') ?? undefined;
  const arrival = propose ? targets.find((t) => `${t.target_kind}:${t.target_id}` === propose) : undefined;

  return (
    <ProductionLayout readOnly={readOnly}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 16 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>Proposals</h1>
        <PageSentence page="proposals" />
        <span style={{ color: 'var(--sg-muted)', fontSize: 14 }}>
          {read ? `${open.length} open batch${open.length === 1 ? '' : 'es'} and ${heldOrderTargets(held).length} held order${heldOrderTargets(held).length === 1 ? '' : 's'} to propose for` : 'Reading the batches and the held orders…'}
        </span>
      </div>
      {error ? <ActionResult kind="refused">{error}</ActionResult> : null}
      {noRole ? <div role="status" style={{ color: 'var(--sg-muted)' }} data-testid="no-floor-role">{NO_FLOOR_ROLE}</div> : null}
      {propose ? (
        <div style={{ fontSize: 14, color: 'var(--sg-muted)' }} data-testid="propose-arrival">
          {arrival ? `Proposing for ${arrival.label} — the form below is filled in for it.` : read ? 'The order you came from is no longer held; the form below takes any batch or held order.' : 'Reading the order you came from…'}
        </div>
      ) : null}
      {read ? <ProposalsPanel targets={targets} readOnly={readOnly} preselectTargetKey={propose} /> : <div style={{ color: 'var(--sg-muted)', fontSize: 14 }} data-testid="proposals-reading">Reading…</div>}
    </ProductionLayout>
  );
}
