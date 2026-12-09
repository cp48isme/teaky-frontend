import type { ActionProposalFacts } from '../../types/proposals';
import { planBatchWords, planBlocker } from '../../lib/proposalsCopy';

/** Push alone's plan (Clayton, 8 Dec 2026, option 2): one batch per
 * shipment, shown before the act is confirmed. It shows the stored plan; a
 * plan that refused, or a proposal made before plans were stored, shows the
 * sentence on the "Plan" row instead. The server re-checks the plan when it
 * is approved and its sentence is shown if it differs. */
export default function PushAlonePlanView({ facts }: { facts: Pick<ActionProposalFacts, 'push_alone_plan' | 'push_alone_refusal'> }) {
  const blocker = planBlocker(facts);
  if (blocker || !facts.push_alone_plan) {
    return (
      <div style={{ fontSize: 14 }} data-testid="push-alone-plan" data-refused="true">
        <span style={{ fontWeight: 600 }}>Plan</span> <span style={{ color: 'var(--sg-danger)' }} data-testid="push-alone-plan-refusal">{blocker}</span>
      </div>
    );
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14 }} data-testid="push-alone-plan">
      <span style={{ fontWeight: 600 }}>Plan</span>
      {planBatchWords(facts.push_alone_plan).map((b) => (
        <div key={b.label} data-testid="push-alone-plan-batch">
          <span style={{ fontSize: 12, color: 'var(--sg-muted)', textTransform: 'uppercase', letterSpacing: '.02em' }}>{b.label}</span>
          <div>{b.value}</div>
        </div>
      ))}
    </div>
  );
}
