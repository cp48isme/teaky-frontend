import { describe, expect, it } from 'vitest';
import { describeRelease, heldLabel, releaseLabel } from '../releaseCopy';
import { unitStateLabel } from '../releaseUnitCopy';
import { releaseStateWords } from '../orderWords';
import { rowsFromOrders } from '../../pages/production/AllChannelOrdersPage';
import type { Order } from '../../types/order';
import type { ReleaseUnit, ReleaseUnitHold } from '../../types/releaseUnit';

/** Clayton (16 Dec 2026): 613 Taylor groups stored as held_for_proof were held
 * only because their product type is unknown (class_unknown). The stored
 * state stays; no surface that reads it says "held for proof" of them. */

const hold = (reason: string, over: Partial<ReleaseUnitHold> = {}): ReleaseUnitHold => ({
  id: `h-${reason}`,
  reason,
  line_item_id: 'l1',
  case_key: null,
  detail: null,
  opened_at: '2026-12-16T10:00:00Z',
  opened_by: 'planner',
  cleared_at: null,
  cleared_by_id: null,
  cleared_how: null,
  evidence_kind: null,
  evidence_note: null,
  answer: null,
  prior_decision: null,
  ...over,
});

const unit = (holds: ReleaseUnitHold[]): ReleaseUnit =>
  ({
    id: 'u1',
    kind: 'shipment',
    formation: 'single',
    channel: 'hotel_portal',
    ordinal: 1,
    release_state: 'held_for_proof',
    frozen_at: null,
    cancelled_at: null,
    references: [],
    line_item_ids: ['l1'],
    holds,
  }) as unknown as ReleaseUnit;

const order = (units: ReleaseUnit[]): Order =>
  ({
    id: 'o1',
    order_number: 'TAY-1',
    po_number: 'PO-1',
    status: 'submitted',
    channel: 'taylor',
    placed_at: '2026-12-16T09:00:00Z',
    dm_order_id: null,
    release_attempts: 0,
    release_state: 'held_for_proof',
    release_units: units,
    line_items: [{ id: 'l1', needs_proof: false, proof_status: null, quantity: 1, pack_size: 1, product_name: 'Card', lane: 'press_run' }],
  }) as unknown as Order;

const PROOF = /proof/i;

describe('a group held only because its product type is unknown', () => {
  it('its label says what holds it, never "for proof"', () => {
    expect(heldLabel(['class_unknown'])).toBe('Held — product type unknown');
    expect(releaseLabel('held_for_proof', ['class_unknown'])).not.toMatch(PROOF);
    expect(unitStateLabel(unit([hold('class_unknown')]))).toBe('Held — product type unknown');
  });

  it('the Held queue and Whereabouts words say the same', () => {
    expect(releaseStateWords('held_for_proof', ['class_unknown'])).toBe('Held — product type unknown');
  });

  it('a held state with its holds unknown reads "Held", never "for proof"', () => {
    expect(releaseStateWords('held_for_proof')).toBe('Held');
    expect(heldLabel(null)).toBe('Held');
  });

  it('the order page names the hold and offers no proof step', () => {
    const d = describeRelease(order([unit([hold('class_unknown')])]))!;
    expect(d.label).toBe('Held — product type unknown');
    expect(d.headline).toBe('Held: product type unknown. Nothing has been sent to DocketManager.');
    expect(`${d.label} ${d.headline} ${d.next}`).not.toMatch(PROOF);
    expect(d.canRelease).toBe(false);
  });

  it('the orders list pill, from the queue reasons, names the hold', () => {
    const d = describeRelease(order([]), null, ['class_unknown'])!;
    expect(d.label).toBe('Held — product type unknown');
  });

  it('All Channel Orders: a held order the queue did not name reads "Held"', () => {
    const [row] = rowsFromOrders([order([])], [], new Date('2026-12-16T12:00:00Z'));
    expect(row!.status).toBe('Held');
    expect(row!.status).not.toMatch(PROOF);
  });

  it('mixed holds name every reason; a cleared hold is not named', () => {
    expect(heldLabel(['class_unknown', 'stock_unknown', 'class_unknown'])).toBe('Held — product type unknown; stock unknown');
    expect(heldLabel(['awaiting_proof', 'class_unknown'])).toBe('Held — proof not approved yet; product type unknown');
    expect(unitStateLabel(unit([hold('class_unknown', { cleared_at: '2026-12-16T11:00:00Z' }), hold('stock_unknown')]))).toBe('Held — stock unknown');
  });
});

describe('a group held for its proof still says so', () => {
  it('proof holds alone keep "Held for proof"', () => {
    expect(heldLabel(['awaiting_proof'])).toBe('Held for proof');
    expect(unitStateLabel(unit([hold('awaiting_proof')]))).toBe('Held for proof');
    const d = describeRelease(order([unit([hold('awaiting_proof')])]))!;
    expect(d.label).toBe('Held for proof');
  });
});
