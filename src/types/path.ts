/** The path strip (C1, step-in report 28 Nov 2026): one typed step for an
 * order, a unit or a batch, the instant it reached it, and what it waits on
 * as data. Mirrors `models/schemas/path.py`. Derived server-side from facts
 * the rows already hold; the prose `waiting_on` on the whereabouts read
 * stays beside it. */

export type PathStep = 'received' | 'pooled' | 'batched' | 'pushed_out' | 'in_production' | 'shipped' | 'cancelled';

export interface WaitingOn {
  what: string;
  since: string | null;
  on_whom: string;
}

export interface Path {
  step: PathStep;
  since: string | null;
  waiting_on: WaitingOn[];
  /** Bead mnno (backend, 15 Dec 2026): the step is pushed out because a
   * push-out was recorded with sending to DocketManager off, not reopened
   * since; nothing reached DocketManager. Absent from an older server. */
  recorded_not_sent?: boolean;
}

/** The six steps of the one path, in order; cancelled stands apart. */
export const PATH_STEPS: { step: Exclude<PathStep, 'cancelled'>; label: string }[] = [
  { step: 'received', label: 'Received' },
  { step: 'pooled', label: 'Pooled' },
  { step: 'batched', label: 'Batched' },
  { step: 'pushed_out', label: 'Pushed out' },
  { step: 'in_production', label: 'In production' },
  { step: 'shipped', label: 'Shipped' },
];

export function pathStepLabel(step: PathStep): string {
  if (step === 'cancelled') return 'Cancelled';
  return PATH_STEPS.find((s) => s.step === step)?.label ?? step;
}
