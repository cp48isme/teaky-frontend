import type { ReactNode } from 'react';

/** Never a dead button (floor walk 4 Dec 2026, F6; L11): when a required
 * field blocks an action, the reason shows in words beside the button and
 * stays until the field is filled. */
export default function RequiredHint({ when, children, testId = 'required-hint' }: { when: boolean; children: ReactNode; testId?: string }) {
  if (!when) return null;
  return (
    <span role="status" data-testid={testId} style={{ fontSize: 13, color: 'var(--sg-warn, #92400e)', alignSelf: 'center' }}>
      {children}
    </span>
  );
}
