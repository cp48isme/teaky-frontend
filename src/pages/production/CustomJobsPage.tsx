import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listCustomJobs } from '../../api/laneDefaults';
import ProductionLayout, { colors } from '../../components/production/ProductionLayout';
import ActionResult from '../../components/production/ActionResult';
import JobSpecPanel from '../../components/production/JobSpecPanel';
import VendorStepPanel from '../../components/production/VendorStepPanel';
import { NO_FLOOR_ROLE, isNoFloorRole, loadFailureText } from '../../lib/productionAccess';
import { holdWords, lineWords } from '../../lib/customJobs';
import type { CustomJobWaiting } from '../../types/customJob';

/** The custom jobs waiting for push-out (fulfillment lanes design §3.2, DRAFT;
 * ruling 3 Dec 2026 night, item 2). One row per custom job — one line made on
 * its own — in plain words: the order, the line, what it is made of, and why
 * it is a custom job. "Push out" opens the same confirm page a batch uses,
 * which shows the one line and needs the person's confirm. Push-out
 * permission only; another shop's jobs never appear. */

const card: React.CSSProperties = { background: 'var(--sg-surface)', border: '1px solid var(--sg-line)', borderRadius: 8, padding: 16, display: 'flex', flexDirection: 'column', gap: 8 };

export default function CustomJobsPage() {
  const [jobs, setJobs] = useState<CustomJobWaiting[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [noRole, setNoRole] = useState(false);

  useEffect(() => {
    listCustomJobs()
      .then(setJobs)
      .catch((e: unknown) => (isNoFloorRole(e) ? setNoRole(true) : setError(loadFailureText(e, 'Could not load the custom jobs'))));
  }, []);

  return (
    <ProductionLayout readOnly={false}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 16 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>Custom jobs waiting for push-out</h1>
        {/* Not in the Floor Guide yet (DRAFT): the page's sentence is its own until it is. */}
        <p data-testid="page-sentence" style={{ margin: 0, flexBasis: '100%', width: '100%', fontSize: 14, lineHeight: 1.45, color: 'var(--sg-muted, #6b7280)' }}>
          One-off jobs, one line each, waiting to be pushed out to the press and to DocketManager.
        </p>
      </div>
      {error ? <ActionResult kind="refused">{error}</ActionResult> : null}
      {noRole ? (
        <div role="status" style={{ color: 'var(--sg-muted)' }} data-testid="no-floor-role">
          {NO_FLOOR_ROLE}
        </div>
      ) : jobs === null && !error ? (
        <div style={{ color: 'var(--sg-muted)' }}>Reading…</div>
      ) : jobs && jobs.length === 0 ? (
        <div style={{ color: 'var(--sg-muted)' }} data-testid="no-custom-jobs">
          No custom jobs are waiting for push-out.
        </div>
      ) : (
        (jobs ?? []).map((job) => (
          <section key={job.unit_id} style={card} data-testid="custom-job" aria-label={`Custom job for order ${job.order_number}`}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'baseline' }}>
              <h2 style={{ margin: 0, fontSize: 16 }}>Order {job.order_number}</h2>
              {job.reference !== job.order_number ? <span style={{ fontSize: 13, color: 'var(--sg-muted)' }}>job {job.reference}</span> : null}
              <Link to={`/production/batches/${job.unit_id}/push-out`} data-testid="custom-job-push-out" style={{ marginLeft: 'auto', color: colors.vein, fontWeight: 600 }}>
                Push out
              </Link>
            </div>
            <div data-testid="custom-job-line">{job.lines.map(lineWords).join('; ') || 'No line'}</div>
            <div style={{ fontSize: 14 }} data-testid="custom-job-spec">
              {job.spec_summary}
            </div>
            <div style={{ fontSize: 13, color: 'var(--sg-muted)' }} data-testid="custom-job-why">
              Why a custom job: {job.why}
            </div>
            {job.lines.map((l) => (
              <JobSpecPanel key={l.line_item_id} lineItemId={l.line_item_id} />
            ))}
            {job.route_edit ? <VendorStepPanel unitId={job.unit_id} route={job.route ?? []} routeEdit={job.route_edit} /> : null}
            {job.open_holds.length ? (
              <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--sg-warn)', fontSize: 14 }} data-testid="custom-job-holds">
                {job.open_holds.map((h) => (
                  <li key={h.hold_id}>{holdWords(h)}</li>
                ))}
              </ul>
            ) : null}
          </section>
        ))
      )}
    </ProductionLayout>
  );
}
