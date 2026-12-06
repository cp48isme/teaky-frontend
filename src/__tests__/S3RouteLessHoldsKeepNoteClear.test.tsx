import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import ReleaseUnitsPanel, { FACT_HOLD_REASONS } from '../components/orders/ReleaseUnitsPanel';
import { reasonMeta } from '../lib/held';
import type { ReleaseUnit, ReleaseUnitHold } from '../types/releaseUnit';
import type { Order } from '../types/order';

/** S3 re-scoped (Clayton's ruling, 6 Dec 2026, option (b); backend #395): only
 * the product's type and mixed stock lose the note-only Clear. The ship-to and
 * art holds have no person's route to their fact yet, so the order page keeps
 * the note Clear for them, and their next step says what can be done today. */

const ROUTELESS = ['ship_to_incomplete', 'ship_to_unparsed', 'art_missing', 'art_ambiguous', 'art_preflight'];

const unit = (holds: ReleaseUnitHold[]): ReleaseUnit =>
  ({
    id: 'u1', organization_id: 'o', portal_id: 'p', source_order_id: 'ord', kind: 'shipment', formation: 'split', channel: 'press_run', ordinal: 12,
    partition_key: null, release_state: null, release_attempts: 0, released_at: null, released_by_id: null, frozen_at: null, reference: 'PR-12',
    references: [], subtotal: '0', freight: '0', tax: '0', total: '0', cancelled_at: null, cancel_reason: null, line_item_ids: [], holds,
    created_at: '2026-12-05T00:00:00Z', updated_at: '2026-12-05T00:00:00Z',
  }) as ReleaseUnit;
const hold = (reason: string): ReleaseUnitHold =>
  ({ id: `h-${reason}`, reason, line_item_id: null, case_key: null, detail: null, opened_at: '2026-12-05T00:00:00Z', opened_by: 'planner', cleared_at: null, cleared_by_id: null, cleared_how: null, evidence_kind: null, evidence_note: null, answer: null, prior_decision: null }) as unknown as ReleaseUnitHold;
const order = { id: 'ord', line_items: [] } as unknown as Order;

const mount = (reason: string) =>
  render(
    <MemoryRouter>
      <ReleaseUnitsPanel order={order} units={[unit([hold(reason)])]} onChanged={async () => undefined} />
    </MemoryRouter>,
  );

describe('S3 option (b): the route-less holds keep the note Clear', () => {
  it('only class_unknown and stock_mixed need the fact', () => {
    expect([...FACT_HOLD_REASONS].sort()).toEqual(['class_unknown', 'stock_mixed']);
  });

  it.each(ROUTELESS)('%s: offers the note Clear on the order page', (reason) => {
    mount(reason);
    expect(screen.queryByTestId(`fact-hold-${reason}`)).toBeNull();
    expect(screen.getByText('Record the decision and clear this hold')).toBeInTheDocument();
  });

  it.each(['art_ambiguous', 'ship_to_incomplete', 'ship_to_unparsed'])('%s: the next step is a note, never a control that does not exist', (reason) => {
    const next = reasonMeta(reason).nextStep;
    expect(next).toMatch(/clears the hold with a note/);
    expect(next).not.toMatch(/on the order\.$/);
  });
});
