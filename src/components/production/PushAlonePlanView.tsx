import type { ActionProposalFacts } from '../../types/proposals';
import { planBatchWords } from '../../lib/proposalsCopy';

/** Push alone's plan (Clayton, 8 Dec 2026, option 2): one batch per
 * shipment, shown before the act is confirmed. It shows the stored plan.
 * Without one, it shows the server's sentence beside "Plan"
 * (``approval_blocked_because``: the plan's refusal, or the proposal was made
 * before plans were stored); the screen never types that sentence itself.
 * The server re-checks the plan at approval and its sentence is shown if it
 * differs. */
export default function PushAlonePlanView({ facts, blockedBecause }: { facts: Pick<ActionProposalFacts, 'push_alone_plan' | 'push_alone_refusal'>; blockedBecause?: string | null }) {
  if (!facts.push_alone_plan) {
    const why = blockedBecause || facts.push_alone_refusal;
    if (!why) return null;
    return (
      <div style={{ fontSize: 14 }} data-testid="push-alone-plan" data-refused="true">
        <span style={{ fontWeight: 600 }}>Plan</span> <span style={{ color: 'var(--sg-danger)' }} data-testid="push-alone-plan-refusal">{why}</span>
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
